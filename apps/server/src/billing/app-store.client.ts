import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Environment,
  SignedDataVerifier,
  VerificationException,
  VerificationStatus,
  type JWSTransactionDecodedPayload,
} from '@apple/app-store-server-library';
import { AppError } from '../common/errors.js';
import type { AppStoreConfig } from './config.js';

/** Giao dịch App Store đã kiểm chữ ký, mã app và môi trường. */
export type AppleTransaction = JWSTransactionDecodedPayload;

/** Thông báo máy chủ V2 đã kiểm chữ ký; `transaction` là `data.signedTransactionInfo` đã kiểm (nếu có). */
export interface AppleNotification {
  type: string;
  subtype: string | null;
  uuid: string | null;
  transaction: AppleTransaction | null;
}

/** Lớp mỏng quanh `SignedDataVerifier` của Apple (phase-2 §9.4); test dùng bản có chứng chỉ gốc giả (`FakeAppStore`). */
export interface AppStoreClient {
  /** Giao dịch ký (`jwsRepresentation` của StoreKit 2). Sai → 400 `invalid_transaction`; chưa kiểm được → 503. */
  transaction(signed: string): Promise<AppleTransaction>;
  /** `signedPayload` của App Store Server Notifications V2. Sai → 400 `invalid_notification`; chưa kiểm được → 503. */
  notification(signedPayload: string): Promise<AppleNotification>;
}

/**
 * Chứng chỉ gốc của Apple (DER), tải từ https://www.apple.com/certificateauthority/ — `apps/server/certs/apple/README.md`
 * ghi nguồn và dấu vân tay. Cùng độ sâu từ `src/billing` và `dist/billing`.
 */
export const APPLE_ROOTS_DIR = fileURLToPath(new URL('../../certs/apple', import.meta.url));

export function loadAppleRoots(dir = APPLE_ROOTS_DIR): Buffer[] {
  const files = readdirSync(dir).filter((name) => name.endsWith('.cer'));
  if (files.length === 0) throw new Error(`Không có chứng chỉ gốc Apple (*.cer) trong ${dir}`);
  return files.sort().map((name) => readFileSync(join(dir, name)));
}

const ENVIRONMENTS = { Production: Environment.PRODUCTION, Sandbox: Environment.SANDBOX } as const;

/**
 * Lỗi kiểm chữ ký. `reason` (mã trạng thái của thư viện) chỉ để ghi log, không nằm trong thân trả về (không cho người giả mạo
 * biết bước kiểm nào hỏng; `toErrorBody` chỉ chép `extra`).
 */
export class AppStoreError extends AppError {
  constructor(
    code: string,
    message: string,
    status: number,
    readonly reason: string,
  ) {
    super(code, message, status);
  }
}

/**
 * Lỗi của thư viện → lỗi trả app. Chữ ký / chứng chỉ / mã app / môi trường sai là 400. Kiểm thu hồi chứng chỉ (OCSP) lỗi mạng
 * và lỗi lạ (không phải `VerificationException`) là lỗi tạm: 503 để app / Apple gửi lại.
 */
function failure(error: unknown, code: string): AppStoreError {
  if (!(error instanceof VerificationException)) {
    return new AppStoreError('app_store_unavailable', 'Chưa kiểm tra được với App Store. Thử lại sau.', 503, 'UNKNOWN');
  }
  const reason = VerificationStatus[error.status] ?? 'UNKNOWN';
  if (error.status === VerificationStatus.RETRYABLE_VERIFICATION_FAILURE) {
    return new AppStoreError('app_store_unavailable', 'Chưa kiểm tra được với App Store. Thử lại sau.', 503, reason);
  }
  return new AppStoreError(code, 'Giao dịch không hợp lệ.', 400, reason);
}

/**
 * Client thật. `onlineChecks` bật kiểm thu hồi chứng chỉ (OCSP, gọi máy chủ Apple) và kiểm hạn theo giờ hiện tại; chỉ tắt trong
 * test (chuỗi chứng chỉ giả không có OCSP). Mỗi môi trường một bộ kiểm; giao dịch sai môi trường thì thử bộ tiếp theo.
 */
export function createAppStoreClient(
  config: AppStoreConfig,
  roots: Buffer[] = loadAppleRoots(),
  onlineChecks = true,
): AppStoreClient {
  const verifiers = config.environments.map(
    (env) =>
      new SignedDataVerifier(roots, onlineChecks, ENVIRONMENTS[env], config.bundleId, config.appAppleId ?? undefined),
  );

  async function first<T>(run: (v: SignedDataVerifier) => Promise<T>, code: string) {
    let last: unknown;
    for (const verifier of verifiers) {
      try {
        return { verifier, value: await run(verifier) };
      } catch (error) {
        last = error;
        if (!(error instanceof VerificationException) || error.status !== VerificationStatus.INVALID_ENVIRONMENT) break;
      }
    }
    throw failure(last, code);
  }

  return {
    async transaction(signed) {
      return (await first((v) => v.verifyAndDecodeTransaction(signed), 'invalid_transaction')).value;
    },
    async notification(signedPayload) {
      const { verifier, value } = await first(
        (v) => v.verifyAndDecodeNotification(signedPayload),
        'invalid_notification',
      );
      const signed = value.data?.signedTransactionInfo;
      let transaction: AppleTransaction | null = null;
      if (signed) {
        try {
          transaction = await verifier.verifyAndDecodeTransaction(signed);
        } catch (error) {
          throw failure(error, 'invalid_notification');
        }
      }
      return {
        type: value.notificationType ?? '',
        subtype: value.subtype ?? null,
        uuid: value.notificationUUID ?? null,
        transaction,
      };
    },
  };
}
