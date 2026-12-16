# Tài liệu yêu cầu — Ôn tập lặp lại ngắt quãng (review-srs)

> Viết ngày 2026-12-01. Chưa code. **Cập nhật 2026-12-01:** chủ sản phẩm chốt SR-Q1…SR-Q13 theo đề xuất; cả 13 câu đã chuyển
> sang "Quyết định đã thống nhất" (mục "Điểm chốt 2026-12-01"). Không còn câu chờ chốt.

## Giới thiệu

Kịch bản gọi tính năng này là **"Ôn tập thông minh"** (`docs/game-design.md:301`): từ hay sai hoặc bị lỡ được hỏi lại sau
một khoảng ngày tăng dần. Nó nằm ở giai đoạn 2 (`docs/game-design.md:540`, `docs/feature-checklist.md:67`).

Spec này lo:

- **Lịch ôn** của từng hồ sơ: mỗi mục học có một "thẻ" ghi bậc và ngày đến hạn.
- **Ghi kết quả** của mọi lượt chơi vào lịch.
- **Lượt ôn**: chọn thẻ đến hạn, chơi bằng các trò có sẵn, **đổi trò giữa các phần / các lượt** cho đỡ chán.
- **Chỗ vào ôn**: nhiệm vụ hôm nay và bản đồ đảo (SR-Q2).
- **Dữ liệu**: thêm trường vào gói tiến độ, nâng phiên bản, luật gộp khi đồng bộ.
- Số liệu tổng hợp cho Góc phụ huynh sau này.

**Ngoài phạm vi:**

| Phần | Thuộc |
|---|---|
| Góc phụ huynh (màn hình, đặt giới hạn giờ) | spec Góc phụ huynh, giai đoạn 2 |
| Màn trùm cuối vùng, Bóng Quên có hình | giai đoạn 2; hình chờ Q-6 |
| Sổ Tay (kịch bản 6.2) | spec riêng; spec này chỉ cung cấp hàm đọc lịch |
| Trò mới (G6–G8, J2, J3, E1–E3, I2–I9) | các spec trò chơi giai đoạn 2 |
| Gọi mạng đồng bộ, máy chủ | `mvp-accounts` (spec này chỉ đổi kiểu và hàm gộp) |
| Thứ tự trò trong các màn thường trên bản đồ | spec nội dung (`content-sources`), không thuộc spec này |

## Hiện trạng đã rà trong code (main `6c5b653`)

### Dữ liệu đang có cho ôn tập (mvp-progress CC-16)

- Mỗi từ có bộ đếm `ItemCounter { seen, wrong, lastDay }` (`packages/content/src/progress/types.ts:33-37`), nằm trong
  `byDevice[deviceId].items` (`types.ts:40-51`). **Không có ngày đến hạn, không có bậc.**
- Ghi bộ đếm ở `countItems` (`packages/content/src/progress/record.ts:69-77`): mọi id trong `firstTry ∪ wrong ∪ hinted`
  được `seen + 1`; id trong `wrong` được `wrong + 1`; `lastDay = hôm nay`. Gọi từ `recordLevel` (`record.ts:83`) cho mọi
  lượt: màn thật, Chơi tự do (`-free`) và trận ôn tập (`review-…`).
- Lượt không ghi sao màn: `isStarLevel` (`record.ts:30-32`) bỏ `-free` và `review-…`.
- Id trong `LevelResult` (`apps/game/src/games/result.ts:4-16`) không chỉ là từ: Xếp Câu ghi id câu
  (`games/sentence/SentenceGame.ts:90-96`), Vẽ Kana ghi chính chữ kana (`games/kana/KanaTrace.ts:51-57`). Vì vậy bộ đếm
  hiện trộn id từ, id câu và chữ kana.
- Kanji không phải đơn vị riêng: từ có kanji là `LearnItem` có `reading` + `hanViet` (`packages/content/src/types.ts:51-78`;
  `ja.json` có 7 từ có `hanViet`). Chưa có trò Ghép Bộ Kanji (J3).

### Gói tiến độ và đồng bộ

- `ProgressDocV1` (`types.ts:70-85`), `PROGRESS_SCHEMA = 1` (`types.ts:9`). Gói lưu nguyên JSON trong bảng `progress`
  (`apps/game/src/db/schema.ts:7-16`) và là đơn vị đồng bộ với máy chủ (`SyncRequestV1` / `SyncResponseV1`, `types.ts:96-108`).
- `mergeProgress` (`packages/content/src/progress/merge.ts:81-96`) giao hoán, kết hợp, chạy lại không đổi. Bộ đếm từng từ gộp
  bằng `max` theo máy (`mergeItem`, `merge.ts:52-56`); trường "sửa sau cùng" dùng `latest` (`merge.ts:26-32`: `updatedAt`, rồi
  `updatedBy`, rồi nội dung).
- `migrateProgress` (`packages/content/src/progress/migrate.ts:102-123`): `schema` lớn hơn bản app → `'newer'` (chỉ đọc, ngừng
  đồng bộ hồ sơ đó); bản sau thêm trường thì tăng `schema` và thêm một bước (mvp-progress design §5.3).
