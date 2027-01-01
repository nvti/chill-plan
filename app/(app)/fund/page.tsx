import { desc } from "drizzle-orm";
import { db, schema } from "../../../src/db";
import { getTimeZone } from "../../../src/lib/settings";
import { getFund, getProgress } from "../../../src/lib/plan";
import { addDays, monthOf, toLocalDate, weekStartOf, weekStartsBetween } from "../../../src/scoring/dates";
import { DEFAULT_RULES } from "../../../src/scoring/rules";
import { MountainIcon } from "../../_components/icons";
import { currentLocalDate, dayMonth, euro } from "../../_lib/format";
import { requirePerson } from "../../_lib/session";

const WISH_STATUS = { idea: "Ý tưởng", agreed: "Đã đồng ý", bought: "Đã thực hiện", dropped: "Bỏ" } as const;
const LEDGER_KIND = { unlock: "Mở khóa", spend: "Chi", adjust: "Điều chỉnh" } as const;

export default async function FundPage() {
  await requirePerson();
  const tz = await getTimeZone();
  const today = currentLocalDate(tz);
  const thisWeek = weekStartOf(today);
  const month = monthOf(today);
  const monthWeeks = weekStartsBetween(addDays(`${month}-01`, -6), addDays(`${month}-01`, 37)).filter((w) => monthOf(addDays(w, 6)) === month);

  const [fund, ledger, progress] = await Promise.all([
    getFund(),
    db().select().from(schema.fundLedger).orderBy(desc(schema.fundLedger.createdAt)).limit(30),
    getProgress({ from: monthWeeks[0], to: monthWeeks[monthWeeks.length - 1] }),
  ]);
  const budget = fund.rules.monthlyBudgetCents;
  const unlocked = progress.filter((w) => w.weekStart <= thisWeek).reduce((s, w) => s + w.unlockCents, 0);
  const weeksLeft = monthWeeks.filter((w) => w > thisWeek).length;
  const centsPerPoint = fund.rules.centsPerPoint;
  const tip = fund.rateSuggestion;
  const lastSpend = ledger.find((e) => e.kind === "spend");
  const wishes = fund.wishes.filter((w) => w.status !== "dropped");

  return (
    <>
      <header className="page-head">
        <div className="page-head-text">
          <div className="kicker">Quỹ chung · {euro(budget)} mỗi tháng</div>
          <h1 className="headline">Mỗi buổi tập là một bước tới điều ước</h1>
          <p className="sub">Điểm tuần mở khóa tiền vào quỹ. Quỹ dùng cho những điều ước chung, cả hai đồng ý mới chi.</p>
        </div>
      </header>

      <section className="fund-tiles" aria-label="Số dư">
        <div className="kpi kpi-dark" style={{ padding: 24, gap: 10, borderRadius: 24 }}>
          <div className="kpi-label">Số dư quỹ</div>
          <div className="big-number">{euro(fund.balanceCents)}</div>
          <div className="kpi-note">{lastSpend ? `Lần chi gần nhất: ${euro(Math.abs(lastSpend.amountCents))}${lastSpend.note ? ` cho ${lastSpend.note}` : ""}` : "Chưa chi lần nào"}</div>
        </div>
        <div className="card" style={{ padding: 24, gap: 12 }}>
          <div className="kpi-label">Tháng {Number(month.slice(5))} đã mở khóa</div>
          <div>
            <span className="kpi-value" style={{ fontSize: 44 }}>{euro(unlocked)}</span>
            <span className="kpi-of" style={{ fontSize: 16 }}>/ {euro(budget)}</span>
          </div>
          <div className="progress">
            <div style={{ width: `${Math.min(100, (unlocked / budget) * 100)}%` }} />
          </div>
          <div className="note" style={{ fontSize: 14 }}>
            {unlocked >= budget ? "Đã mở khóa đủ ngân sách tháng này!" : weeksLeft > 0 ? `Còn ${euro(budget - unlocked)} chờ mở khóa trong ${weeksLeft} tuần tới` : `${euro(budget - unlocked)} chưa mở khóa ở lại tiết kiệm chung`}
          </div>
        </div>
        <div className="card card-tint" style={{ padding: 24, gap: 10 }}>
          <div className="kpi-label" style={{ color: "#9A3412", fontWeight: 700 }}>Cách tính</div>
          <p style={{ fontSize: 15, lineHeight: 1.55 }}>
            Tối thiểu = {DEFAULT_RULES.minPoints} điểm, mục tiêu = {DEFAULT_RULES.targetPoints}, cả hai giữ trọn tối thiểu +{DEFAULT_RULES.teamBonus}, chuỗi {DEFAULT_RULES.streakWeeks} tuần +{DEFAULT_RULES.streakBonus}, việc theo tháng +{DEFAULT_RULES.monthlyPoints} mỗi lần.
            {" "}1 điểm = {euro(centsPerPoint)}, tối đa {euro(budget)} mỗi tháng.
          </p>
          {tip.suggestedCentsPerPoint !== null && (
            <p className="body-text">
              Gợi ý: làm hết kế hoạch hiện tại được {tip.maxPointsPerMonth} điểm trong tháng 4 tuần, nên {euro(tip.suggestedCentsPerPoint)} mỗi điểm là vừa đủ {euro(budget)}. Tỷ lệ chỉ đổi khi hai bạn quyết định.
            </p>
          )}
          <p className="body-text">Tiền chưa mở khóa không mất, chỉ ở lại tiết kiệm chung.</p>
        </div>
      </section>

      <div className="split split-wide">
        <section className="stack-sm" aria-label="Điều ước">
          <h2 className="card-title" style={{ fontSize: 22 }}>Điều ước</h2>
          {wishes.length === 0 && <p className="empty">Chưa có điều ước nào. Thêm trong buổi review tháng, nhờ Claude Code ghi vào.</p>}
          {wishes.map((w) => {
            const left = Math.max(0, w.priceCents - fund.balanceCents);
            return (
              <div key={w.id} className="wish">
                <div className="wish-icon" style={w.status === "bought" ? { background: "#D1FAE5" } : undefined}>
                  <MountainIcon />
                </div>
                <div className="wish-body">
                  <div className="row-between">
                    <strong style={{ fontSize: 18 }}>{w.title}</strong>
                    <strong style={{ fontSize: 15 }}>{euro(w.priceCents)}</strong>
                  </div>
                  <div className="progress">
                    <div style={{ width: `${w.status === "bought" ? 100 : Math.round(w.progress * 100)}%` }} />
                  </div>
                  <div className="row-between note">
                    <span>
                      {WISH_STATUS[w.status]}
                      {w.note ? ` · ${w.note}` : ""}
                    </span>
                    <span style={{ fontWeight: 600, color: "#C2410C" }}>
                      {w.status === "bought" ? "Đã thực hiện" : left === 0 ? "Đủ tiền rồi!" : `Còn ${euro(left)} · khoảng ${Math.ceil(left / centsPerPoint)} điểm`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        <section className="card" aria-label="Lịch sử quỹ" style={{ gap: 6 }}>
          <h2 className="card-title" style={{ marginBottom: 8 }}>Lịch sử</h2>
          {ledger.length === 0 && <p className="empty">Chưa có giao dịch. Sau họp tuần, báo bot /chuyenquy để ghi lại tiền đã chuyển.</p>}
          {ledger.map((e) => (
            <div key={e.id} className="ledger-row">
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>
                  {e.kind === "unlock" && e.weekStart ? `Tuần ${dayMonth(e.weekStart)} · ${e.points ?? 0} điểm` : (e.note ?? LEDGER_KIND[e.kind])}
                </span>
                <span className="note">
                  {LEDGER_KIND[e.kind]} · {dayMonth(toLocalDate(e.createdAt, tz))}
                </span>
              </div>
              <span className="amount" data-in={e.amountCents > 0}>
                {e.amountCents > 0 ? "+" : "−"}
                {euro(Math.abs(e.amountCents))}
              </span>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

