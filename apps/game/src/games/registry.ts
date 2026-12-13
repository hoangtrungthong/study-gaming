import { defineAsyncComponent, type Component } from 'vue';
import { freePlayHasContent, gameAllowed, isCornerGame, type GameKind, type Subject } from '@study/content';

export interface GameInfo {
  kind: GameKind;
  nameVi: string;
  descVi: string;
  icon: string;
  /** Màn của trò, tải lazy (mỗi trò một chunk). Nhận `deck`, `level`; phát `exit`, `finish`. */
  view: Component;
  /** Tải chunk của màn (dùng chung với `view`): App chờ tải xong mới đưa focus vào tiêu đề trò. */
  load: () => Promise<unknown>;
}

/** Một promise tải chung cho `view` và `load`, để chờ `load()` là chờ đúng lần tải mà màn đang dùng. */
function lazy(loader: () => Promise<{ default: Component }>): Pick<GameInfo, 'load' | 'view'> {
  let loading: Promise<{ default: Component }> | undefined;
  const load = () => (loading ??= loader());
  return { load, view: defineAsyncComponent(load) };
}

export const games: GameInfo[] = [
  {
    kind: 'match',
    nameVi: 'Ghép Đôi',
    descVi: 'Nối từ với nghĩa của nó',
    icon: '🃏',
    ...lazy(() => import('./match/MatchView.vue')),
  },
  {
    kind: 'rain',
    nameVi: 'Mưa Chữ',
    descVi: 'Gõ từ trước khi hạt mưa chạm đất',
    icon: '🌧️',
    ...lazy(() => import('./rain/RainView.vue')),
  },
  {
    kind: 'star',
    nameVi: 'Hứng Sao',
    descVi: 'Kéo giỏ hứng ngôi sao có từ đúng',
    icon: '⭐',
    ...lazy(() => import('./star/StarView.vue')),
  },
  {
    kind: 'listen',
    nameVi: 'Nghe Chọn',
    descVi: 'Nghe rồi chọn hình hoặc chữ đúng',
    icon: '👂',
    ...lazy(() => import('./listen/ListenView.vue')),
  },
  {
    kind: 'memory',
    nameVi: 'Lật Thẻ Nhớ',
    descVi: 'Lật hai thẻ cùng nghĩa',
    icon: '🎴',
    ...lazy(() => import('./memory/MemoryView.vue')),
  },
  {
    kind: 'sentence',
    nameVi: 'Xếp Câu',
    descVi: 'Kéo các khối chữ thành câu',
    icon: '🧩',
    ...lazy(() => import('./sentence/SentenceView.vue')),
  },
  {
    kind: 'write',
    nameVi: 'Viết Lại Từ',
    descVi: 'Nghe và gõ lại từ',
    icon: '✏️',
    ...lazy(() => import('./write/WriteView.vue')),
  },
  {
    kind: 'kana',
    nameVi: 'Vẽ Kana',
    descVi: 'Tô từng nét chữ kana',
    icon: '🖌️',
    ...lazy(() => import('./kana/KanaView.vue')),
  },
  {
    kind: 'maze',
    nameVi: 'Đưa Bit Về Nhà',
    descVi: 'Xếp khối lệnh đưa mèo Bit về nhà',
    icon: '🐱',
    ...lazy(() => import('./maze/MazeView.vue')),
  },
  {
    kind: 'binary',
    nameVi: 'Đèn Nhị Phân',
    descVi: 'Bật đèn để ra đúng số',
    icon: '💡',
    ...lazy(() => import('./binary/BinaryView.vue')),
  },
  // Ba trò chữ cái (spec alphabet): chỉ chơi qua màn chữ cái, không có ở Chơi tự do. Icon tạm tới khi có icon hoạ sĩ (UI-2).
  {
    kind: 'trace',
    nameVi: 'Tô Chữ',
    descVi: 'Tô chữ hoa rồi chữ thường',
    icon: '✍️',
    ...lazy(() => import('./trace/TraceView.vue')),
  },
  {
    kind: 'find',
    nameVi: 'Tìm Chữ',
    descVi: 'Nghe rồi chạm đúng chữ',
    icon: '🔍',
    ...lazy(() => import('./find/FindView.vue')),
  },
  {
    kind: 'picture',
    nameVi: 'Chữ và Hình',
    descVi: 'Chạm hình bắt đầu bằng chữ',
    icon: '🖼️',
    ...lazy(() => import('./picture/PictureView.vue')),
  },
  // Luyện gõ (phase-2 P2-A): chỉ chơi qua góc Luyện Gõ, không có ở Chơi tự do
  {
    kind: 'typing',
    nameVi: 'Luyện Gõ',
    descVi: 'Nghe chữ rồi bấm đúng phím',
    icon: '⌨️',
    ...lazy(() => import('./typing/TypingView.vue')),
  },
  // Trò mới phase-2 P2-B
  {
    kind: 'truefalse',
    nameVi: 'Đúng Sai Siêu Tốc',
    descVi: 'Nghe câu rồi vuốt phải nếu đúng, vuốt trái nếu sai',
    icon: '✅',
    ...lazy(() => import('./truefalse/TrueFalseView.vue')),
  },
  {
    kind: 'blank',
    nameVi: 'Điền Chỗ Trống',
    descVi: 'Chọn khối chữ còn thiếu trong câu',
    icon: '🕳️',
    ...lazy(() => import('./blank/BlankView.vue')),
  },
  // Gửi Thư Qua Mạng (phase-2 I6): chỉ đảo IT; nội dung chờ tầng IT sau (P2-Q17) nên chưa có ở Chơi tự do (B-4)
  {
    kind: 'network',
    nameVi: 'Gửi Thư Qua Mạng',
    descVi: 'Đưa lá thư qua các nút mạng tới đích',
    icon: '✉️',
    ...lazy(() => import('./network/NetworkView.vue')),
  },
  // Săn Bọ (phase-2 I3): khuôn trò, nội dung chờ tầng IT sau (P2-Q17). Chưa màn nào có đoạn code nên chưa hiện ở
  // Chơi tự do (B-4)
  {
    kind: 'bug',
    nameVi: 'Săn Bọ',
    descVi: 'Chạm vào dòng code có lỗi',
    icon: '🐛',
    ...lazy(() => import('./bug/BugView.vue')),
  },
  {
    kind: 'kanji',
    nameVi: 'Ghép Bộ Kanji',
    descVi: 'Ghép các bộ phận thành chữ Hán',
    icon: '🈴',
    ...lazy(() => import('./kanji/KanjiView.vue')),
  },
  {
    kind: 'assemble',
    nameVi: 'Phòng Lắp Máy',
    descVi: 'Kéo linh kiện vào đúng chỗ trên máy tính',
    icon: '🔧',
    ...lazy(() => import('./assemble/AssembleView.vue')),
  },
  // Màn trùm (phase-2 design §5): chỉ là màn 7 của vùng, trộn các trò của vùng; không có ở Chơi tự do.
  {
    kind: 'boss',
    nameVi: 'Màn Trùm',
    descVi: 'Ôn cả vùng để đuổi Bóng Quên',
    icon: '☁️',
    ...lazy(() => import('./boss/BossView.vue')),
  },
  // Ai Nói Gì (phase-2 G6): lời thoại còn bản nháp, chưa màn nào dùng nên chưa hiện ở Chơi tự do (B-4)
  {
    kind: 'dialog',
    nameVi: 'Ai Nói Gì',
    descVi: 'Nghe nhân vật nói rồi chọn câu trả lời hợp',
    icon: '💬',
    ...lazy(() => import('./dialog/DialogView.vue')),
  },
  {
    kind: 'sort',
    nameVi: 'Dọn Kho Của Byte',
    descVi: 'Kéo mỗi thẻ vào đúng giỏ',
    icon: '🗃️',
    ...lazy(() => import('./sort/SortView.vue')),
  },
  // Truyện Nghe Chọn Nhánh (phase-2 E3): file truyện còn draft, chưa màn nào dùng nên chưa hiện ở Chơi tự do (B-4)
  {
    kind: 'story',
    nameVi: 'Truyện Nghe Chọn Nhánh',
    descVi: 'Nghe truyện rồi chọn cho truyện đi tiếp',
    icon: '📖',
    ...lazy(() => import('./story/StoryView.vue')),
  },
  // Tiệm Bánh Ông Haru (phase-2 J2): chưa vùng nào có màn Tiệm Bánh, thực đơn còn draft nên chưa hiện ở Chơi tự do (B-4)
  {
    kind: 'bakery',
    nameVi: 'Tiệm Bánh Ông Haru',
    descVi: 'Nghe khách gọi món, đặt đúng bánh, đúng số lên khay',
    icon: '🥐',
    ...lazy(() => import('./bakery/BakeryView.vue')),
  },
  {
    kind: 'library',
    nameVi: 'Thư Viện Bay',
    descVi: 'Chạm sách bay có từ cùng nhóm',
    icon: '📚',
    ...lazy(() => import('./library/LibraryView.vue')),
  },
];

