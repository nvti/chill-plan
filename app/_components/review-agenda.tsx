"use client";

import { useState } from "react";
import { CheckIcon } from "./icons";

export type AgendaItem = { title: string; hint: string };

/** The meeting checklist. Ticks only live in this tab: the meeting is short. */
export function ReviewAgenda({ title, items }: { title: string; items: AgendaItem[] }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  const toggle = (i: number) =>
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  return (
    <section aria-label="Buổi review" className="card card-tint" style={{ padding: 20, gap: 10 }}>
      <h2 className="card-title-sm">{title}</h2>
      {items.map((a, i) => (
        <button key={a.title} type="button" className="agenda-item" aria-pressed={done.has(i)} onClick={() => toggle(i)}>
          <span className="check">{done.has(i) && <CheckIcon />}</span>
          <span>
            <span className="agenda-title">{a.title}</span>
            <span className="note">{a.hint}</span>
          </span>
        </button>
      ))}
    </section>
  );
}
