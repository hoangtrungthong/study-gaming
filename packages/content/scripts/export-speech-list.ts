// Xuất danh sách mọi đoạn cần đọc cho công cụ tạo âm thanh (tools/tts). Đoạn có chữ đọc thay ghi thêm `say` theo giọng
// (`{ "uk": "…", "us": "…" }`, alphabet design §9.3); generate.py đọc `say` của giọng đang tạo, thiếu thì đọc `text`.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  TIERS,
  alphabets,
  collectSpeech,
  decks,
  dialogueFiles,
  mazes,
  regions,
  sentenceDecks,
  subjects,
  type KanaStrokes,
} from '../src/index';

const out = fileURLToPath(new URL('../../../tools/tts/speech-list.json', import.meta.url));
const kanaFile = fileURLToPath(new URL('../data/kana-strokes.json', import.meta.url));
const kana: KanaStrokes[] = existsSync(kanaFile) ? JSON.parse(readFileSync(kanaFile, 'utf8')).kana : [];

const segments = collectSpeech(
  subjects.map((s) => decks[s]),
  {
    sentenceDecks: subjects.flatMap((s) => {
      const sentences = sentenceDecks[s];
      return sentences ? [{ deck: decks[s], sentences }] : [];
    }),
    mazes,
    kana,
    regions: subjects.map((s) => ({ deck: decks[s], regions: regions[s] })),
    tiers: subjects.flatMap((s) => TIERS[s]),
    // Gom cả file chữ cái còn `draft`: chủ sản phẩm cần nghe âm thanh khi duyệt (AB-Q15).
    alphabet: subjects.flatMap((s) => alphabets[s]?.letters ?? []),
    // Ai Nói Gì: gom cả file lời thoại còn `draft` như file chữ cái, để chủ sản phẩm nghe khi duyệt (phase-2 G6)
    dialogues: subjects.flatMap((s) => {
      const file = dialogueFiles[s];
      return file ? [{ deck: decks[s], dialogues: file.dialogues }] : [];
    }),
  },
);
writeFileSync(out, `${JSON.stringify({ segments }, null, 2)}\n`, 'utf8');
console.log(`Đã ghi ${segments.length} đoạn vào ${out}`);
