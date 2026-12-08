# Kế hoạch MVP (trước 01/01/2027)

Thiết kế gốc: [DESIGN.md](./DESIGN.md) (bối cảnh & phương pháp từ project instructions).

## Kiến trúc

Một Vercel project, một repo:

```
Telegram ──webhook──► /eve/v1/telegram ─┐
Claude (MCP) ───────► /mcp ─────────────┼─► eve agent (agent/) ──► src/lib (Drizzle) ──► Neon Postgres
eve schedules (cron) ───────────────────┘                     └──► Vercel Blob (ảnh, private)
Next.js (app/) — web xem lịch/mục tiêu (tháng 1–2)
```

- **eve** (`agent/`): instructions, tools, channels (Telegram, MCP, HTTP), schedules. Next.js host agent qua `withEve` trong `next.config.ts`.
- **Một bộ tool dùng chung**: bot Telegram dùng chúng trong hội thoại; MCP channel publish chính các tool đó (`tools: true`) cho Claude gọi trực tiếp, không qua model thứ hai.
- **Điểm tuần không lưu**: `src/scoring/score.ts` tính từ `check_ins` + `exemptions` mỗi lần cần. Đổi luật giữa năm chỉ cần sửa `src/scoring/rules.ts`.
- **Tiền thật**: chỉ `fund_ledger` lưu khoản đã chuyển vào quỹ (sau họp tuần, lệnh `/chuyenquy`, có nút xác nhận).

## Tool

| Tool | Dùng ở | Việc |
|---|---|---|
| `get_plan` | MCP, Telegram | Mục tiêu năm/quý + lịch + mốc dự án |
| `get_progress` | MCP, Telegram | Điểm tuần tính từ check-in |
| `upsert_goal` | MCP | Tạo/sửa mục tiêu (tự chọn / được tặng / chung) |
| `set_schedule` | MCP, Telegram | Đặt lịch lặp lại (thứ, giờ, nơi) |
| `get_fund` | MCP, Telegram | Số dư quỹ, lịch sử, wishlist |
| `list_people` | MCP | id hai người |
| `record_check_in` | Telegram | Ghi check-in sau khi xác nhận bằng nút, lưu ảnh vào Blob |
| `use_exemption` | Telegram | Thẻ miễn tháng |
| `record_fund_transfer` | Telegram | Ghi đã chuyển tiền tuần vào quỹ |

## Luồng Telegram

- Group gồm 2 vợ chồng + bot. Bot đọc mọi tin của 2 người (chỉ 2 user id trong `TELEGRAM_ALLOWED_USER_IDS`, chỉ group `TELEGRAM_GROUP_CHAT_ID`), im lặng (`no_reply`) với chuyện trò.
- Check-in: gửi ảnh (tùy chọn) + caption → Claude đoán mục tiêu → nút xác nhận (mục tiêu + mức) → ghi, trả lời "3/4 tuần này".
- Nhắc trước giờ hẹn (cron 15'), nhắc tối 20:30 một lần nếu chưa check-in, tổng kết Chủ nhật 19:00. Ba việc này gửi thẳng Bot API, không tốn lượt model.

## Luật điểm đã cài (xem test `src/scoring/score.test.ts`)

- Tuần = thứ Hai–Chủ nhật theo `APP_TIMEZONE`.
- Thói quen: đủ `minPerWeek` check-in → 1 điểm; đủ `targetPerWeek` check-in mức "mục tiêu" → 2 điểm.
- +2 đồng đội khi mỗi người đều đạt tối thiểu mọi thói quen (tuần dùng thẻ miễn tính là không thất bại).
- +5 mỗi khi chuỗi tuần đạt chạm bội số của 4; tuần thẻ miễn không cắt chuỗi.
- Mục tiêu được tặng: người đồng hành được cộng thêm số điểm tương ứng vào hũ.
- ≥ 3 tuần trống liên tiếp → tuần sau là "tuần khởi động lại", tối thiểu = ½ (làm tròn lên).
- Quy đổi: `REWARD_MONTHLY_BUDGET_EUR / REWARD_POINTS_FOR_FULL_BUDGET` (mặc định 100€ / 48 điểm), mỗi tháng không vượt ngân sách. Tuần thuộc tháng của ngày Chủ nhật.
- Dự án: chưa tính điểm (theo dõi qua mốc tháng). Cần chốt nếu muốn có điểm.

## MCP auth (endpoint công khai)

Hiện tại: bearer token dài ngẫu nhiên (`MCP_ACCESS_TOKEN`, so sánh constant-time). Dùng được với Claude Code / Claude Desktop (cấu hình header), **không** dùng được với custom connector trên claude.ai (cần OAuth).

Đề xuất bước tiếp: **Better Auth** chạy ngay trong Next.js + Neon, bật plugin OAuth 2.1 Provider (có Dynamic Client Registration mà Claude cần). Cùng hệ đăng nhập này bảo vệ web (ảnh riêng tư). eve verify token bằng `oauthResource()` + `verifyOidc()`/introspection, và chỉ chấp nhận 2 tài khoản của hai vợ chồng. Không phụ thuộc dịch vụ trả phí; phương án thay thế là Clerk/WorkOS (có DCR, ít code hơn nhưng thêm một nhà cung cấp).

## Cài đặt

1. Vercel: tạo project từ repo, thêm Neon (Marketplace) và Blob store (private). Bật AI Gateway cho team.
2. `cp .env.example .env.local`, điền biến; `npm run db:migrate`.
3. `PERSON_1="Tên:tg_id" PERSON_2="Tên:tg_id" npm run db:seed`.
4. BotFather: `/newbot`, tắt privacy mode (`/setprivacy` → Disable) để bot đọc tin trong group; thêm bot vào group; lấy chat id.
5. Deploy, rồi `APP_URL=https://<domain> npm run telegram:webhook` (hoặc dùng `eve add channel/telegram` với Vercel Connect).
6. Claude Code: `claude mcp add --transport http chill-plan https://<domain>/mcp --header "Authorization: Bearer $MCP_ACCESS_TOKEN"`.

## Việc tiếp theo

1. Buổi lập kế hoạch năm trong Claude qua MCP (nhập mục tiêu + lịch).
2. OAuth cho MCP + đăng nhập web (Better Auth).
3. Tháng 1–2: web lịch tuần + mục tiêu (Next.js, đọc `src/lib/plan.ts`).
4. Sau đó: quỹ thưởng/wishlist trên web, trang kỷ niệm ảnh, báo cáo quý.
