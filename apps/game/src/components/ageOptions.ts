import { phrases, type AgeGroup } from '@study/content';

/** Bốn nhóm tuổi (thứ tự như `AGE_GROUPS`) cho màn Cài đặt và màn tạo hồ sơ; `phrase` là câu đọc tên nhóm (Yêu cầu 1.1). */
export interface AgeOption {
  id: AgeGroup;
  icon: string;
  name: string;
  hint: string;
  phrase: string;
}

export const ageOptions: readonly AgeOption[] = [
  { id: 'hat', icon: '🌰', name: 'Hạt', hint: 'khoảng 3–4 tuổi', phrase: phrases.profileAgeHat },
  { id: 'mam', icon: '🌱', name: 'Mầm', hint: 'khoảng 5–8 tuổi', phrase: phrases.profileAgeMam },
  { id: 'choi', icon: '🌿', name: 'Chồi', hint: 'khoảng 9–14 tuổi', phrase: phrases.profileAgeChoi },
  { id: 'cay', icon: '🌳', name: 'Cây', hint: '15 tuổi trở lên', phrase: phrases.profileAgeCay },
];
