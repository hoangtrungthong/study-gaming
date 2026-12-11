import hashlib
import json
import re
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import generate as g


class GenerateTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.segments = [g.Segment("vi", "xin chào"), g.Segment("en", "hello"), g.Segment("ja", "ねこ")]
        self.voices = [
            {"id": "vi-a", "lang": "vi", "engine": "vieneu", "label": "A"},
            {"id": "ja-z", "lang": "ja", "engine": "voicevox", "label": "Z", "speaker": 3, "credit": "VOICEVOX:Z"},
        ]

    def tearDown(self):
        self.tmp.cleanup()

    def test_key_matches_content_package(self):
        self.assertEqual(g.Segment("ja", "ねこ").key, "ja|ねこ")

    def test_clip_name_changes_with_voice_config(self):
        seg = self.segments[0]
        a = g.clip_name(seg, "m4a", {"engine": "vieneu", "voice": "A"})
        self.assertEqual(a, g.clip_name(seg, "m4a", {"engine": "vieneu", "voice": "A", "label": "đổi nhãn không sao"}))
        self.assertNotEqual(a, g.clip_name(seg, "m4a", {"engine": "vieneu", "voice": "B"}))
        self.assertNotEqual(a, g.clip_name(g.Segment("vi", "câu khác"), "m4a", {"engine": "vieneu", "voice": "A"}))

    def test_clip_name_is_stable_hash(self):
        identity = '{"engine": null, "langCode": null, "speaker": null, "voice": null}'
        expected = hashlib.sha1(f"vi|xin chào|{identity}|{g.AUDIO_FORMAT_VERSION}".encode()).hexdigest()[:16]
        self.assertEqual(g.clip_name(self.segments[0], "ogg"), f"{expected}.ogg")

    def test_plan_only_matching_language_and_missing_files(self):
        jobs = g.plan(self.segments, self.voices, self.dir, "ogg")
        self.assertEqual([(j.voice["id"], j.segment.text) for j in jobs], [("vi-a", "xin chào"), ("ja-z", "ねこ")])
        existing = jobs[0].path
        existing.parent.mkdir(parents=True)
        existing.write_bytes(b"x")
        self.assertEqual(len(g.plan(self.segments, self.voices, self.dir, "ogg")), 1)

    def test_plan_skips_clip_already_made_in_another_format(self):
        wav = self.dir / "vi-a" / g.clip_name(self.segments[0], "wav", self.voices[0])
        wav.parent.mkdir(parents=True)
        wav.write_bytes(b"x")
        jobs = g.plan(self.segments, self.voices, self.dir, "m4a")
        self.assertEqual([j.segment.text for j in jobs], ["ねこ"])
        self.assertEqual(jobs[0].path.suffix, ".m4a")

    def test_plan_filters_lang_and_limit(self):
        many = [g.Segment("vi", f"câu {i}") for i in range(5)]
        self.assertEqual(len(g.plan(many, self.voices, self.dir, "ogg", limit=2)), 2)
        self.assertEqual(g.plan(many, self.voices, self.dir, "ogg", lang="ja"), [])

    def test_manifest_lists_only_existing_files_with_credit(self):
        f = self.dir / "ja-z" / g.clip_name(self.segments[2], "wav", self.voices[1])
        f.parent.mkdir(parents=True)
        f.write_bytes(b"x")
        manifest = g.build_manifest(self.segments, self.voices, self.dir)
        self.assertEqual(
            manifest,
            {
                "voices": [{"id": "ja-z", "lang": "ja", "engine": "voicevox", "label": "Z", "credit": "VOICEVOX:Z"}],
                "clips": {"ja-z": {"ja|ねこ": f"audio/ja-z/{f.name}"}},
            },
        )

    def test_manifest_keeps_english_accent(self):
        voices = [
            {"id": "en-uk", "lang": "en", "engine": "kokoro", "label": "UK", "voice": "bf_emma", "langCode": "b", "accent": "uk"},
            {"id": "en-v", "lang": "en", "engine": "vieneu", "label": "V"},
        ]
        for voice in voices:
            f = self.dir / voice["id"] / g.clip_name(self.segments[1], "m4a", voice)
            f.parent.mkdir(parents=True)
            f.write_bytes(b"x")
        entries = g.build_manifest(self.segments, voices, self.dir)["voices"]
        self.assertEqual(entries[0]["accent"], "uk")
        self.assertNotIn("accent", entries[1])

    def test_load_files_skip_disabled_voices(self):
        speech = self.dir / "speech.json"
        speech.write_text(json.dumps({"segments": [{"lang": "vi", "text": "a"}]}), encoding="utf-8")
        voices = self.dir / "voices.json"
        voices.write_text(json.dumps({"voices": [{"id": "x", "enabled": False}, {"id": "y"}]}), encoding="utf-8")
        self.assertEqual(g.load_segments(speech), [g.Segment("vi", "a")])
        self.assertEqual([v["id"] for v in g.load_voices(voices)], ["y"])

    def test_load_voices_rejects_bad_accent(self):
        voices = self.dir / "voices.json"
        for bad in ({"id": "x", "lang": "en", "accent": "gb"}, {"id": "x", "lang": "vi", "accent": "uk"}):
            voices.write_text(json.dumps({"voices": [bad]}), encoding="utf-8")
            with self.assertRaises(ValueError):
                g.load_voices(voices)
        voices.write_text(json.dumps({"voices": [{"id": "x", "lang": "en", "accent": "uk"}]}), encoding="utf-8")
        self.assertEqual(len(g.load_voices(voices)), 1)

    def test_repo_voices_file_is_valid(self):
        # Q-17 / CS-Q21: chỉ tạo giọng UK en-kokoro-emma, đứng đầu tiếng Anh (giọng mặc định, được đóng gói trong app)
        enabled_en = [v for v in g.load_voices(g.DEFAULT_VOICES) if v["lang"] == "en"]
        self.assertEqual([(v["id"], v.get("accent")) for v in enabled_en], [("en-kokoro-emma", "uk")])
        # Giọng tắt vẫn giữ trong file với accent đúng, để bật lại được
        raw = {v["id"]: v for v in json.loads(g.DEFAULT_VOICES.read_text(encoding="utf-8"))["voices"]}
        self.assertEqual(raw["en-kokoro-heart"]["accent"], "us")
        self.assertFalse(raw["en-kokoro-heart"]["enabled"])
        self.assertNotIn("accent", raw["en-vieneu-1"])
        self.assertFalse(raw["en-vieneu-1"]["enabled"])

    def test_every_clip_format_is_cached_for_offline(self):
        config = (g.ROOT / "apps" / "game" / "vite.config.ts").read_text(encoding="utf-8")
        # Dòng urlPattern của runtimeCaching: /\/audio\/.+\.(m4a|ogg|mp3|wav)$/
        exts = re.search(r"audio\\/\.\+\\\.\(([a-z0-9|]+)\)\$", config).group(1).split("|")
        for ext in g.CLIP_EXTS:
            self.assertIn(ext, exts, f".{ext} phải nằm trong runtimeCaching âm thanh (vite.config.ts) để chơi offline")

    def test_encode_failure_leaves_no_partial_clip(self):
        wav = self.dir / "in.wav"
        wav.write_bytes(b"x")
        target = self.dir / "v" / "clip.m4a"

        def broken_ffmpeg(cmd, check):
            Path(cmd[-1]).write_bytes(b"half")
            raise subprocess.CalledProcessError(1, cmd)

        with mock.patch.object(g.subprocess, "run", broken_ffmpeg), self.assertRaises(subprocess.CalledProcessError):
            g.encode(wav, target)
        self.assertEqual(list(target.parent.iterdir()), [])

    def test_encode_success_renames_into_place(self):
        wav = self.dir / "in.wav"
        wav.write_bytes(b"x")
        target = self.dir / "v" / "clip.m4a"
        with mock.patch.object(g.subprocess, "run", lambda cmd, check: Path(cmd[-1]).write_bytes(b"aac")):
            g.encode(wav, target)
        self.assertEqual([p.name for p in target.parent.iterdir()], ["clip.m4a"])

    def test_unknown_engine_rejected(self):
        with self.assertRaises(SystemExit):
            g.make_engines({"khong-co"}, "http://x")

    def test_dry_run_reports_without_writing(self):
        speech = self.dir / "speech.json"
        speech.write_text(json.dumps({"segments": [{"lang": "vi", "text": "a"}]}), encoding="utf-8")
        voices = self.dir / "voices.json"
        voices.write_text(json.dumps({"voices": self.voices}), encoding="utf-8")
        out = self.dir / "out"
        self.assertEqual(g.main(["--speech", str(speech), "--voices", str(voices), "--out", str(out), "--dry-run"]), 0)
        self.assertFalse(out.exists())