- Máy chủ chưa có (`apps/` chỉ có `game`); `mvp-accounts` đã thiết kế máy chủ gọi đúng `migrateProgress` + `mergeProgress`
  và bỏ qua gói `'newer'` (`.kiro/specs/mvp-accounts/design.md:259-286`).
- Bảng SQLite: `schema_version`, `device_state`, `progress`, `progress_corrupt` (`apps/game/src/db/schema.ts:7-16`); thêm bảng
  bằng bước mới ở cuối `MIGRATIONS`.

### Ôn tập đang có: một trận Mưa Chữ trong nhiệm vụ hôm nay (CC-13)

- `makeMission` (`packages/content/src/progress/mission.ts:88-113`): 3 task màn + 1 task `review` gồm tối đa
  `REVIEW_ITEM_COUNT` từ (`mission.ts:15`: Mầm 5, Chồi 8, Cây 8).
- Chọn từ ôn: `reviewItems` (`mission.ts:59-80`) chỉ lấy từ của **đảo chơi gần nhất**, xếp tỉ lệ sai giảm dần rồi `lastDay`
  cũ trước. Không theo lịch.
- Trận ôn luôn là **Mưa Chữ**: `playReview` (`apps/game/src/App.vue:208-212`) tạo màn `{ id: 'review-<ngày>', game: 'rain' }`;
  thẻ nhiệm vụ ghi cứng "Mưa Chữ ôn tập" (`apps/game/src/components/MissionCard.vue:58`); lời Tomo `missionIntro`
  (`packages/content/src/phrases.ts:43`).
- Task ôn đánh dấu xong theo ngày lấy từ mã `review-<ngày>` (`record.ts`, `markMissions`).
- Mưa Chữ: từ chạm đất vào `wrong` (`apps/game/src/games/rain/RainGame.ts:62-64`), khớp kịch bản "đưa vào danh sách Ôn tập"
  (`docs/game-design.md:116`).

### Các trò dùng lại được để ôn

- Trò nhận danh sách `items` (từ): Ghép Đôi `match`, Mưa Chữ `rain`, Hứng Sao `star`, Nghe Chọn `listen`, Lật Thẻ Nhớ
  `memory`, Viết Lại Từ `write` (`packages/content/src/types.ts:117-133`, chú thích trường `items`). Luật ở class TS thuần có
  test (`games/match/MatchGame.ts`, `games/rain/RainGame.ts`…).
- Trò cần nội dung riêng: Xếp Câu (`sentences`), Vẽ Kana (`kana`), Đưa Bit Về Nhà (`maze`).
- Trò theo đảo: `gameAllowed` (`packages/content/src/regions.ts:75-80`): kana chỉ đảo Nhật, maze chỉ đảo IT, sentence không có
  ở đảo IT. Danh sách trò: `apps/game/src/games/registry.ts:22-86`.
- Viết Lại Từ có 3 mức `copy` / `recall` / `dictation` (`games/ageConfig.ts:67-73`, `games/write/WriteGame.ts:54`).

### Nhóm tuổi, giờ chơi, Đèn Pin, quảng cáo

- Cấu hình theo nhóm: `apps/game/src/games/ageConfig.ts` (vd. `MATCH_CONFIG` 3/4/5 cặp, `RAIN_CONFIG` Mầm 1 hạt mưa).
- Giờ chơi: `PLAY_LIMIT_MINUTES` Mầm 20, Chồi 30, Cây không (`apps/game/src/progress/playTime.ts:11`); chỉ đếm khi màn
  `game` (`App.vue:273`), nên trận ôn hiện **có** tính giờ; Mầm hết giờ thì trận ôn cũng phải qua cổng phụ huynh
  (`App.vue:177-181`).
- Đèn Pin: kho theo hồ sơ (`packages/content/src/progress/hints.ts`); quà Mầm 1/ngày học được thêm ở **mọi** lượt ghi, kể cả
  trận ôn (`record.ts:119`).
- Chuỗi ngày: trận ôn đã tính ngày học (`recordLevel` thêm `activeDays` cho mọi lượt; mvp-progress CC-14).
- Quảng cáo: `decide` từ chối khi đang chơi (`apps/game/src/ads/rules.ts:125`) và với Mầm (`rules.ts:122`). Màn `game` là
  `'playing'` (`App.vue:258-266`), nên trận ôn là màn "đang chơi". Bảng kết quả của trận ôn **đếm như một màn** cho quảng cáo
  toàn màn hình của Cây (`components/ResultPanel.vue:17-18` gọi `adService.onResultShown()` → `recordResult`, `rules.ts:73`).

### Tra cứu bên ngoài (2026-12-01)

