# chill-plan — Bối cảnh & quyết định thiết kế

Tài liệu bàn giao từ cuộc trò chuyện trên Claude chat (07–08/12/2026).

## Mục đích

Hệ thống giúp hai vợ chồng lập kế hoạch năm 2027, giám sát và thúc đẩy nhau thực hiện, có phần thưởng lành mạnh theo tuần/tháng.

Vấn đề gốc: kế hoạch chung chung dễ bỏ giữa chừng (ví dụ: chạy bộ 5 lần/tuần, duy trì được 5 tháng rồi bỏ hẳn — không có cơ chế quay lại).

## Phương pháp (đã thống nhất)

### Cơ cấu mục tiêu
Mỗi người:
- 2 mục tiêu tự chọn
- 1 mục tiêu do đối phương "tặng" — người tặng là **người đồng hành** (hỗ trợ, nhắc nhở)
- Chung: 1–2 mục tiêu cho cả hai
- Tổng mỗi người phải theo: 4–5 mục tiêu

Luật cho mục tiêu được tặng:
- Là món quà ("điều mong người kia được hưởng"), không phải sửa lỗi
- Người nhận được tự đặt mức Tối thiểu / Mục tiêu
- Tránh chủ đề nhạy cảm (ngoại hình, cân nặng, gia đình hai bên) trừ khi người đó tự muốn
- Khi tự chọn xong mới tặng, để tránh trùng

### Hai loại mục tiêu
- **Thói quen** (lặp lại): có mức Tối thiểu + Mục tiêu, lịch cố định, tính điểm hằng tuần
- **Dự án** (có điểm kết thúc): chia bước theo tháng, 1–2 dự án/quý

