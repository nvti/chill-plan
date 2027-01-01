"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

/** The goal named in `?goal=`, or the first one. */
function useSelectedGoal(ids: number[]): number | undefined {
  const id = Number(useSearchParams().get("goal"));
  return ids.includes(id) ? id : ids[0];
}

/** Selects a goal by changing only the URL: every detail is already on the page, so no server request is needed. */
export function GoalLink({ id, ids, href, children }: { id: number; ids: number[]; href: string; children: ReactNode }) {
  const selected = useSelectedGoal(ids);
  return (
    <Link
      href={href}
      prefetch={false}
      scroll={false}
      className="goal-card"
      aria-current={id === selected}
      onNavigate={(e) => {
        e.preventDefault();
        if (id !== selected) window.history.pushState(null, "", href);
      }}
    >
      {children}
    </Link>
  );
}

/** Shows the server-rendered detail of the selected goal. */
export function SelectedGoal({ details }: { details: { id: number; node: ReactNode }[] }) {
  const selected = useSelectedGoal(details.map((d) => d.id));
  return details.find((d) => d.id === selected)?.node;
}
