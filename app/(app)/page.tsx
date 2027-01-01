import Link from "next/link";
import { and, desc, gte, isNotNull, lt } from "drizzle-orm";
import { db, schema } from "../../src/db";
import { getTimeZone } from "../../src/lib/settings";
import { getFundRules } from "../../src/lib/settings";
import { getProgress, listPeople } from "../../src/lib/plan";
import { addDays, type LocalDate, monthOf, weekStartOf, weekStartsBetween } from "../../src/scoring/dates";
import { DEFAULT_RULES } from "../../src/scoring/rules";
import { ChevronLeft, ChevronRight } from "../_components/icons";
import { type AgendaItem, ReviewAgenda } from "../_components/review-agenda";
import { currentLocalDate, euro, isLocalDate, isoWeek, one, weekRange } from "../_lib/format";
import { requirePerson } from "../_lib/session";

type Period = "week" | "month" | "quarter";
const PERIODS: { key: Period; label: string }[] = [
  { key: "week", label: "Tuần" },
  { key: "month", label: "Tháng" },
  { key: "quarter", label: "Quý" },
];

const AGENDA: Record<Period, AgendaItem[]> = {
  week: [
    { title: "Tô kết quả tuần", hint: "Xem bảng từng mục tiêu bên trái" },
    { title: "Vướng ở đâu", hint: "Mỗi người kể một điều" },
    { title: "Lịch tuần sau", hint: "Dời buổi nào cần dời" },
    { title: "Chuyển tiền vào quỹ", hint: "Rồi báo bot: /chuyenquy" },
  ],
  month: [
    { title: "Nhìn lại các tuần", hint: "Tuần nào tốt, tuần nào hụt" },
    { title: "Chỉnh độ khó", hint: "Nâng hoặc hạ mức tối thiểu, mục tiêu" },
    { title: "Chọn phần thưởng tháng", hint: "Xem trang Quỹ thưởng" },
    { title: "Chuyển tiền vào quỹ", hint: "Rồi báo bot: /chuyenquy" },
  ],
  quarter: [
    { title: "Nhìn lại quý", hint: "Điều gì làm hai người tự hào" },
    { title: "Giữ, đổi hay bỏ", hint: "Từng mục tiêu một" },
    { title: "Lập chi tiết quý tới", hint: "Mức, lịch, mốc cho từng mục tiêu" },
    { title: "Chọn phần thưởng quý", hint: "Một chuyến đi hay một món chung" },
  ],
};

/** Weeks of a period. A week belongs to the month of its Sunday, like the fund. */
function periodWeeks(period: Period, at: LocalDate): LocalDate[] {
  if (period === "week") return [weekStartOf(at)];
  const year = Number(at.slice(0, 4));
  const month = Number(at.slice(5, 7));
  const firstMonth = period === "month" ? month : Math.floor((month - 1) / 3) * 3 + 1;
  const months = new Set(
    Array.from({ length: period === "month" ? 1 : 3 }, (_, i) => `${year}-${String(firstMonth + i).padStart(2, "0")}`),
  );
  const start = `${year}-${String(firstMonth).padStart(2, "0")}-01`;
  return weekStartsBetween(addDays(start, -6), addDays(start, 100)).filter((w) => months.has(monthOf(addDays(w, 6))));
}

function shift(period: Period, at: LocalDate, dir: 1 | -1): LocalDate {
  if (period === "week") return addDays(weekStartOf(at), 7 * dir);
  const y = Number(at.slice(0, 4));
  const m = Number(at.slice(5, 7)) - 1 + (period === "month" ? dir : 3 * dir);
  const d = new Date(Date.UTC(y, m, 1));
  return d.toISOString().slice(0, 10);
}

