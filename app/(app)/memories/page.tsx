import Link from "next/link";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "../../../src/db";
import { getTimeZone } from "../../../src/lib/settings";
import { listPeople } from "../../../src/lib/plan";
import { toLocalDate, weekStartOf } from "../../../src/scoring/dates";
import { dayMonth, isoWeek, one, weekRange } from "../../_lib/format";
import { requirePerson } from "../../_lib/session";

const PAGE = 120;

export default async function MemoriesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePerson();
  const sp = await searchParams;
  const tz = await getTimeZone();
  const goalFilter = Number(one(sp.goal)) || null;
  const { checkIns, goals } = schema;

  const [people, goalRows, photos] = await Promise.all([
    listPeople(),
    db().select().from(goals),
    db()
      .select()
      .from(checkIns)
      .where(and(isNotNull(checkIns.photoPath), goalFilter ? eq(checkIns.goalId, goalFilter) : undefined))
      .orderBy(desc(checkIns.doneAt))
      .limit(PAGE),
  ]);
  const goalById = new Map(goalRows.map((g) => [g.id, g]));
  const personName = new Map(people.map((p) => [p.id, p.name]));
  // Only goals that have photos are worth a filter chip.
  const withPhotos = await db().selectDistinct({ goalId: checkIns.goalId }).from(checkIns).where(isNotNull(checkIns.photoPath));
  const filterGoals = withPhotos.map((r) => goalById.get(r.goalId)).filter((g) => !!g);

  const groups = new Map<string, typeof photos>();
  for (const p of photos) {
    const ws = weekStartOf(toLocalDate(p.doneAt, tz));
    groups.set(ws, [...(groups.get(ws) ?? []), p]);
  }

  return (
    <>
      <header className="page-head">
        <div className="page-head-text">
          <div className="kicker">Kỷ niệm · ảnh check-in</div>
          <h1 className="headline">Những lần hai người đã làm tới</h1>
          <p className="sub">Ảnh gửi kèm check-in trong nhóm Telegram, xếp theo tuần.</p>
        </div>
      </header>

      {filterGoals.length > 0 && (
        <nav className="filters" aria-label="Lọc theo mục tiêu">
          <Link className="filter" href="/memories" aria-current={!goalFilter}>
            Tất cả
          </Link>
          {filterGoals.map((g) => (
            <Link key={g.id} className="filter" href={`/memories?goal=${g.id}`} aria-current={g.id === goalFilter}>
              {g.title}
            </Link>
          ))}
        </nav>
      )}

      {photos.length === 0 && <p className="empty">Chưa có ảnh nào. Lần check-in tới, gửi kèm một tấm ảnh trong nhóm Telegram nhé.</p>}

      {[...groups].map(([ws, items]) => (
        <section key={ws} className="week-group" aria-label={`Tuần ${isoWeek(ws)}`}>
          <h2 className="card-title-sm">
            Tuần {isoWeek(ws)} <span className="note" style={{ fontWeight: 500 }}>· {weekRange(ws)}/{ws.slice(0, 4)}</span>
          </h2>
          <div className="photo-grid">
            {items.map((p) => {
              const goal = goalById.get(p.goalId);
              return (
                <figure key={p.id} className="photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/photo/${p.id}`} alt={p.note ?? goal?.title ?? "Ảnh check-in"} loading="lazy" />
                  <figcaption>
                    <span className="chip" data-kind={p.level === "target" ? "project" : "shared"}>
                      {p.level === "target" ? "Mục tiêu" : "Tối thiểu"}
                    </span>
                    <strong>{goal?.title ?? `#${p.goalId}`}</strong>
                    <span>
                      {personName.get(p.personId)} · {dayMonth(toLocalDate(p.doneAt, tz))}
                    </span>
                    {p.note && <span style={{ color: "#4A423B", lineHeight: 1.4 }}>{p.note}</span>}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </section>
      ))}
      {photos.length === PAGE && <p className="note">Đang hiện {PAGE} ảnh mới nhất.</p>}
    </>
  );
}
