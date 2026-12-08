# chill-plan

Hệ thống giúp hai vợ chồng lập kế hoạch năm 2027, check-in qua Telegram và tích điểm vào một hũ chung có quỹ thưởng.

- Bối cảnh & phương pháp: [docs/DESIGN.md](docs/DESIGN.md)
- Kiến trúc, luật điểm, cài đặt: [docs/PLAN.md](docs/PLAN.md)

Stack: [eve](https://eve.dev) (agent, Telegram, MCP, schedules) · Next.js · Neon Postgres + Drizzle · Vercel Blob · Vercel.

```bash
npm install
npm test          # luật tính điểm
npm run typecheck
npm run dev:agent # eve TUI để thử agent
npm run dev       # Next.js (+ agent)
```

Cần Node 24+.
