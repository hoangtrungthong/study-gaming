import { emptyProgress, levelStates, type IslandStates, type Subject } from '@study/content';
import { activeDoc } from './store';

// Chưa có hồ sơ (không mở được kho tiến độ): bản đồ như hồ sơ mới, chỉ màn 1 mở.
const NO_PROGRESS = emptyProgress({
  profileId: '',
  deviceId: '',
  now: new Date(0),
  ageGroup: 'choi',
  avatar: '',
  settings: {},
});

/** Trạng thái bản đồ một đảo của hồ sơ đang chơi (đọc `activeDoc`, dùng được trong `computed`). */
export function islandStates(subject: Subject): IslandStates {
  return levelStates(activeDoc.value ?? NO_PROGRESS, subject);
}
