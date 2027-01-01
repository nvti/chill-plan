# Kế hoạch MVP (trước 01/01/2027)

Thiết kế gốc: [DESIGN.md](./DESIGN.md) (bối cảnh & phương pháp từ project instructions).

## Kiến trúc

Một Vercel project, một repo:

```
Telegram ──webhook──► /eve/v1/telegram ─┐
eve schedules (cron) ───────────────────┴─► eve agent (agent/) ──► src/lib (Drizzle) ──► Neon Postgres
Claude (lập kế hoạch) ──► pnpm plan … (scripts/plan.ts) ──► src/lib ──┘   Vercel Blob (ảnh, private)
Next.js (app/) — web xem lịch/mục tiêu (tháng 1–2)
```

- **Model**: Claude Sonnet 5 gọi thẳng Anthropic API qua AI SDK (`anthropic("claude-sonnet-5")` từ `eve/models/anthropic`, đọc `ANTHROPIC_API_KEY`), không qua Vercel AI Gateway.
- **eve** (`agent/`): instructions, tools, channels (Telegram, HTTP), schedules. Next.js host agent qua `withEve` trong `next.config.ts`.
- **Không có MCP server**: buổi lập kế hoạch năm/quý, Claude truy cập thẳng DB bằng CLI `scripts/plan.ts` (xem CLAUDE.md). CLI và bot dùng chung `src/lib/plan.ts` nên cùng một bộ kiểm tra hợp lệ.
- **Điểm tuần không lưu**: `src/scoring/score.ts` tính từ `check_ins` + `exemptions` mỗi lần cần. Đổi luật giữa năm chỉ cần sửa `src/scoring/rules.ts`.
- **Tiền thật**: chỉ `fund_ledger` lưu khoản đã chuyển vào quỹ (sau họp tuần, lệnh `/chuyenquy`, có nút xác nhận).

## Tool của bot Telegram

| Tool | Việc |
|---|---|
| `get_plan` | Mục tiêu năm/quý + lịch + mốc dự án (để đoán mục tiêu từ caption) |
| `record_check_in` | Ghi check-in sau khi xác nhận bằng nút, lưu ảnh vào Blob |
| `get_progress` | Điểm tuần tính từ check-in |
| `get_fund` | Số dư quỹ, lịch sử, wishlist |
| `set_schedule` | Đổi lịch nhỏ trong tuần |
| `plan_date` | Thêm/bỏ một ngày cụ thể vào lịch (workshop, sự kiện, dọn nhà) |
| `use_exemption` | Thẻ miễn tháng |
| `record_fund_transfer` | Ghi đã chuyển tiền tuần vào quỹ (có nút xác nhận) |
| `get_prep_notes`, `save_prep_note` | Chuẩn bị buổi lập kế hoạch năm, chỉ trong chat riêng, chỉ ghi chú của chính người nhắn |
| `ask_question`, `no_reply` | Nút bấm xác nhận; im lặng khi là chuyện trò |

## CLI cho Claude (`pnpm plan help`)

`people`, `person:add`, `person:link`, `person:nickname`, `plan`, `goal:upsert`, `schedule:set`, `milestone:upsert`, `progress`, `checkins`, `checkin:add`, `checkin:delete`, `exemption`, `fund`, `fund:unlock`, `fund:spend`, `wish:upsert`, `prep`, `prep:set`, `prep:notes`. Mọi lệnh in JSON.

## Luồng Telegram