class SayTest(unittest.TestCase):
    """Chữ đọc thay `say` theo giọng (spec alphabet AB-Q15, design §9.3)."""

    UK = {"id": "en-uk", "lang": "en", "engine": "kokoro", "label": "UK", "voice": "bf_emma", "langCode": "b", "accent": "uk"}
    US = {"id": "en-us", "lang": "en", "engine": "kokoro", "label": "US", "voice": "af_heart", "langCode": "a", "accent": "us"}
    PLAIN = {"id": "en-v", "lang": "en", "engine": "vieneu", "label": "V"}

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_spoken_uses_say_of_voice_accent_else_text(self):
        z = g.Segment("en", "Z", {"uk": "zed"})
        self.assertEqual(z.spoken(self.UK), "zed")
        self.assertEqual(z.spoken(self.US), "Z")
        self.assertEqual(z.spoken(self.PLAIN), "Z")
        self.assertEqual(z.spoken(), "Z")
        self.assertEqual(g.Segment("en", "A").spoken(self.UK), "A")

    def test_say_does_not_change_key_or_equality(self):
        z = g.Segment("en", "Z", {"uk": "zed"})
        self.assertEqual(z.key, "en|Z")
        self.assertEqual(z, g.Segment("en", "Z"))
        self.assertEqual(len({z, g.Segment("en", "Z")}), 1)

    def test_clip_name_changes_only_when_say_applies(self):
        plain, said = g.Segment("en", "Z"), g.Segment("en", "Z", {"uk": "zed"})
        # Không có `say` cho giọng này: tên như cũ (file đã tạo không phải tạo lại)
        self.assertEqual(g.clip_name(plain, "m4a", self.US), g.clip_name(said, "m4a", self.US))
        self.assertNotEqual(g.clip_name(plain, "m4a", self.UK), g.clip_name(said, "m4a", self.UK))
        # Sửa `say` thì tên đổi, nên chạy lại tạo file mới
        edited = g.Segment("en", "Z", {"uk": "zedd"})
        self.assertNotEqual(g.clip_name(said, "m4a", self.UK), g.clip_name(edited, "m4a", self.UK))

    def test_load_segments_reads_say(self):
        speech = self.dir / "speech.json"
        rows = [{"lang": "en", "text": "Z", "say": {"uk": "zed", "us": "zee"}}, {"lang": "en", "text": "A"}]
        speech.write_text(json.dumps({"segments": rows}), encoding="utf-8")
        z, a = g.load_segments(speech)
        self.assertEqual((z.say, a.say), ({"uk": "zed", "us": "zee"}, None))

    def test_run_sends_say_to_engine_and_manifest_maps_text_key(self):
        said = []

        def synth(voice, text, wav):
            said.append((voice["id"], text))
            wav.write_bytes(b"wav")

        segments = [g.Segment("en", "Z", {"uk": "zed", "us": "zee"}), g.Segment("en", "apple")]
        jobs = g.plan(segments, [self.UK, self.US], self.dir, "wav")
        with mock.patch("builtins.print"):
            self.assertEqual(g.run(jobs, {"kokoro": synth}), 4)
        self.assertEqual(said, [("en-uk", "zed"), ("en-uk", "apple"), ("en-us", "zee"), ("en-us", "apple")])
        manifest = g.build_manifest(segments, [self.UK, self.US], self.dir)
        self.assertEqual(sorted(manifest["clips"]["en-uk"]), ["en|Z", "en|apple"])
        self.assertEqual(g.plan(segments, [self.UK, self.US], self.dir, "wav"), [])


if __name__ == "__main__":
    unittest.main()
