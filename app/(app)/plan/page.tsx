import Link from "next/link";
import { getTimeZone } from "../../../src/lib/settings";
import { getPlan, listPeople } from "../../../src/lib/plan";
import { db, schema } from "../../../src/db";
import { GoalLink, SelectedGoal } from "../../_components/goal-select";
import { TerminalIcon } from "../../_components/icons";
import { currentLocalDate, dayMonth, one, personColor, WEEKDAYS } from "../../_lib/format";
import { requirePerson } from "../../_lib/session";

type PlanGoal = Awaited<ReturnType<typeof getPlan>>[number];

const STATUS: Record<PlanGoal["status"], string> = { active: "", paused: "Tạm dừng", done: "Xong", dropped: "Đã bỏ" };

export default async function PlanPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [, sp, tz, yearRows, people] = await Promise.all([
    requirePerson(),
    searchParams,
    getTimeZone(),
    db().selectDistinct({ year: schema.goals.year }).from(schema.goals),
    listPeople(),
  ]);
  const today = currentLocalDate(tz);
  const thisYear = Number(today.slice(0, 4));
  const years = yearRows.map((r) => r.year).sort((a, b) => a - b);
  const defaultYear = years.find((y) => y >= thisYear) ?? years[years.length - 1] ?? thisYear;
  const year = Number(one(sp.y)) || defaultYear;
  const defaultQuarter = year === thisYear ? Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1 : 1;
  const qParam = Number(one(sp.q));
  const quarter = qParam >= 1 && qParam <= 4 ? qParam : defaultQuarter;

  const plan = await getPlan({ year, quarter });
  const goals = plan.filter((g) => g.status !== "dropped");
  const name = (id: number | null) => people.find((p) => p.id === id)?.name ?? "?";
  const personIndex = (id: number | null) => {
    const i = people.findIndex((p) => p.id === id);
    return i < 0 ? null : i;
  };

  const kindOf = (g: PlanGoal): { label: string; kind: string } => {
    if (g.type === "project") return { label: g.shared ? "Dự án chung" : "Dự án", kind: "project" };
    if (g.shared) return { label: "Chung", kind: "shared" };
    if (g.sponsorId) return { label: `${name(g.sponsorId)} tặng`, kind: "gift" };
    return { label: "Riêng", kind: "own" };
  };
  const levelsOf = (g: PlanGoal) =>
    g.type === "project"
      ? `${g.milestones.filter((m) => m.doneAt).length}/${g.milestones.length} mốc xong`
      : g.targetPerMonth
        ? `${g.targetPerMonth} lần / tháng`
        : `Tối thiểu ${g.minPerWeek ?? "–"} · mục tiêu ${g.targetPerWeek ?? "–"} / tuần`;
  const daysOf = (g: PlanGoal) => [...new Set(g.schedules.filter((s) => s.active && !s.onDate).map((s) => s.weekday))].sort((a, b) => a - b);

  const goalIds = goals.map((g) => g.id);
  const href = (q: number, goal?: number) => `/plan?y=${year}&q=${q}${goal ? `&goal=${goal}` : ""}`;

  // Method check (docs/DESIGN.md): 2 own + 1 gifted each, 1–2 shared, 4–5 in total.
  const shared = goals.filter((g) => g.shared).length;
  const checks = people.map((p) => {
    const own = goals.filter((g) => !g.shared && g.ownerId === p.id && !g.sponsorId).length;
    const gifted = goals.filter((g) => !g.shared && g.ownerId === p.id && g.sponsorId).length;
    const total = own + gifted + shared;
    return {
      name: p.name,
      pills: [
        { label: `Riêng ${own}/2`, ok: own === 2 },
        { label: `Được tặng ${gifted}/1`, ok: gifted === 1 },
        { label: `Chung ${shared}`, ok: shared >= 1 && shared <= 2 },
        { label: `Tổng ${total}`, ok: total >= 4 && total <= 5 },
      ],
    };
  });

  const columns = [
    people[0] && { key: `p${people[0].id}`, name: people[0].name, goals: goals.filter((g) => !g.shared && g.ownerId === people[0].id) },
    { key: "shared", name: "Chung", goals: goals.filter((g) => g.shared) },
    people[1] && { key: `p${people[1].id}`, name: people[1].name, goals: goals.filter((g) => !g.shared && g.ownerId === people[1].id) },
  ].filter((c) => !!c);
  for (const c of columns) c.goals.sort((a, b) => Number(!!a.sponsorId) - Number(!!b.sponsorId) || Number(a.type === "project") - Number(b.type === "project"));

  // Weekly load: every active slot, coloured by who does it.
  const load = WEEKDAYS.map((wd, i) => {
    const blocks = goals
      .filter((g) => g.status === "active")
      .flatMap((g) =>
        g.schedules
          .filter((s) => s.active && !s.onDate && s.weekday === i + 1)
          .map((s) => ({ id: s.id, color: personColor(s.personId !== null ? personIndex(s.personId) : g.shared ? null : personIndex(g.ownerId)), title: `${g.title} ${s.at.slice(0, 5)}` })),
      );
    return { wd, blocks };
  });

  return (
    <>
      <header className="page-head">
        <div className="page-head-text">
          <div className="kicker">Kế hoạch {year} · chỉ xem</div>
          <h1 className="headline">Kế hoạch quý {quarter}</h1>
          <p className="sub">Mỗi người 2 mục tiêu riêng và 1 mục tiêu được tặng, cùng 1–2 mục tiêu chung.</p>
        </div>
        <div className="controls">
          <div className="segmented" role="group" aria-label="Quý">
            {[1, 2, 3, 4].map((q) => (
              <Link key={q} href={href(q)} prefetch aria-current={q === quarter}>
                Quý {q}
              </Link>
            ))}
          </div>
          {years.length > 1 && (
            <div className="segmented" role="group" aria-label="Năm">
              {years.map((y) => (
                <Link key={y} href={`/plan?y=${y}`} aria-current={y === year}>
                  {y}
                </Link>
              ))}
            </div>
          )}
        </div>
      </header>

      <section className="checks" aria-label="Kiểm tra phương pháp">
        {checks.map((c) => (
          <div key={c.name} className="check-row">
            <strong>{c.name}</strong>
            {c.pills.map((p) => (
              <span key={p.label} className="pill" data-ok={p.ok}>
                {p.label}
              </span>
            ))}
          </div>
        ))}
      </section>

      <div className="split split-wide">
        <div className="stack">
          <section className="board" aria-label="Bảng kế hoạch">
            {columns.map((c) => (
              <div key={c.key} className="column">
                <div className="column-head">
                  <strong>{c.name}</strong>
                  <span className="note">{c.goals.length} mục tiêu</span>
                </div>
                {c.goals.length === 0 && <p className="empty">Chưa có mục tiêu cho quý này.</p>}
                {c.goals.map((g) => {
                  const k = kindOf(g);
                  const days = daysOf(g);
                  return (
                    <GoalLink key={g.id} id={g.id} ids={goalIds} href={href(quarter, g.id)}>
                      <span className="chip" data-kind={g.status === "active" ? k.kind : "paused"}>
                        {k.label}
                        {STATUS[g.status] && ` · ${STATUS[g.status]}`}
                      </span>
                      <span className="goal-card-title">{g.title}</span>
                      <span className="note">{levelsOf(g)}</span>
                      <span className="goal-card-when">{days.length ? days.map((d) => WEEKDAYS[d - 1]).join(" · ") : "Không lịch cố định"}</span>
                    </GoalLink>
                  );
                })}
              </div>
            ))}
          </section>

          <section className="card" aria-label="Tải lịch tuần">
            <div className="card-head">
              <h2 className="card-title-sm">Tuần sẽ trông thế nào</h2>
              <div className="legend">
                {people.slice(0, 2).map((p, i) => (
                  <span key={p.id}>
                    <span className="swatch" style={{ background: personColor(i) }} />
                    {p.name}
                  </span>
                ))}
                <span>
                  <span className="swatch" style={{ background: personColor(null) }} />
                  Chung
                </span>
              </div>
            </div>
            <div className="load">
              {load.map((d) => (
                <div key={d.wd} className="load-day" data-heavy={d.blocks.length >= 3}>
                  <strong style={{ fontSize: 13 }}>{d.wd}</strong>
                  <div className="load-blocks">
                    {d.blocks.map((b) => (
                      <div key={b.id} className="load-block" style={{ background: b.color }} title={b.title} />
                    ))}
                  </div>
                  <span className="load-note">{d.blocks.length === 0 ? "Nghỉ" : d.blocks.length >= 3 ? `${d.blocks.length} buổi · dày` : `${d.blocks.length} buổi`}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {goals.length > 0 ? (
          <SelectedGoal
            details={goals.map((g) => ({
              id: g.id,
              node: <GoalDetail goal={g} kind={kindOf(g).label} owner={g.shared ? "Cả hai" : name(g.ownerId)} sponsor={g.sponsorId ? name(g.sponsorId) : null} days={daysOf(g)} />,
            }))}
          />
        ) : (
          <aside className="detail">
            <h2 className="card-title">Chưa có mục tiêu</h2>
            <CliHint />
          </aside>
        )}
      </div>
    </>
  );
}

function CliHint() {
  return (
    <div className="cli-hint">
      <TerminalIcon />
      <span>
        Muốn đổi mức, lịch hay thêm mục tiêu: nhờ Claude Code sửa qua <code>pnpm plan</code>. Trang này tự cập nhật.
      </span>
    </div>
  );
}

function GoalDetail({ goal, kind, owner, sponsor, days }: { goal: PlanGoal; kind: string; owner: string; sponsor: string | null; days: number[] }) {
  const slots = goal.schedules.filter((s) => s.active && !s.onDate).sort((a, b) => a.weekday - b.weekday || a.at.localeCompare(b.at));
  const dates = goal.schedules.flatMap((s) => (s.active && s.onDate ? [{ ...s, onDate: s.onDate }] : [])).sort((a, b) => a.onDate.localeCompare(b.onDate));
  return (
    <aside className="detail" aria-label="Chi tiết mục tiêu">
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span className="note" style={{ fontWeight: 600 }}>
          {owner} · {kind}
        </span>
        <h2 style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em" }}>{goal.title}</h2>
        {goal.direction && <p className="body-text">{goal.direction}</p>}
      </div>
      {sponsor && (
        <div className="gift-note">
          {sponsor} tặng mục tiêu này và là người đồng hành. {owner} là người nhận nên tự đặt mức tối thiểu và mục tiêu.
        </div>
      )}
      {goal.type === "habit" && goal.targetPerMonth ? (
        <div className="levels">
          <div className="level level-target">
            <span className="level-label">Mục tiêu</span>
            <span className="level-value">{goal.targetPerMonth} lần / tháng</span>
            {goal.targetText && <span style={{ fontSize: 14, lineHeight: 1.4 }}>{goal.targetText}</span>}
          </div>
        </div>
      ) : goal.type === "habit" ? (
        <div className="levels">
          <div className="level">
            <span className="level-label">Tối thiểu</span>
            <span className="level-value">{goal.minPerWeek ?? "–"} buổi / tuần</span>
            {goal.minText && <span style={{ fontSize: 14, lineHeight: 1.4 }}>{goal.minText}</span>}
          </div>
          <div className="level level-target">
            <span className="level-label">Mục tiêu</span>
            <span className="level-value">{goal.targetPerWeek ?? "–"} buổi / tuần</span>
            {goal.targetText && <span style={{ fontSize: 14, lineHeight: 1.4 }}>{goal.targetText}</span>}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="label">Các mốc</span>
          {goal.milestones.length === 0 ? (
            <p className="note">Chưa chia mốc.</p>
          ) : (
            <ul className="steps">
              {goal.milestones.map((m) => (
                <li key={m.id} data-done={!!m.doneAt}>
                  <span className="check" style={m.doneAt ? { background: "#34D399", borderColor: "#34D399" } : undefined} />
                  <span>
                    {m.title}
                    {m.dueMonth && <span className="note"> · tháng {Number(m.dueMonth.slice(5, 7))}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span className="label">Lịch cố định</span>
        <div className="days">
          {WEEKDAYS.map((wd, i) => (
            <span key={wd} className="day" data-on={days.includes(i + 1)}>
              {wd}
            </span>
          ))}
        </div>
        <span className="note">
          {slots.length
            ? `${slots.map((s) => `${WEEKDAYS[s.weekday - 1]} ${s.at.slice(0, 5)}${s.place ? ` (${s.place})` : ""}`).join(", ")} · bot nhắc trước ${slots[0].remindBeforeMin} phút`
            : "Không lịch cố định, bot không nhắc theo giờ"}
        </span>
      </div>
      {(dates.length > 0 || goal.targetPerMonth) && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="label">Ngày đã lên lịch</span>
          <span className="note">
            {dates.length ? dates.map((d) => `${dayMonth(d.onDate)} ${d.at.slice(0, 5)}${d.place ? ` (${d.place})` : ""}`).join(", ") : "Chưa có ngày nào, nhắn Đô Đô để thêm."}
          </span>
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span className="label">Từ khóa check-in</span>
        {goal.keywords.length ? (
          <div className="tags">
            {goal.keywords.map((k) => (
              <span key={k} className="tag">
                {k}
              </span>
            ))}
          </div>
        ) : (
          <span className="note">Chưa có, bot đoán theo tên mục tiêu.</span>
        )}
        <span className="note">Bot dùng để nhận ra tin check-in trong nhóm.</span>
      </div>
      <CliHint />
    </aside>
  );
}
