File mẫu nhỏ cho test bộ đọc nguồn (src/parse/*.test.ts). Viết tay theo đúng định dạng của từng nguồn,
không chép từ file nguồn thật; test không tải mạng.

lichess-puzzles.csv: vài dòng câu đố viết tay theo định dạng kho câu đố Lichess (không chép câu thật), đủ ca cho
src/board/lichess.test.ts (câu Trắng giải và Đen giải, bắt tốt qua đường, nhập thành hai cánh, phong cấp, dòng hỏng).
lichess-puzzles.csv.zst là chính file đó nén zstd (test kiểm hai file khớp nhau). Sửa CSV thì nén lại trong container:
node -e "const z=require('zlib'),f=require('fs');f.writeFileSync('lichess-puzzles.csv.zst',z.zstdCompressSync(f.readFileSync('lichess-puzzles.csv')))"
