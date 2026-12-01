import { reactive } from 'vue';
import { safeLocalStorage } from '../ads/storage';

/**
 * Hồ sơ chưa trả lời nhóm tuổi (spec mvp-ads CC-7). Hồ sơ chép từ cài đặt bản cũ (CC-4 của mvp-progress) mang nhóm tuổi
 * mặc định 'choi' của bản cũ, không phải câu trả lời của người dùng: quảng cáo coi như Mầm cho tới khi người dùng chọn lại
 * nhóm tuổi ở Cài đặt. Lưu trên máy, chỉ là danh sách mã hồ sơ.
 */
export const AGE_UNANSWERED_KEY = 'tomo.ageUnanswered.v1';

type AgeStorage = Pick<Storage, 'getItem' | 'setItem'> | null;

export function createAgeAnswers(storage: AgeStorage) {
  const ids = reactive(new Set<string>(read()));

  function read(): string[] {
    try {
      const raw: unknown = JSON.parse(storage?.getItem(AGE_UNANSWERED_KEY) ?? '[]');
      return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  function save(): void {
    try {
      storage?.setItem(AGE_UNANSWERED_KEY, JSON.stringify([...ids]));
    } catch {
      // Không lưu được: vẫn nhớ trong phiên
    }
  }

  return {
    isUnanswered: (profileId: string): boolean => ids.has(profileId),
    markUnanswered(profileId: string): void {
      ids.add(profileId);
      save();
    },
    /** Người dùng vừa chọn nhóm tuổi ở Cài đặt (qua cổng phụ huynh). */
    markAnswered(profileId: string): void {
      if (!ids.delete(profileId)) return;
      save();
    },
  };
}

export const ageAnswers = createAgeAnswers(safeLocalStorage());
