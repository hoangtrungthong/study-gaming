# Phông bàn cờ

Spec cờ vua / cờ tướng: `.kiro/specs/chess/design.md` §12, CH-Q32 và CH-Q34. Code: `apps/game/src/theme/fonts.ts`,
test: `apps/game/src/theme/fonts.test.ts`.

## 1. Ký hiệu quân cờ vua (CH-Q34)

- Gói `@fontsource/noto-sans-symbols-2` 5.3.1 (OFL-1.1, giấy phép trong gói: `LICENSE`).
- `fonts.ts` nhập `@fontsource/noto-sans-symbols-2/symbols-400.css`: nguyên phần `symbols`, không cắt.
  File `noto-sans-symbols-2-symbols-400-normal.woff2` nặng 382.424 byte. CSS của gói còn khai bản `.woff` (290.812 byte)
  làm phông dự phòng: Vite chép vào bản build nhưng không precache (`globPatterns` chỉ có `woff2`).
- Test đọc bảng `cmap` của file woff2 trong gói: đủ 12 ký hiệu U+2654…U+265F (♔♕♖♗♘♙♚♛♜♝♞♟).

## 2. Chữ Hán quân cờ tướng (CH-Q32)

File `apps/game/public/fonts/tomo-xiangqi.woff2` (4.300 byte, SHA-256
`2e6a802325f71eacd89dfe1d8f3bda2c14fcc89a7e997aabe12e0aa0a29c8992`) là bản cắt của Noto Sans TC Bold, chỉ còn đúng 18 chữ:
14 chữ quân bộ truyền thống (Đỏ 帥 仕 相 俥 傌 炮 兵, Đen 將 士 象 車 馬 砲 卒) và 楚 河 漢 界 của sông. Giấy phép đi
kèm: `apps/game/public/fonts/OFL-NotoSansTC.txt` (dòng bản quyền lấy từ bảng `name` của phông gốc + `LICENSE` của repo
noto-cjk). `fonts.ts` gắn `@font-face "Tomo Xiangqi"` (nét 700, `unicode-range` đúng 18 chữ, đường dẫn theo `BASE_URL`).

### Phông gốc

| Mục | Giá trị |
|---|---|
| Nguồn | Repo chính thức [notofonts/noto-cjk](https://github.com/notofonts/noto-cjk), tag `Sans2.004` |
| File | <https://raw.githubusercontent.com/notofonts/noto-cjk/Sans2.004/Sans/SubsetOTF/TC/NotoSansTC-Bold.otf> |
| Phiên bản (bảng `name`) | `Version 2.004;hotconv 1.0.118;makeotfexe 2.5.65603` (`2.004;GOOG;NotoSansTC-Bold;ADOBE`) |
| SHA-256 | `55420b259eb119bf5f2a0aadba10cf9d736c12d64ab93e78546d69ef5f43558b` (5.839.972 byte) |
| Giấy phép | <https://raw.githubusercontent.com/notofonts/noto-cjk/Sans2.004/LICENSE> (OFL 1.1, SHA-256 `6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2`) |
| Bản quyền | `© 2014-2021 Adobe (http://www.adobe.com/).` Bản 2.004 không khai Reserved Font Name nên giữ tên trong file cắt được |

### Lệnh cắt

Công cụ cắt (fonttools) chỉ chạy một lần trên máy dev trong container bỏ đi, **không** phải phụ thuộc của dự án:

```sh
mkdir -p /tmp/xiangqi-font/src /tmp/xiangqi-font/out && cd /tmp/xiangqi-font
curl -sSL -o src/NotoSansTC-Bold.otf \
  https://raw.githubusercontent.com/notofonts/noto-cjk/Sans2.004/Sans/SubsetOTF/TC/NotoSansTC-Bold.otf
curl -sSL -o src/LICENSE https://raw.githubusercontent.com/notofonts/noto-cjk/Sans2.004/LICENSE
sha256sum src/NotoSansTC-Bold.otf   # phải ra 55420b25…f43558b
docker run --rm -v "$PWD:/w" -w /w python:3.12-slim sh -c '
  pip install -q fonttools==4.61.1 brotli==1.2.0 &&
  pyftsubset src/NotoSansTC-Bold.otf --text="帥仕相俥傌炮兵將士象車馬砲卒楚河漢界" \
    --layout-features="" --desubroutinize --flavor=woff2 --output-file=out/tomo-xiangqi.woff2'
cp out/tomo-xiangqi.woff2 <repo>/apps/game/public/fonts/
{ printf 'Copyright 2014-2021 Adobe (http://www.adobe.com/).\n\n'; tr -d '\r' < src/LICENSE; } \
  > <repo>/apps/game/public/fonts/OFL-NotoSansTC.txt
```

- `--layout-features=""`: bỏ bảng thay chữ / căn chữ (quân chỉ có một chữ, không cần), file nhỏ hơn.
- `--desubroutinize`: bỏ subroutine CFF, Brotli nén tốt hơn.
- Thêm chữ thì sửa cả chuỗi `--text` ở trên lẫn `XIANGQI_CHARS` (`fonts.ts`), cắt lại; `fonts.test.ts` so `cmap` của file
  với `XIANGQI_CHARS` (đúng 18 chữ, không thừa, không thiếu) và kiểm tài liệu này chứa đúng chuỗi đó.
