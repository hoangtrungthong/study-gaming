# Chứng chỉ gốc của Apple

Máy chủ kiểm chữ ký giao dịch App Store và thông báo máy chủ V2 (`apps/server/src/billing/app-store.client.ts`) bằng
`SignedDataVerifier` của `@apple/app-store-server-library`, tin các chứng chỉ gốc `*.cer` (DER) trong thư mục này. Đây là
chứng chỉ công khai, không phải bí mật.

| File                 | Nguồn                                                         | SHA-256                                                                                           | Hết hạn    |
| -------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------- |
| `AppleRootCA-G3.cer` | https://www.apple.com/certificateauthority/AppleRootCA-G3.cer | `63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79` | 2039-04-30 |

Tải ngày 2026-12-15. Giao dịch ký của StoreKit 2 dùng chuỗi chứng chỉ ECC nối về Apple Root CA - G3 nên chỉ cần file này.
Kiểm lại dấu vân tay với trang https://www.apple.com/certificateauthority/ khi thay file:

```sh
node -e "console.log(new (require('crypto').X509Certificate)(require('fs').readFileSync('apps/server/certs/apple/AppleRootCA-G3.cer')).fingerprint256)"
```

Thêm gốc mới (Apple đổi chuỗi ký): chép file `.cer` vào đây, máy chủ đọc mọi `*.cer` lúc khởi động. Thư mục được đóng vào
image máy chủ qua `files` của `apps/server/package.json`.
