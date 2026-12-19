// Xuất danh sách mọi đoạn cần đọc cho công cụ tạo âm thanh (tools/tts). Đoạn có chữ đọc thay ghi thêm `say` theo giọng
// (`{ "uk": "…", "us": "…" }`, alphabet design §9.3); generate.py đọc `say` của giọng đang tạo, thiếu thì đọc `text`.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  TIERS,
  alphabets,
  assemblies,
  bugFile,
  bakerySpeech,
  collectSpeech,
  decks,
  decorFile,
  dialogueFiles,
  examples2Speech,
  kanjiSpeech,
  mazes,
  regions,
  sentenceDecks,
  storyFile,
  subjects,
  type KanaStrokes,
} from '../src/index';
import { boardSpeech } from '../src/board/speech';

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
    // Tiệm Bánh: gom cả thực đơn còn `draft` như chữ cái, để chủ sản phẩm nghe câu khách khi duyệt (phase-2 J2)
    bakery: bakerySpeech(decks.ja),
    // Truyện (phase-2 E3): gom cả file còn `draft` như file chữ cái, để chủ sản phẩm nghe khi duyệt (đề xuất, chờ chốt)
    stories: storyFile.stories,
    // Ai Nói Gì: gom cả file lời thoại còn `draft` như file chữ cái, để chủ sản phẩm nghe khi duyệt (phase-2 G6)
    dialogues: subjects.flatMap((s) => {
      const file = dialogueFiles[s];
      return file ? [{ deck: decks[s], dialogues: file.dialogues }] : [];
    }),
    // Gom cả file hình máy còn `draft`, như file chữ cái
    assembly: subjects.flatMap((s) => assemblies[s]?.boards ?? []),
    // Săn Bọ: file còn `draft` chỉ có đoạn mẫu (P2-Q17), chưa tạo âm thanh để bộ âm thanh phát hành không có lời của đoạn mẫu
    bugs: bugFile.status === 'draft' ? [] : bugFile.snippets,
    // Ghép Bộ Kanji: gom cả bảng ghép còn `draft`, như chữ cái (phase-2 J3)
    kanji: kanjiSpeech(),
    // Nhà của Tomo: tên ô, tên đồ (gom cả đồ của vùng còn `draft`, như chữ cái)
    decor: decorFile,
    // Câu ví dụ thứ hai (engagement Yêu cầu 2.4): gom cả file còn `draft`, như chữ cái, để chủ sản phẩm nghe khi duyệt
    examples2: examples2Speech(),
    // Đảo cờ (spec `chess` design §11): tên quân en / ja / vi và lời của dữ liệu cờ, gom cả file còn `draft` như chữ cái
    board: boardSpeech(),
  },
);
writeFileSync(out, `${JSON.stringify({ segments }, null, 2)}\n`, 'utf8');
console.log(`Đã ghi ${segments.length} đoạn vào ${out}`);