export default async function ReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePerson();
  const sp = await searchParams;
  const tz = await getTimeZone();
  const today = currentLocalDate(tz);
  const thisWeek = weekStartOf(today);
  const period: Period = (["week", "month", "quarter"] as const).find((p) => p === one(sp.p)) ?? "week";
  const atParam = one(sp.at);
  const at = isLocalDate(atParam) ? atParam : today;

  const weeks = periodWeeks(period, period === "week" ? weekStartOf(at) : at);
  const first = weeks[0];
  const last = weeks[weeks.length - 1];
  // Enough history for the chart (8 weeks) and the running streak.
  const historyFrom = addDays(first, -7 * 26);
  const [allWeeks, people, goalRows, photos, fund] = await Promise.all([
    getProgress({ from: historyFrom, to: last }),
    listPeople(),
    db().select().from(schema.goals),
    db()
      .select()
      .from(schema.checkIns)
      .where(
        and(
          isNotNull(schema.checkIns.photoPath),
          gte(schema.checkIns.doneAt, new Date(`${addDays(first, -1)}T00:00:00Z`)),
          lt(schema.checkIns.doneAt, new Date(`${addDays(last, 8)}T00:00:00Z`)),
        ),
      )
      .orderBy(desc(schema.checkIns.doneAt))
      .limit(6),
    getFundRules(),
  ]);
  const byWeek = new Map(allWeeks.map((w) => [w.weekStart, w]));
  const inPeriod = weeks.map((ws) => byWeek.get(ws)).filter((w) => !!w);
  const past = inPeriod.filter((w) => w.weekStart <= thisWeek);

  const goalById = new Map(goalRows.map((g) => [g.id, g]));
  const personName = new Map(people.map((p) => [p.id, p.name]));
  // Best case without streak bonuses: every habit at target, sponsors earning again, team bonus.
  const maxFor = (w: (typeof allWeeks)[number]) =>
    w.habits.reduce((s, h) => s + DEFAULT_RULES.targetPoints * (goalById.get(h.goalId)?.sponsorId ? 2 : 1), 0) + DEFAULT_RULES.teamBonus;

  const points = past.reduce((s, w) => s + w.total, 0);
  // Monthly habits: the latest row per goal, person and month. A week's best case only counts what was
  // done in it; a month or quarter's counts the full monthly target.
  const reviewMonths = new Set(weeks.map((w) => monthOf(addDays(w, 6))));
  const monthlyRows = past.flatMap((w) => w.monthly);
  const monthlyEarned = monthlyRows.reduce((s, m) => s + m.points + m.sponsorPoints, 0);
  const latestMonthly = [...new Map(monthlyRows.filter((m) => reviewMonths.has(m.month)).map((m) => [`${m.goalId}:${m.personId}:${m.month}`, m])).values()];
  const monthlyMax =
    period === "week"
      ? monthlyEarned
      : latestMonthly.reduce((s, m) => s + m.targetPerMonth * DEFAULT_RULES.monthlyPoints * (goalById.get(m.goalId)?.sponsorId ? 2 : 1), 0);
  const maxPoints = past.reduce((s, w) => s + maxFor(w), 0) + monthlyMax;
  const rows = past.flatMap((w) => w.habits);
  const metRows = rows.filter((h) => h.level !== "none").length;
  const cents = past.reduce((s, w) => s + w.unlockCents, 0);
  const budgetCents = fund.monthlyBudgetCents * (period === "quarter" ? 3 : 1);
  const teamWeeks = past.filter((w) => w.teamBonus > 0).length;

  // Running streak of weeks where both met every minimum, up to the period's last past week.
  let streak = 0;
  for (const w of [...allWeeks].reverse()) {
    if (w.weekStart > (last < thisWeek ? last : thisWeek)) continue;
    if (w.teamBonus > 0) streak += 1;
    else if (w.weekStart < thisWeek) break;
  }

  // Header copy.
  const year = Number(at.slice(0, 4));
  const month = Number(at.slice(5, 7));
  const quarter = Math.floor((month - 1) / 3) + 1;
  const kicker =
    period === "week"
      ? `Review tuần ${isoWeek(first)} · ${weekRange(first)}/${first.slice(0, 4)}`
      : period === "month"
        ? `Review tháng ${month}/${year} · ${weeks.length} tuần`
        : `Review quý ${quarter}/${year} · ${weeks.length} tuần`;
  const missing = rows.filter((h) => h.level === "none").length;
  const headline =
    past.length === 0
      ? "Kỳ này chưa bắt đầu"
      : rows.length === 0
        ? "Chưa có thói quen nào để tính điểm"
        : period === "week"
          ? past[0].teamBonus > 0
            ? "Cả hai giữ trọn mức tối thiểu!"
            : first === thisWeek
              ? `${points} điểm rồi, tuần còn tiếp`
              : `${points} điểm, còn ${missing} mục tiêu hụt tối thiểu`
          : `${teamWeeks}/${past.length} tuần cả hai giữ trọn mức tối thiểu`;
  const sub =
    past.length === 0
      ? "Xem kế hoạch để chuẩn bị cho kỳ này."
      : `${points} điểm mở khóa ${euro(cents)} cho quỹ thưởng.`;

  // Bar chart: 8 weeks ending at the selected week, or the period's weeks.
  const chartWeeks = period === "week" ? Array.from({ length: 8 }, (_, i) => addDays(first, -7 * (7 - i))) : weeks;
  const chart = chartWeeks.map((ws) => {
    const w = byWeek.get(ws);
    return { ws, total: w?.total ?? 0, max: w ? maxFor(w) : 0, team: (w?.teamBonus ?? 0) > 0, future: ws > thisWeek };
  });
  const chartMax = Math.max(14, ...chart.map((c) => c.total));
  const goodLine = 10;

  // One row per goal and person.
  type Cell = "target" | "min" | "none" | "exempt";
  const keys = [...new Set(rows.map((h) => `${h.goalId}:${h.personId}`))];
  const whoFor = (goalId: number, personId: number) => {
    const goal = goalById.get(goalId);
    if (goal?.shared) return `${personName.get(personId)} · chung`;
    return goal?.sponsorId ? `${personName.get(personId)} · ${personName.get(goal.sponsorId)} tặng` : personName.get(personId);
  };
  const goalRowsView = keys.map((k) => {
    const [goalId, personId] = k.split(":").map(Number);
    const goal = goalById.get(goalId);
    const weeksOf = past.map((w) => w.habits.find((h) => h.goalId === goalId && h.personId === personId)).filter((h) => !!h);
    let cells: Cell[];
    let badge: string;
    let badgeLevel: string;
    if (period === "week") {
      const h = weeksOf[0];
      const n = Math.max(h.targetNeeded, h.count, h.minNeeded);
      cells =
        h.level === "exempt"
          ? Array.from({ length: Math.max(1, h.minNeeded) }, () => "exempt" as const)
          : Array.from({ length: n }, (_, i) => (i < h.targetCount ? "target" : i < h.count ? "min" : "none"));
      badge = { target: "Mục tiêu", min: "Tối thiểu", none: "Chưa đạt", exempt: "Thẻ miễn" }[h.level] + ` · ${h.count}`;
      badgeLevel = h.level === "exempt" ? "exempt" : h.level;
    } else {
      cells = weeksOf.map((h) => h.level);
      const met = weeksOf.filter((h) => h.level !== "none").length;
      badge = `${met}/${weeksOf.length} tuần`;
      badgeLevel = met === weeksOf.length ? "target" : met * 2 >= weeksOf.length ? "min" : "none";
    }
    return { key: k, title: goal?.title ?? `#${goalId}`, who: whoFor(goalId, personId), cells, badge, badgeLevel };
  });
  for (const k of new Set(latestMonthly.map((m) => `${m.goalId}:${m.personId}`))) {
    const [goalId, personId] = k.split(":").map(Number);
    const mine = latestMonthly.filter((m) => m.goalId === goalId && m.personId === personId);
    const cells = mine.flatMap((m) => Array.from({ length: m.targetPerMonth }, (_, i): Cell => (i < m.doneInMonth ? "target" : "none")));
    const done = cells.filter((c) => c === "target").length;
    goalRowsView.push({
      key: `m${k}`,
      title: goalById.get(goalId)?.title ?? `#${goalId}`,
      who: whoFor(goalId, personId),
      cells,
      badge: `${done}/${cells.length} ${period === "quarter" ? "lần" : "trong tháng"}`,
      badgeLevel: done === cells.length ? "target" : done > 0 ? "min" : "none",
    });
  }

  const href = (p: Period, a: LocalDate) => `/?p=${p}&at=${a}`;
  const prev = shift(period, first, -1);
  const next = shift(period, period === "week" ? first : at, 1);
  const nextDisabled = (period === "week" ? next : periodWeeks(period, next)[0]) > thisWeek;

  return (
    <>
      <header className="page-head">
        <div className="page-head-text">
          <div className="kicker">{kicker}</div>
          <h1 className="headline">{headline}</h1>
          <p className="sub">{sub}</p>
        </div>
        <div className="controls">
          <div className="segmented" role="group" aria-label="Kỳ review">
            {PERIODS.map((p) => (
              <Link key={p.key} href={href(p.key, at)} aria-current={p.key === period}>
                {p.label}
              </Link>
            ))}
          </div>
          <Link className="icon-button" href={href(period, prev)} aria-label="Kỳ trước">
            <ChevronLeft />
          </Link>
          <Link className="icon-button" href={href(period, next)} aria-label="Kỳ sau" aria-disabled={nextDisabled}>
            <ChevronRight />
          </Link>
        </div>
      </header>

      <section className="kpis" aria-label="Tổng kết">
        <div className="kpi kpi-dark">
          <div className="kpi-label">Điểm</div>
          <div className="kpi-value">
            {points}
            {rows.length > 0 && <span className="kpi-of">/ {maxPoints}</span>}
          </div>
          <div className="kpi-note">{past.length === 1 ? "tuần này" : `trong ${past.length} tuần`}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Đạt tối thiểu</div>
          <div className="kpi-value">{rows.length ? (period === "week" ? `${metRows}/${rows.length}` : `${Math.round((metRows / rows.length) * 100)}%`) : "–"}</div>
          <div className="kpi-note">{period === "week" ? "mục tiêu đạt mức tối thiểu" : `${metRows}/${rows.length} lượt mục tiêu-tuần`}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Vào quỹ</div>
          <div className="kpi-value">{euro(cents)}</div>
          <div className="kpi-note">{period === "week" ? "mở khóa tuần này" : `trên ngân sách ${euro(budgetCents)}`}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Chuỗi tuần</div>
          <div className="kpi-value">{streak}</div>
          <div className="kpi-note">tuần liền cả hai giữ mức tối thiểu</div>
        </div>
      </section>

      <div className="split">
        <div className="stack">
          <section className="card" aria-label="Điểm theo tuần">
            <div className="card-head">
              <h2 className="card-title">Điểm từng tuần</h2>
              <span className="note">vạch đứt là mức {goodLine} điểm · xanh là tuần cả hai giữ trọn tối thiểu</span>
            </div>
            <div className="bars">
              <div className="bars-line" style={{ bottom: `${(goodLine / chartMax) * 118}px` }} />
              {chart.map((c) => (
                <Link key={c.ws} className="bar-col" href={href("week", c.ws)} aria-label={`Tuần ${isoWeek(c.ws)}: ${c.total} điểm`}>
                  <span>{c.future ? "" : c.total}</span>
                  <div
                    className="bar"
                    data-hit={c.team}
                    data-current={period === "week" && c.ws === first}
                    style={{ height: `${Math.max(4, (c.total / chartMax) * 118)}px`, opacity: c.future ? 0.4 : 1 }}
                  />
                </Link>
              ))}
            </div>
            <div className="bar-labels">
              {chart.map((c) => (
                <span key={c.ws}>T{isoWeek(c.ws)}</span>
              ))}
            </div>
          </section>

          <section className="card" aria-label="Kết quả từng mục tiêu" style={{ gap: 4 }}>
            <div className="card-head" style={{ marginBottom: 8, alignItems: "center" }}>
              <h2 className="card-title">Từng mục tiêu</h2>
              <div className="legend">
                <span><span className="swatch" style={{ background: "#34D399" }} />Mục tiêu</span>
                <span><span className="swatch" style={{ background: "#A7F3D0" }} />Tối thiểu</span>
                <span><span className="swatch" style={{ background: "#E7DED4" }} />Chưa đạt</span>
              </div>
            </div>
            {goalRowsView.length === 0 && <p className="empty">Chưa có thói quen nào được tính trong kỳ này.</p>}
            {goalRowsView.map((r) => (
              <div key={r.key} className="goal-row">
                <div className="goal-row-name">
                  <strong>{r.title}</strong>
                  <span className="note">{r.who}</span>
                </div>
                <div className="cells">
                  {r.cells.map((c, i) => (
                    <div key={i} className="cell" data-l={c} />
                  ))}
                </div>
                <span className="badge" data-l={r.badgeLevel}>
                  {r.badge}
                </span>
              </div>
            ))}
          </section>
        </div>

        <aside className="stack-sm">
          <ReviewAgenda
            key={`${period}-${first}`}
            title={period === "week" ? "Buổi review · 20 phút" : period === "month" ? "Review tháng" : "Review quý"}
            items={AGENDA[period]}
          />
          <section className="card" aria-label="Sau buổi review" style={{ padding: 20, gap: 10 }}>
            <h2 className="card-title-sm">Sau buổi review</h2>
            <p className="body-text">
              Đổi mức, dời lịch hay thay mục tiêu: nhờ Claude Code sửa qua <code>pnpm plan</code>. Kết quả hiện ngay ở trang Kế hoạch và bot nhắc theo lịch mới.
            </p>
            <Link href="/plan" style={{ fontSize: 14, fontWeight: 600 }}>
              Mở trang Kế hoạch
            </Link>
          </section>
          <section className="card" aria-label="Khoảnh khắc" style={{ padding: 20, gap: 12 }}>
            <div className="card-head">
              <h2 className="card-title-sm">Khoảnh khắc</h2>
              <Link href="/memories" style={{ fontSize: 14, fontWeight: 600 }}>
                Xem hết
              </Link>
            </div>
            {photos.length === 0 ? (
              <p className="empty">Kỳ này chưa có ảnh check-in. Gửi ảnh kèm check-in trong nhóm Telegram nhé.</p>
            ) : (
              <div className="thumbs">
                {photos.map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p.id} className="thumb" src={`/photo/${p.id}`} alt={p.note ?? goalById.get(p.goalId)?.title ?? "Ảnh check-in"} loading="lazy" />
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
