import type { getProgress } from "./plan";

type Week = Awaited<ReturnType<typeof getProgress>>[number];

const LEVEL: Record<string, string> = { target: "🟢 mục tiêu", min: "🟡 tối thiểu", exempt: "⚪ thẻ miễn", none: "🔴 chưa đạt" };

export function euros(cents: number): string {
  return `${(cents / 100).toFixed(2).replace(".", ",")}€`;
}

/** Vietnamese weekly summary that opens the Sunday meeting. */
export function formatWeeklySummary(week: Week, balanceCents: number): string {
  const lines = [`📊 Meo~ Tổng kết tuần ${week.weekStart} của nhà mình nè 🐾`];
  const byPerson = new Map<string, Week["habits"]>();
  for (const h of week.habits) {
    const k = h.callName ?? h.person ?? `#${h.personId}`;
    byPerson.set(k, [...(byPerson.get(k) ?? []), h]);
  }
  for (const [person, habits] of byPerson) {
    lines.push("", `👤 ${person}`);
    for (const h of habits) {
      const extra = [h.restart ? "tuần khởi động lại" : "", h.streakBonus ? `chuỗi ${h.streak} tuần +${h.streakBonus}` : "", h.sponsorPoints ? `đồng hành +${h.sponsorPoints}` : ""]
        .filter(Boolean)
        .join(", ");
      lines.push(`• ${h.goal}: ${h.count}/${h.minNeeded}–${h.targetNeeded} lần, ${LEVEL[h.level]} (+${h.points})${extra ? ` · ${extra}` : ""}`);
    }
  }
  lines.push("");
  if (week.teamBonus) lines.push(`🤝 Bố mẹ đều đạt hết mức tối thiểu, giỏi quá: +${week.teamBonus} điểm đồng đội 😽`);
  lines.push(`🫙 Hũ điểm tuần này: ${week.total} điểm → mở khóa ${euros(week.unlockCents)}`);
  lines.push(`💰 Quỹ thưởng hiện có: ${euros(balanceCents)} (chưa tính tuần này)`);
  lines.push("", "Giờ họp tuần ~20' thôi nè: tô kết quả, kể con nghe vướng gì, xếp lịch tuần sau, rồi chuyển tiền vào quỹ. Chuyển xong gõ /chuyenquy để con ghi lại nha 🐾");
  return lines.join("\n");
}
