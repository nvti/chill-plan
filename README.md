# chill-plan

Hệ thống giúp hai vợ chồng lập kế hoạch năm 2027, check-in qua Telegram và tích điểm vào một hũ chung có quỹ thưởng.

- Bối cảnh & phương pháp: [docs/DESIGN.md](docs/DESIGN.md)
- Kiến trúc, luật điểm, cài đặt: [docs/PLAN.md](docs/PLAN.md)

Stack: [eve](https://eve.dev) (agent, Telegram, schedules) · Next.js · Neon Postgres + Drizzle · Vercel Blob · Vercel.

```bash
pnpm install
pnpm test          # luật tính điểm
pnpm typecheck
pnpm dev:agent # eve TUI để thử agent
pnpm dev       # Next.js (+ agent)
pnpm plan help  # CLI sửa kế hoạch trong DB
```

Cần Node 24+.
