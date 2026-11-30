import { phrases } from '@study/content';

/** Một hình đại diện của hồ sơ. Chưa có hình vẽ (Q-6) nên dùng emoji; `id` được lưu trong gói tiến độ, không đổi. */
export interface Avatar {
  id: string;
  emoji: string;
  /** Tên hình, cũng là câu đọc cho nhóm Mầm (có trong `phrases`). */
  label: string;
}

export const avatars: readonly Avatar[] = [
  { id: 'tomo', emoji: '🤖', label: phrases.profileAvatarTomo },
  { id: 'cat', emoji: '🐱', label: phrases.profileAvatarCat },
  { id: 'dog', emoji: '🐶', label: phrases.profileAvatarDog },
  { id: 'rabbit', emoji: '🐰', label: phrases.profileAvatarRabbit },
  { id: 'fox', emoji: '🦊', label: phrases.profileAvatarFox },
  { id: 'panda', emoji: '🐼', label: phrases.profileAvatarPanda },
  { id: 'frog', emoji: '🐸', label: phrases.profileAvatarFrog },
  { id: 'penguin', emoji: '🐧', label: phrases.profileAvatarPenguin },
];

/** Hình của một hồ sơ; mã lạ (gói từ bản mới hơn có hình mới) thì hiện Tomo. */
export function avatarOf(id: string): Avatar {
  return avatars.find((a) => a.id === id) ?? avatars[0]!;
}