| Nguồn | Điều liên quan |
|---|---|
| [SuperMemo — thuật toán SM-2](https://super-memory.com/english/ol/sm2.htm) | Người học tự chấm 0–5; hệ số dễ EF bắt đầu 2,5 (thấp nhất 1,3); khoảng 1 ngày, 6 ngày, rồi nhân EF; chấm < 3 thì về khoảng đầu |
| [SuperMemo World — điều kiện dùng SM-2](https://www.supermemo.com/en?p=34058) | Công ty cho phép dùng SM-2 trong phần mềm khác **nếu kèm ghi chú bản quyền**; đây là chính sách trên blog, không phải giấy phép chính thức |
| [ts-fsrs (open-spaced-repetition)](https://github.com/open-spaced-repetition/ts-fsrs) | Thư viện FSRS bằng TypeScript, **MIT**; chấm 4 mức (Again / Hard / Good / Easy); README ghi bản v6 cần Node ≥ 24 (dự án dùng Node 22, `AGENTS.md` mục 4); là thư viện mới nên phải hỏi (`AGENTS.md` mục 6) |
| [Anki FAQ — thuật toán](https://docs.ankiweb.net/faqs/what-spaced-repetition-algorithm) | Anki dùng biến thể SM-2 và có FSRS; các thuật toán SuperMemo mới hơn là độc quyền |
| [Wikipedia — Leitner system](https://en.wikipedia.org/wiki/Leitner_system) | Hộp Leitner (1972): đúng thì lên hộp, sai thì về hộp 1; hộp cao ôn thưa hơn. Là phương pháp, không có giấy phép |

Kết luận tra cứu: SM-2 và FSRS cần người học **tự chấm nhiều mức**, hợp người lớn dùng thẻ ghi nhớ hơn trẻ chơi game (trò
của dự án chỉ biết đúng / sai / nhờ Đèn Pin). Bậc cố định (kịch bản) và hộp Leitner chỉ cần đúng / sai, không cần thư viện.

## Quyết định đã thống nhất (ràng buộc đầu vào)

Chỉ gồm điều đã chốt ở kịch bản mục 12.1, ở spec trước, hoặc do chủ sản phẩm nói trực tiếp:

1. **Yêu cầu của chủ sản phẩm, 2026-12-01 (nguyên văn):** "để tạo hứng thú thì mỗi bài học nên là một màn game khác nhau để
   tránh nhàm chán". Áp vào ôn tập: một lượt ôn không lặp một trò mãi; các lượt ôn liên tiếp (hoặc các phần trong một lượt)
   dùng trò khác nhau, xoay vòng trong các trò hợp với loại thẻ và nhóm tuổi. Cách xoay cụ thể: SR-Q4, SR-Q5.
2. Ôn tập thông minh thuộc **giai đoạn 2** (kịch bản mục 11 dòng "2. Mở rộng"; mvp-progress CC-1 đã chốt phạm vi MVP không có
   mục này).
3. **Phải chơi được hoàn toàn khi không có mạng** (12.1). Lịch ôn lưu trên máy, tính trên máy.
4. Máy chủ đồng bộ "sao, sổ tay, **lịch ôn tập** giữa các máy" (`docs/game-design.md:514`). Gộp phải giao hoán, kết hợp, chạy
   lại không đổi; không hỏi người chơi "giữ bản nào" (mvp-progress CC-20).
5. Code dùng chung với máy chủ đặt ở `packages/content/src/progress/` (mvp-progress CC-21). Thêm trường vào gói thì tăng
   `schema` và thêm bước `migrateProgress` (mvp-progress design §5.3).
6. Nhiệm vụ hôm nay gồm **3 màn + 1 trận ôn tập** (mvp-progress CC-13, kịch bản mục 9). Ngày học = xong ít nhất 1 lượt, kể cả
   trận ôn (CC-14). Ngày theo lịch giờ máy, chuỗi `YYYY-MM-DD` (CC-15).
7. Giờ chơi đếm khi đang ở trong trò (CC-18); Mầm hết giờ thì mọi trò khoá tới hết ngày (CC-27).
8. Đèn Pin dùng ở mọi màn; dùng thì tối đa 2 sao; Mầm được tặng 1 / ngày học (12.1, mvp-progress Yêu cầu 12).
9. Quảng cáo: Mầm không có; **không bao giờ hiện khi đang chơi một màn, đang gõ, đang nghe giải thích, mất mạng**
   (kịch bản 10.5).
10. Không phạt nặng; nghe thay vì đọc; song ngữ; dữ liệu trẻ em không gửi ra ngoài khi chưa cần (`AGENTS.md` mục 2).
11. Dữ liệu offline dùng SQLite (12.1). Thêm thư viện phải hỏi trước (`AGENTS.md` mục 6).

**Kịch bản có mô tả, nhưng chưa từng được hỏi như một lựa chọn:** mục 9 ghi "hỏi lại sau 1, 3, 7, 14 ngày … Ôn tập chủ yếu
bằng Mưa Chữ và Viết Lại Từ" (`docs/game-design.md:301`) và "Ngày mai: Bóng Quên làm mưa bằng những từ sắp quên"
(`:294`). Câu "chủ yếu bằng Mưa Chữ và Viết Lại Từ" khác với yêu cầu ngày 2026-12-01 ở trên. Spec đã đưa mô tả mục 9 làm
phương án đứng đầu của SR-Q1 và SR-Q4; chủ sản phẩm chốt hai câu này ngày 2026-12-01 (bên dưới).

### Điểm chốt 2026-12-01 (SR-Q1…SR-Q13)

Chủ sản phẩm chốt cả 13 câu theo phương án đã đề xuất, ngày 2026-12-01. Giữ các phương án khác và lý do để biết vì sao chọn.
"Việc liên quan" trỏ tới `tasks.md`.

**SR-Q1. Thuật toán lịch ôn.**

- (A) Theo kịch bản mục 9: bậc cố định **1, 3, 7, 14 ngày**; sai thì về bậc đầu. Kịch bản không nói sau 14 ngày thì sao.
- (B) Hộp Leitner 5 hộp (khoảng 1, 2, 4, 8, 16 ngày).
- (C) SM-2 (tự viết, kèm ghi chú bản quyền SuperMemo).
- (D) FSRS qua thư viện `ts-fsrs` (MIT, thư viện mới).
- **Đã chốt (2026-12-01):** (A) có thêm một bậc cuối: **1 → 3 → 7 → 14 → 30 ngày**, đến bậc 30 thì giữ 30 ngày mỗi lần ("đã thuộc").
  Sai thì về bậc 1 ngày.
- Lý do: đúng con số kịch bản; trò chỉ biết đúng / sai nên không cần chấm nhiều mức như SM-2 / FSRS; trẻ không tự chấm được
  "khó / dễ"; không thêm thư viện, không vướng Node 24 hay ghi chú bản quyền; trạng thái một thẻ nhỏ nên gộp đơn giản;
  phụ huynh dễ hiểu ("ôn lại sau 3 ngày"). Thêm bậc 30 để từ đã thuộc vẫn được nhắc thưa.
- **Thay bởi learning-loop LL-Q1 (2026-12-14):** lịch ôn đổi sang lịch thích ứng (biến thể SM-2 rút gọn, chỉ số nguyên,
  `.kiro/specs/learning-loop/design.md` §2); thang trên chỉ còn để chuyển thẻ cũ. Ghi chú bản quyền SuperMemo nằm trong
  comment `progress/srs.ts` và màn Nguồn dữ liệu (`SRS_CREDIT`). Nội dung đã chốt ở trên giữ nguyên để biết lịch sử.
- Việc liên quan: 1, 2.

**SR-Q2. Ôn ở đâu.**

- (A) Như hiện trạng: chỉ task ôn trong Nhiệm vụ hôm nay (`MissionCard.vue`), đổi nội dung từ "từ sai nhiều" sang "thẻ đến hạn".
- (B) (A) + nút **"Ôn"** trên bản đồ mỗi đảo, hiện số thẻ đến hạn của đảo đó.
- (C) Màn "Ôn hôm nay" riêng ở trang chủ, tách khỏi nhiệm vụ.
- (D) Chen thẻ đến hạn vào màn thường.
- **Đã chốt (2026-12-01):** (B). Ôn ở bản đồ hay ở nhiệm vụ đều tính là xong task ôn của nhiệm vụ hôm đó.
- Lý do: giữ hình dạng nhiệm vụ đã chốt (CC-13). Lượt ôn chơi một bộ từ, một giọng đọc, nên mỗi lượt thuộc một đảo
  (`mission.ts:59-80` đã làm vậy); nút trên bản đồ cho bé ôn đảo khác mà không cần màn mới. (D) làm đổi nội dung màn đã soạn
  và lẫn với sao màn.
- Việc liên quan: 7, 9.

**SR-Q3. Bao nhiêu thẻ: mỗi lượt và mỗi ngày, theo nhóm tuổi.**

- (A) Như hiện trạng: một lượt Mầm 5, Chồi 8, Cây 8 từ (`mission.ts:15`); không có trần ngày.
- (B) Mỗi lượt như (A); thêm **trần mỗi ngày** cho mỗi hồ sơ.
- (C) Không chia lượt: ôn hết thẻ đến hạn trong một lần.
- **Đã chốt (2026-12-01):** (B): mỗi phần của lượt Mầm 5, Chồi 8, Cây 8 thẻ; trần ngày **Mầm 10, Chồi 24, Cây 40** thẻ. Hết trần thì nút
  ôn báo "Hôm nay ôn đủ rồi"; thẻ còn lại để sang mai, **không hạ bậc**. Chọn thẻ: quá hạn lâu nhất trước, rồi bậc thấp, rồi id.
- Lý do: nghỉ vài ngày thì thẻ dồn; trần ngày giữ lượt ôn ngắn, hợp giới hạn 20 / 30 phút. Không hạ bậc vì "không phạt nặng".
- Việc liên quan: 5.

**SR-Q4. Trò nào dùng để ôn, theo loại thẻ và nhóm tuổi.**

- (A) Như hiện trạng: chỉ Mưa Chữ.
- (B) Theo kịch bản mục 9: Mưa Chữ và Viết Lại Từ.
- (C) Mọi trò nhận `items`: Nghe Chọn, Ghép Đôi, Lật Thẻ Nhớ, Hứng Sao, Mưa Chữ, Viết Lại Từ.
- **Đã chốt (2026-12-01):** (C), chia hai nhóm:
  - **Nhận ra:** Nghe Chọn, Ghép Đôi, Hứng Sao, Lật Thẻ Nhớ.
  - **Nhớ lại (gõ):** Mưa Chữ, Viết Lại Từ.
  - Chồi / Cây: một lượt có 2 phần, phần 1 nhận ra, phần 2 nhớ lại, **cùng các thẻ đó**. Bé dừng sau phần 1 vẫn được tính
    là đã ôn (task ôn của nhiệm vụ tính xong khi xong phần 1).
  - Mầm: một lượt 1 phần, chỉ nhóm nhận ra (xem SR-Q9).
  - Thẻ câu / kana (nếu SR-Q6 chọn có): câu dùng Xếp Câu, kana dùng Vẽ Kana.
- Lý do: đúng yêu cầu 2026-12-01 (đổi trò); vẫn giữ Mưa Chữ và Viết Lại Từ của kịch bản ở phần nhớ lại. Nhận ra trước, gõ sau
  là đi từ dễ tới khó. Mầm gõ còn khó (bàn phím ảo) nên chỉ nhận ra.
- Việc liên quan: 6, 8.

**SR-Q5. Cách xoay vòng trò.**

- (A) Mỗi lượt chọn ngẫu nhiên một trò.
- (B) Xoay theo thứ tự cố định, theo **ngày + số thứ tự lượt trong ngày**.
- (C) Xoay theo thứ tự cố định, theo **tổng số lượt ôn hồ sơ đã chơi** (một bộ đếm trong gói, đồng bộ được).
- **Đã chốt (2026-12-01):** (C). Thứ tự nhận ra: Nghe Chọn → Ghép Đôi → Hứng Sao → Lật Thẻ Nhớ; nhớ lại: Mưa Chữ → Viết Lại Từ. Trò của
  phần = `danh_sách[tổng_số_lượt mod độ dài]`. Phần 1 và phần 2 lấy từ hai nhóm khác nhau nên không trùng trong một lượt. Trò
  không chơi được với thẻ của lượt (vd. Ghép Đôi cần ≥ 2 thẻ) thì lấy trò kế tiếp.
- Lý do: hai lượt liền nhau luôn khác trò, kể cả qua ngày (với (B), lượt thứ 2 hôm nay và lượt đầu ngày mai có thể trùng);
  tất định nên test được; ngẫu nhiên có thể ra cùng một trò nhiều lần liền. Bộ đếm gộp bằng `max` theo máy như bộ đếm hiện có.
  Hai máy chơi offline cùng lúc có thể trùng trò một lần: chấp nhận.
- Việc liên quan: 6.

**SR-Q6. Đơn vị ôn là gì.**

- (A) Như hiện trạng của bộ đếm: mọi id trong `LevelResult` (từ, câu, chữ kana, mê cung).
- (B) Chỉ từ (`LearnItem`: từ tiếng Anh, từ tiếng Nhật kể cả từ có kanji, thuật ngữ IT).
- (C) (B) + câu (Xếp Câu) + chữ kana (Vẽ Kana).
- (D) Thêm kanji làm đơn vị riêng.
- **Đã chốt (2026-12-01):** (B) ở spec này. Câu và kana để spec sau (định dạng thẻ có trường `kind` để thêm vào không đổi phiên bản).
  Kanji chưa là đơn vị riêng cho tới khi có J3.
- Lý do: 6 trò ôn được đều nhận từ; câu chỉ có Xếp Câu, kana chỉ có Vẽ Kana, nên xoay trò (yêu cầu 2026-12-01) không làm được
  với chúng. Mê cung không phải thứ cần nhớ.
- Việc liên quan: 1, 4.

**SR-Q7. Lượt chơi nào cập nhật lịch, và cập nhật thế nào.**

- (A) Chỉ lượt ôn.
- (B) Mọi lượt (màn thật, Chơi tự do, lượt ôn), như bộ đếm hiện nay (`record.ts:69-77`).
- **Đã chốt (2026-12-01):** (B) với luật:
  - Gặp từ lần đầu ở bất kỳ lượt nào → tạo thẻ bậc 1, đến hạn ngày mai.
  - Sai ở bất kỳ lượt nào → về bậc 1, đến hạn ngày mai.
  - Đúng ngay lần đầu **khi thẻ đã đến hạn** → lên một bậc.
  - Đúng khi thẻ chưa đến hạn → không đổi lịch (chỉ đếm).
  - Đúng nhờ Đèn Pin → giữ bậc, đến hạn ngày mai.
- Lý do: kịch bản muốn hỏi lại "từ hay sai hoặc bị lỡ", ở cả màn thường; không cho lên bậc khi chưa đến hạn để chơi lại một màn
  nhiều lần không làm từ "thuộc" giả. Đèn Pin không phải sai nên không hạ bậc (không phạt nặng).
- Việc liên quan: 2, 4.

**SR-Q8. Lượt ôn có cho sao, Đèn Pin, chuỗi ngày không.**

- (A) Như hiện trạng của trận ôn: không ghi sao màn; có tính ngày học (chuỗi); có quà Đèn Pin Mầm; dùng Đèn Pin trừ kho; bảng
  kết quả vẫn hiện sao của lượt.
- (B) (A) + thưởng riêng khi ôn hết thẻ đến hạn trong ngày (vd. +1 Đèn Pin).
- **Đã chốt (2026-12-01):** (A), thêm một lời khen của Tomo khi hết thẻ đến hạn trong ngày (không thêm vật phẩm).
- Lý do: tặng Đèn Pin làm lệch kho đã chốt (khởi đầu 3, quảng cáo +3, Mầm +1/ngày); chuỗi đã tính sẵn.
- Việc liên quan: 8.

**SR-Q9. Nhóm Mầm có ôn không.**

- (A) Như hiện trạng: có, trận ôn 5 từ (Mưa Chữ, 1 hạt mưa, bàn phím ảo).
- (B) Không có lịch ôn cho Mầm.
- **Đã chốt (2026-12-01):** (A) có lịch ôn, nhưng mỗi lượt 1 phần, chỉ nhóm nhận ra (SR-Q4), trần ngày 10 thẻ (SR-Q3).
- Lý do: trẻ nhỏ quên nhanh nên càng cần nhắc; trò nhận ra không cần gõ. Đã có trận ôn Mầm từ MVP, bỏ đi là lùi.
- Việc liên quan: 5, 6.

**SR-Q10. Quảng cáo ở lượt ôn.**

- (A) Như hiện trạng: mỗi bảng kết quả tính là một màn cho quảng cáo toàn màn hình của Cây (`ResultPanel.vue:17-18`).
  Lượt 2 phần sẽ thành 2 lần đếm.
- (B) Cả lượt ôn tính **một** màn: chỉ bảng kết quả cuối lượt gọi `onResultShown`; bảng giữa hai phần không hiện quảng cáo.
- (C) Lượt ôn không bao giờ có quảng cáo.
- **Đã chốt (2026-12-01):** (B).
- Lý do: giữ đúng nhịp "tối đa 1 lần mỗi 3 màn" (Q-12) theo nghĩa bé cảm nhận; giữa hai phần là đang chơi, theo kịch bản 10.5
  không được có quảng cáo.
- Việc liên quan: 10.

**SR-Q11. Hiển thị lịch ôn cho phụ huynh.**

- (A) Như hiện trạng: không có gì cho tới spec Góc phụ huynh.
- (B) Spec này làm hàm thuần `srsSummary` (số từ đang học, đã thuộc, đến hạn hôm nay, từ hay sai nhất) cho Góc phụ huynh dùng
  sau; chưa làm màn.
- (C) Thêm ngay một mục nhỏ trong Cài đặt, sau cổng phụ huynh.
- **Đã chốt (2026-12-01):** (B).
- Lý do: Góc phụ huynh là spec riêng (kịch bản 9: "từ đã thuộc, chỗ con hay sai"); làm sẵn số liệu thì spec đó chỉ vẽ.
- Việc liên quan: 11.

**SR-Q12. Từ đã gặp trước khi có lịch ôn** (dữ liệu CC-16 từ MVP).

- (A) Bỏ qua lịch sử: thẻ tạo khi gặp lại từ đó.
- (B) Tạo thẻ cho mọi từ đã gặp, đến hạn hôm nay.
- (C) Tạo thẻ theo bộ đếm: từ có `wrong > 0` → bậc 1, đến hạn hôm nay; từ chưa sai → bậc 2 (3 ngày), đến hạn `lastDay + 3`
  (đã quá thì hôm nay).
- **Đã chốt (2026-12-01):** (C), làm một lần trong bước nâng phiên bản gói; trần ngày (SR-Q3) chặn việc dồn thẻ.
- Lý do: CC-16 ghi bộ đếm chính để dùng ở đây; từ hay sai được ôn trước.
- Việc liên quan: 1.

**SR-Q13. Nhắc ôn và vai của Bóng Quên.**

- (A) Như hiện trạng: không nhắc ngoài app; Tomo nói trong app.
- (B) Thêm thông báo đẩy khi có thẻ đến hạn (plugin mới, cần quyền).
- (C) Bóng Quên làm người nhắc ôn ngay ở spec này (kịch bản `:51`).
- **Đã chốt (2026-12-01):** (A). Trang chủ hiện số thẻ đến hạn trên thẻ nhiệm vụ; Tomo đọc. Bóng Quên chờ màn trùm và hình (Q-6).
- Lý do: thông báo đẩy cho trẻ cần thêm thư viện, xin quyền, và chính sách Families của Google Play; kịch bản cho Bóng Quên làm
  người nhắc **sau** khi thắng màn trùm, mà màn trùm chưa có.
- Việc liên quan: 9, 12.

### Điểm chốt 2026-12-02 (khi hiện thực, design §10)

Chủ sản phẩm đồng ý cả 6 điểm theo đề xuất, ngày 2026-12-02:

1. **Xoay trò** chỉ trong các trò chơi được với số thẻ hiện có (`danh_sách_chơi_được[số_lượt mod độ_dài]`), để hai lượt liền
   nhau luôn khác trò (Yêu cầu 3.2). Design §10.1.
2. **Trần ngày** đếm số từ thực sự hiện ra ở phần 1 (Ghép Đôi, Lật Thẻ Nhớ chỉ lấy một số cặp: thẻ chưa hiện vẫn đến hạn).
   Design §10.4.
3. **Task ôn của nhiệm vụ** dùng đúng các thẻ cố định của task, không tính trần ngày, để task luôn làm được. Design §10.5.
4. **Dừng sau phần 1** vẫn tính là đã ôn (task ôn xong), nhưng lượt đó không tính là một màn cho quảng cáo. Design §10.2.
5. **Thẻ nâng từ gói bản 1** đến hạn `lastDay + 1` (đã sai) / `lastDay + 3` (chưa sai): đúng ý SR-Q12, cách tính tất định (không
   dùng giờ hiện tại) để mọi máy và máy chủ nâng ra cùng một gói. Design §10.11.
6. **Máy chủ kiểm kích thước số thẻ** (`srs`) của gói nhận về khi làm phần máy chủ của việc 15 (`mvp-accounts`).

## Chờ chốt

Không còn câu nào.

## Thuật ngữ

- **Mục học**: một `LearnItem` (theo SR-Q6). Mã `itemId`.
- **Thẻ ôn**: trạng thái lịch của một mục học trong một hồ sơ: bậc, ngày đến hạn, số lần quên.
- **Bậc**: vị trí trên thang khoảng ngày (theo SR-Q1: 1, 3, 7, 14, 30 ngày).
- **Đến hạn**: ngày đến hạn ≤ hôm nay (khoá ngày CC-15). **Quá hạn**: đến hạn trước hôm nay.
- **Lượt ôn**: một lần bé bấm ôn; gồm 1–2 **phần**, mỗi phần là một trò (SR-Q4).
- **Trần ngày**: số thẻ tối đa được ôn trong một ngày (SR-Q3).
- **Xoay vòng trò**: quy tắc chọn trò cho từng phần sao cho không lặp (SR-Q5).

## Yêu cầu

### Yêu cầu 1 — Lịch ôn của từng mục học

**User story:** Là người học, tôi muốn từ hay quên được hỏi lại đúng lúc sắp quên, để nhớ lâu mà không phải tự lên lịch.

1. Mỗi hồ sơ có một thẻ ôn cho mỗi mục học đã gặp (đơn vị theo SR-Q6).
2. Khoảng ngày theo SR-Q1; luật tính là hàm thuần nhận `today`, không gọi `Date.now()`.
3. Thẻ chỉ có trạng thái nhỏ (bậc, ngày đến hạn, số lần quên, dấu sửa); không lưu chuỗi lịch sử dài.
4. Đổi nhóm tuổi không đổi lịch (giống mvp-progress CC-12).
5. Mục học bị xoá khỏi nội dung: thẻ giữ nguyên trong gói (không mất khi đồng bộ), nhưng không được chọn để ôn.

### Yêu cầu 2 — Ghi kết quả vào lịch

1. Mọi lượt ghi qua `recordLevel` cập nhật thẻ theo SR-Q7, trong cùng lần ghi với bộ đếm hiện có (một lần lưu, Yêu cầu 5.3 của
   mvp-progress).
2. Bộ đếm `ItemCounter` hiện có vẫn giữ và vẫn tăng như cũ.
3. Một mục xuất hiện nhiều lần trong một lượt chỉ cập nhật thẻ một lần, theo kết quả cuối của lượt (sai bất kỳ lần nào = sai).

### Yêu cầu 3 — Lượt ôn nhiều trò, xoay vòng

**User story:** Là người học, tôi muốn mỗi lần ôn chơi trò khác, để ôn không chán (yêu cầu chủ sản phẩm 2026-12-01).

1. Bé bấm ôn: lấy thẻ đến hạn của một đảo theo SR-Q3; lượt có số phần và trò theo SR-Q4.
2. Trò của mỗi phần chọn theo SR-Q5. Hai phần trong một lượt không cùng trò. Hai lượt liền nhau trên một máy (kể cả qua ngày)
   không bắt đầu bằng cùng trò khi nhóm trò có từ 2 trò chơi được trở lên.
3. Trò không chơi được với thẻ của lượt (thiếu số thẻ tối thiểu, hoặc không hợp đảo theo `gameAllowed`) thì bị bỏ qua, lấy trò kế
   tiếp.
4. Giữa hai phần: bảng kết quả phần 1 có nút "Tiếp: <tên trò phần 2>" (cơ chế `nextStep`); bé có thể dừng sau phần 1, kết quả
   phần 1 đã ghi.
5. Cấu hình độ khó của trò lấy theo nhóm tuổi như khi chơi màn (`ageConfig.ts`).

### Yêu cầu 4 — Chỗ vào ôn

1. Task ôn của Nhiệm vụ hôm nay dùng thẻ đến hạn thay cho "từ sai nhiều" (vẫn một task, hình dạng CC-13). Không có thẻ đến hạn
   thì giữ cách chọn hiện nay (`reviewItems`) để nhiệm vụ luôn có 4 việc. Task xong khi xong phần 1 của một lượt ôn trong ngày
   (theo SR-Q2, SR-Q4).
2. Tên task ôn không ghi cứng "Mưa Chữ" nữa: hiện trò của phần 1 và số thẻ (vd. "Ôn tập · Nghe Chọn · 8 từ").
3. Theo SR-Q2: bản đồ mỗi đảo có nút "Ôn" kèm số thẻ đến hạn của đảo; 0 thẻ thì nút khoá, chạm thì Tomo nói "Hôm nay
   chưa có từ cần ôn ở đảo này".
4. Hết trần ngày (SR-Q3): nút ôn báo đã đủ, Tomo đọc lời khen.

### Yêu cầu 5 — Phần thưởng, chuỗi, Đèn Pin

1. Theo SR-Q8: lượt ôn không ghi sao màn; mỗi phần xong là một ngày học (chuỗi); quà Đèn Pin của Mầm như mọi lượt.
2. Đèn Pin dùng được ở mọi phần, trừ kho như mọi trò; dùng thì thẻ được làm đúng nhờ Đèn Pin xử lý theo SR-Q7.
3. Hết thẻ đến hạn trong ngày: Tomo khen một lần mỗi ngày mỗi hồ sơ.

### Yêu cầu 6 — Dữ liệu, phiên bản, đồng bộ

**User story:** Là phụ huynh đã đăng nhập, tôi muốn lịch ôn của con trên hai máy là một.

1. Thẻ ôn nằm trong gói tiến độ (đơn vị đồng bộ). Gói lên `schema: 2`; `migrateProgress` đọc gói 1 và 2, gói 1 được nâng theo
   SR-Q12.
2. `mergeProgress` gộp thẻ ôn giao hoán, kết hợp, chạy lại không đổi (test bảng như mvp-progress §5.2).
3. Máy cũ (chỉ hiểu `schema: 1`) nhận gói 2 thì như hiện trạng: `'newer'`, không ghi đè, báo "Cập nhật game để đồng bộ"
   (mvp-progress Yêu cầu 9.5).
4. Gói không thêm dữ liệu cá nhân: chỉ mã mục học, số, ngày, `deviceId` ngẫu nhiên.
5. Kích thước: thẻ ôn của 2.000 từ vẫn dưới trần 512 KB mỗi gói đề xuất cho `mvp-accounts` (design §3).

### Yêu cầu 7 — Không cần mạng

1. Tính thẻ đến hạn, chọn trò, chơi, ghi lịch đều chạy khi mất mạng.
2. Không có lời gọi mạng mới. Không có loại file mới cần precache.

### Yêu cầu 8 — Nghe và song ngữ

1. Mọi câu mới của Tomo (mời ôn, số thẻ, đổi phần, hết thẻ, hết trần ngày, nút ôn khoá) nằm trong `phrases.ts`; số đọc ghép từ
   câu có sẵn (`numberSegments`).
2. Mầm: đọc tên nút ôn và lời mời trước khi mở trò (như `readLabel` của mvp-progress).
3. Chữ giao diện tiếng Việt, câu ngắn; từ ngoại ngữ có `lang`.

### Yêu cầu 9 — Giờ chơi và quảng cáo

1. Lượt ôn tính giờ chơi như mọi trò (CC-18); Mầm hết giờ thì nút ôn cũng qua cổng phụ huynh (CC-27).
2. Không có quảng cáo khi đang chơi bất kỳ phần nào (kịch bản 10.5); bảng kết quả giữa hai phần không hiện quảng cáo.
3. Lượt ôn đếm cho quảng cáo toàn màn hình theo SR-Q10.

### Yêu cầu 10 — Số liệu cho phụ huynh (SR-Q11)

1. Hàm thuần `srsSummary(doc, today)`: số thẻ đang học, đã thuộc (bậc cuối), đến hạn hôm nay, quá hạn, và tối đa 10 từ hay sai
   nhất (theo số lần quên rồi tỉ lệ sai).
2. Không gửi ra mạng; không có màn hình ở spec này (SR-Q11).

### Yêu cầu phi chức năng

1. Luật (lịch, chọn thẻ, xoay trò, gộp, nâng phiên bản, số liệu) là hàm TS thuần ở `packages/content/src/progress/`, có unit
   test; file bị đổi đạt 100% dòng (`pnpm coverage:changed`).
2. E2E Playwright khổ máy tính + điện thoại: ôn từ nhiệm vụ, ôn từ bản đồ, hai phần khác trò, thẻ đến hạn theo đồng hồ giả, chơi
   khi mất mạng.
3. Không thêm thư viện (SR-Q1).
4. Không đổi luật của các trò; chỉ truyền `level` chứa thẻ ôn như trận ôn hiện nay.