- Group gồm 2 vợ chồng + bot. Bot đọc mọi tin của 2 người (chỉ 2 user id trong `TELEGRAM_ALLOWED_USER_IDS`, chỉ group `TELEGRAM_GROUP_CHAT_ID`), im lặng (`no_reply`) với chuyện trò.
- Check-in: gửi ảnh (tùy chọn) + caption → Claude đoán mục tiêu → nút xác nhận (mục tiêu + mức) → ghi, trả lời "3/4 tuần này".
- Nhắc trước giờ hẹn (cron 15'), nhắc tối 22:30 một lần nếu chưa check-in, tổng kết Chủ nhật 21:00. Đô Đô tự viết từng tin (một lượt model trong chat đó, xem `agent/lib/proactive.ts`): lịch chỉ đưa dữ kiện, Đô Đô viết lời mới mỗi lần, giữ đúng số liệu. Nếu không khởi động được lượt model thì gửi câu mẫu cố định thay thế.
- Tuần thứ 3 của tháng (thứ Hai rơi vào ngày 15–21, 19:00): kiểm tra việc theo tháng; việc nào chưa làm đủ và cũng chưa có ngày trong lịch thì nhắc trong group, đủ rồi thì im lặng (`agent/schedules/monthly-check.ts`).

## Chuẩn bị buổi lập kế hoạch năm (chat riêng)

- Trước buổi họp (mặc định tối 24/12/2026 cho năm 2027, đổi bằng `pnpm plan prep:set`), mỗi người trò chuyện riêng với Đô Đô qua link `t.me/<bot>?start=chuanbi`.
- Skill `agent/skills/planning-prep` dẫn dắt từng câu một như một người tư vấn: nhìn lại năm qua → năng lượng & thời gian → 2 mục tiêu riêng → 1 mục tiêu tặng người kia (bí mật) → ý tưởng 2 mục tiêu chung → phần thưởng & wishlist.
- Ghi chú lưu trong bảng `prep_notes` (mỗi người × năm × chủ đề). Trên Telegram mỗi người chỉ thấy ghi chú của mình; tại buổi họp Claude đọc tất cả bằng `pnpm plan prep:notes`.
- Schedule `planning-prep` (mỗi giờ, chỉ hành động vào giờ cố định): thông báo vào group một lần; tối 19:00 các ngày còn 12/9/6/3/1 ngày, Đô Đô nhắn riêng người còn dở và chưa trò chuyện trong 20 giờ qua (một lượt model, tiếp đúng chỗ đang dở); 20:00 khi còn 7 và 2 ngày, báo tiến độ vào group (chỉ số phần, không nội dung); 17:00 ngày họp gửi chương trình buổi tối.
- Bot chỉ nhắn riêng được cho người đã mở chat với bot.
- **Chế độ thử** (đã tắt, bot chạy đầy đủ cho cả hai; bật lại bằng cách đặt `TELEGRAM_TRIAL_USER_ID` thành id Telegram của một người). Khi bật, bot chỉ nghe người này trong chat riêng, chỉ trò chuyện chuẩn bị kế hoạch, không gửi gì vào group (kể cả nhắc lịch, tổng kết; thông báo chuẩn bị chờ đến khi hết thử). Nếu muốn xóa ghi chú chuẩn bị đã lưu lúc thử: `pnpm plan prep:clear <personId>`.
- Mọi tin theo lịch (nhắc lịch, nhắc tối, tổng kết tuần, chuẩn bị) do Đô Đô tự viết mỗi lần và gọi theo `people.nickname` ("Bố", "Mẹ"; đặt bằng `pnpm plan person:nickname`).

## Luật điểm đã cài (xem test `src/scoring/score.test.ts`)

- Tuần = thứ Hai–Chủ nhật theo múi giờ của nhà. Múi giờ là một setting trong bảng `settings` (key `time_zone`), đổi được lúc chạy: nhắn Đô Đô ("đổi múi giờ sang Việt Nam", tool `set_timezone`) hoặc `pnpm plan timezone:set Asia/Ho_Chi_Minh`. Chưa đặt thì dùng `APP_TIMEZONE`, rồi `Europe/Berlin`. Các lịch chạy theo UTC (mỗi 15 phút hoặc mỗi giờ) và tự tính giờ địa phương, nên nhắc 22:30, tổng kết 21h Chủ nhật và giờ các buổi tập luôn theo múi giờ đang đặt.
- Thói quen: đủ `minPerWeek` check-in → 1 điểm; đủ `targetPerWeek` check-in mức "mục tiêu" → 2 điểm.
- Việc theo tháng (`targetPerMonth`, vd workshop 1 lần/tháng): mỗi lần làm = 4 điểm, tối đa đủ số lần của tháng dương lịch. Điểm tính vào tuần đã làm. Không có mức tối thiểu, không tính chuỗi, không ảnh hưởng điểm đồng đội.
- +2 đồng đội khi mỗi người đều đạt tối thiểu mọi thói quen (tuần dùng thẻ miễn tính là không thất bại).
- +5 mỗi khi chuỗi tuần đạt chạm bội số của 4; tuần thẻ miễn không cắt chuỗi.
- Mục tiêu được tặng: người đồng hành được cộng thêm số điểm tương ứng vào hũ.
- ≥ 3 tuần trống liên tiếp → tuần sau là "tuần khởi động lại", tối thiểu = ½ (làm tròn lên).
- Quy đổi: tỷ lệ cố định 1 điểm = 1,50€, không giới hạn theo tháng, lưu trong bảng `settings`; xem bằng `pnpm plan fund:rules`, đổi bằng `pnpm plan fund:rules:set '{"eurPerPoint":1.5,"monthlyBudgetEur":150}'`. Khi kế hoạch thay đổi, `pnpm plan fund:suggest` (và trang Quỹ) gợi ý tỷ lệ để làm hết kế hoạch trong tháng 4 tuần thì được khoảng 150€ (`monthlyBudgetEur`, chỉ dùng để gợi ý); hệ thống không bao giờ tự đổi, hai vợ chồng quyết định. Tuần thuộc tháng của ngày Chủ nhật.
- Dự án: chưa tính điểm (theo dõi qua mốc tháng). Cần chốt nếu muốn có điểm.

## Cài đặt

1. Vercel: tạo project từ repo, thêm Neon (Marketplace) và Blob store (private). Đặt `ANTHROPIC_API_KEY` trong Environment Variables (model gọi thẳng Anthropic, không qua AI Gateway).
2. `cp .env.example .env`, điền biến (script đọc `.env` qua `dotenv/config`); `pnpm db:migrate`.
3. `PERSON_1="Tên:tg_id" PERSON_2="Tên:tg_id" pnpm db:seed`.
4. BotFather: `/newbot`, tắt privacy mode (`/setprivacy` → Disable) để bot đọc tin trong group; thêm bot vào group; lấy chat id.
5. Deploy, rồi `APP_URL=https://<domain> pnpm telegram:webhook` (hoặc dùng `eve add channel/telegram` với Vercel Connect).
6. Lập kế hoạch: mở repo trong Claude Code với `DATABASE_URL` trong `.env`, Claude dùng `pnpm plan …`.

## Việc tiếp theo

1. Buổi lập kế hoạch năm với Claude tối 24/12: đọc `pnpm plan prep:notes`, nhập mục tiêu + lịch bằng CLI.
2. Đăng nhập web (ảnh riêng tư), trước khi làm trang web.
3. Tháng 1–2: web lịch tuần + mục tiêu (Next.js, đọc `src/lib/plan.ts`).
4. Sau đó: quỹ thưởng/wishlist trên web, trang kỷ niệm ảnh, báo cáo quý.
