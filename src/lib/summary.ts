import type { getProgress } from "./plan";

type Week = Awaited<ReturnType<typeof getProgress>>[number];

const LEVEL: Record<string, string> = { target: "🟢 mục tiêu", min: "🟡 tối thiểu", exempt: "⚪ thẻ miễn", none: "🔴 chưa đạt" };

export function euros(cents: number): string {
  return `${(cents / 100).toFixed(2).replace(".", ",")}€`;
}

/** Vietnamese weekly summary that opens the Sunday meeting. */
export function formatWeeklySummary(week: Week, balanceCents: number): string {
  const lines = [`📊 Meo~ Tổng kết tuần ${week.weekStart} của nhà mình nè 🐾`];
  const nameOf = (h: { callName?: string; person?: string; personId: number }) => h.callName ?? h.person ?? `#${h.personId}`;
  for (const person of new Set([...week.habits, ...week.monthly].map(nameOf))) {
    lines.push("", `👤 ${person}`);
    for (const h of week.habits.filter((x) => nameOf(x) === person)) {
      const extra = [h.restart ? "tuần khởi động lại" : "", h.streakBonus ? `chuỗi ${h.streak} tuần +${h.streakBonus}` : "", h.sponsorPoints ? `đồng hành +${h.sponsorPoints}` : ""]
        .filter(Boolean)
        .join(", ");
      lines.push(`• ${h.goal}: ${h.count}/${h.minNeeded}–${h.targetNeeded} lần, ${LEVEL[h.level]} (+${h.points})${extra ? ` · ${extra}` : ""}`);
    }
    for (const m of week.monthly.filter((x) => nameOf(x) === person)) {
      lines.push(`• ${m.goal}: ${m.doneInMonth}/${m.targetPerMonth} lần trong tháng ${Number(m.month.slice(5))} (+${m.points})${m.sponsorPoints ? ` · đồng hành +${m.sponsorPoints}` : ""}`);
    }
  }
  lines.push("");
  if (week.teamBonus) lines.push(`🤝 Bố mẹ đều đạt hết mức tối thiểu, giỏi quá: +${week.teamBonus} điểm đồng đội 😽`);
  lines.push(`🫙 Hũ điểm tuần này: ${week.total} điểm → mở khóa ${euros(week.unlockCents)}`);
  lines.push(`💰 Quỹ thưởng hiện có: ${euros(balanceCents)} (chưa tính tuần này)`);
  lines.push("", "Giờ họp tuần ~20' thôi nè: tô kết quả, kể con nghe vướng gì, xếp lịch tuần sau, rồi chuyển tiền vào quỹ. Chuyển xong gõ /chuyenquy để con ghi lại nha 🐾");
  return lines.join("\n");
}