/** Màn Thử thách tốc độ của Luyện gõ (phase-2 design §2.5): cùng trò `typing`, mở từ góc Luyện Gõ, không phải một trò riêng. */
export const typingSpeedView = lazy(() => import('./typing/TypingSpeedView.vue')).view;

export function gameInfo(kind: GameKind): GameInfo {
  return games.find((g) => g.kind === kind)!;
}

/**
 * Các trò của một đảo ở Chơi tự do (Vẽ Kana chỉ đảo Nhật, Đưa Bit Về Nhà chỉ đảo IT, Xếp Câu không có ở đảo IT). Ba trò chữ
 * cái và Luyện gõ chỉ chơi qua góc riêng nên không có ở đây (alphabet design §7.4, phase-2 design §2.2). Trò mà đảo chưa có
 * nội dung (mở hết màn cũng không có gì để chơi) cũng không có ở đây (phase-2 B-4). Màn trùm chỉ chơi ở màn 7 của vùng
 * (phase-2 design §5.1), không có ở đây.
 */
export function gamesFor(subject: Subject): GameInfo[] {
  return games.filter(
    (g) =>
      g.kind !== 'boss' && gameAllowed(g.kind, subject) && !isCornerGame(g.kind) && freePlayHasContent(subject, g.kind),
  );
}