### Hai mức cho mỗi thói quen
- Tối thiểu: đủ thấp để tuần tệ nhất vẫn làm được (vd: chạy 2 lần/tuần × 20')
- Mục tiêu: mức lý tưởng (vd: chạy 4 lần/tuần)
- Ghi rõ khi nào, ở đâu (vd: "T3, T5 6h30 + CN 8h")

### Độ chi tiết theo tầng
| Tầng | Chi tiết |
|---|---|
| Năm | Hướng, 1 câu/mục tiêu |
| Quý | Kết quả đo được; chỉ chi tiết quý hiện tại |
| Tuần | Hành động + tần suất + giờ |
| Ngày | Không lập riêng, theo lịch tuần |

### Luật quay lại
- Không bỏ 2 lần liên tiếp
- Mỗi người 1 thẻ miễn/tháng (ốm, công tác): tuần dùng thẻ không bị tính thất bại
- Gián đoạn > 2 tuần → "tuần khởi động lại" chỉ cần ½ mức tối thiểu, rồi tăng dần

### Nhịp review
- Họp tuần ~20' tối Chủ nhật: tô kết quả, vướng gì, lịch tuần sau, chuyển tiền vào quỹ
- Review tháng: chỉnh độ khó
- Review quý: lập chi tiết quý tiếp theo

## Hũ điểm chung & quỹ thưởng

- Hợp tác, không thi đua: điểm của cả hai đổ chung một hũ
- Mỗi thói quen/tuần: đạt Tối thiểu = 1 điểm, đạt Mục tiêu = 2 điểm
- +2 điểm "đồng đội" khi tuần đó cả hai đạt hết mức tối thiểu
- +5 điểm khi chuỗi 4 tuần liên tiếp đạt
- Mục tiêu được tặng đạt → cả người làm và người đồng hành đều được điểm
- Không trừ điểm

Quy đổi tiền:
- Ngân sách thưởng đặt trước, vd 100€/tháng (con số còn chờ chốt)
- Tỷ lệ ví dụ: tối đa ~48 điểm/tháng → 1 điểm ≈ 2€
- Điểm "mở khóa" tiền; tiền không mở khóa quay về tiết kiệm chung
- Chuyển tiền thật vào ngăn tiết kiệm "Quỹ thưởng" sau họp tuần
- Điểm/tiền cộng dồn, không hết hạn
- Dùng cho phần thưởng chung: đi ăn nhà hàng, đồ trang trí nhà, đi chơi
- Danh sách mong muốn (wishlist) có giá + số điểm cần; cả hai đồng ý mới chi

Phần thưởng theo cấp (gợi ý): tuần (chọn phim, massage, miễn 1 việc nhà) · tháng (nhà hàng, đi chơi 1 ngày) · quý/năm (du lịch).

## Kiến trúc hệ thống

Ba giao diện, một nguồn dữ liệu:

```
Claude (chat) ──MCP──┐
Web (calendar) ──API─┼──► Backend + DB ◄── Scheduler (nhắc lịch, tổng kết tuần)
Telegram bot ───API──┘                 └── Storage (ảnh check-in)
```

### 1. Chat với Claude — lập kế hoạch năm/quý, điều chỉnh lớn
~~MCP server~~ → thay bằng CLI `pnpm plan` (Claude truy cập thẳng DB). Các thao tác tối thiểu:
`get_plan`, `get_progress`, `upsert_goal`, `set_schedule`, `get_fund`

### 2. Web — xem tổng thể
- Lịch tuần (trạng thái từng ô, bấm xem ảnh)
- Mục tiêu năm → quý → tiến độ (theo người / được tặng / chung)
- Quỹ thưởng: số dư, lịch sử, wishlist + thanh tiến độ
- Kỷ niệm: timeline ảnh check-in, lọc theo mục tiêu/tháng
- Có đăng nhập (ảnh riêng tư)

### 3. Telegram — nhắc lịch & check-in
- Group chat: 2 vợ chồng + bot; check-in của người này hiện cho người kia
- Check-in < 10 giây: ảnh tùy chọn, caption tự do
- Claude API đoán mục tiêu từ caption → bot xác nhận bằng inline buttons (mục tiêu + mức đạt)
- Nhắc trước giờ hẹn; tối chưa check-in → nhắc 1 lần, không spam
- Tối Chủ nhật: tổng kết tuần, điểm, tiền mở khóa → mở đầu họp tuần
- Ảnh tải về lưu ở storage tự kiểm soát (VPS/bucket riêng), không chỉ giữ file_id Telegram

### Mô hình dữ liệu cốt lõi
- `Person`
- `Goal` — type (habit/project), owner, sponsor (người đồng hành), shared?, min, target, quarter, year
- `Schedule` — goal, ngày/giờ lặp lại
- `CheckIn` — goal, person, timestamp, level (min/target), photo, note
- `WeekScore` — **tính ra từ CheckIn**, không lưu cứng (để đổi luật điểm giữa năm)
- `FundLedger` — các khoản mở khóa/chi
- `Wish` — tên, giá, trạng thái

### Lộ trình
- **Trước 01/01/2027 (MVP):** DB + Telegram bot (nhắc lịch, check-in có ảnh, tổng kết tuần) + MCP server cho buổi lập kế hoạch
- **Tháng 1–2:** web xem lịch + mục tiêu
- **Sau đó:** quỹ thưởng trên web, trang kỷ niệm, báo cáo quý

Nguyên tắc: không để việc xây hệ thống chặn việc bắt đầu thực hiện mục tiêu — kế hoạch năm mới vẫn chạy kể cả khi web chưa xong.

## Đã chốt
- Stack: Vercel eve (agent), Next.js, Neon Postgres + Drizzle, deploy trên Vercel.
- Không làm MCP server: khi lập kế hoạch, Claude truy cập thẳng DB qua script (`pnpm plan`). (08/12/2026)
- Quỹ thưởng: cố định 1 điểm = 1,50€, không giới hạn theo tháng (150€/tháng chỉ là mốc để tính tỷ lệ); hệ thống chỉ gợi ý tỷ lệ mới, không tự đổi. (01/01/2027)

## Còn mở
- Mục tiêu cụ thể của hai vợ chồng (sẽ chốt trong buổi lập kế hoạch năm)
