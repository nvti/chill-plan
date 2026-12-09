@AGENTS.md

Project context and decisions: docs/DESIGN.md and docs/PLAN.md. Weekly scores are derived from check-ins in src/scoring and never stored.

## Editing the plan (planning sessions)

There is no MCP server: Claude reads and edits the plan directly with the CLI, which needs `DATABASE_URL` in `.env` or the environment.

```sh
pnpm plan help                # all commands
pnpm plan people
pnpm plan plan 2027
pnpm plan goal:upsert '{"year":2027,"type":"habit","title":"Chạy bộ","ownerId":1,"minPerWeek":2,"targetPerWeek":4}'
pnpm plan schedule:set 1 '[{"weekday":2,"at":"06:30"}]'
pnpm plan progress 2027-01-04
pnpm plan prep:notes          # each partner's private prep notes, for the planning meeting
```

Prefer the CLI over raw SQL so validation applies. For one-off reads, `pnpm db:studio` or SQL against Neon is fine. Respect the method in docs/DESIGN.md (2 own + 1 gifted + 1–2 shared goals each; the receiver sets a gifted goal's levels).
