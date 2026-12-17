import type { PackJwk } from './types.js';

/**
 * Khoá công khai app tin để kiểm chữ ký gói nội dung (engagement design §8.4, CP-Q3): `keyId` → JWK. Đủ thì có 2 khoá: khoá
 * đang dùng và khoá dự phòng (chưa từng dùng ký). Thứ tự là thứ tự đổi khoá: khoá đang dùng trước, khoá dự phòng sau (danh mục
 * chỉ được cho thôi dùng khoá đứng trước khoá ký nó).
 *
 * Hiện **chưa có khoá nào**: chủ sản phẩm tạo 2 cặp khoá bằng `pnpm content-sources pack-keygen` trên máy của mình rồi chép 2
 * khoá công khai vào đây (các bước ở `docs/deploy.md`, mục "Gói nội dung"). Khi danh sách rỗng, app không nhận gói nào. Không
 * bao giờ đặt khoá riêng vào repo.
 */
export const PACK_KEYS: Readonly<Record<string, PackJwk>> = {};
