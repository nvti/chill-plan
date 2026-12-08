"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FundIcon, LogoIcon, MemoriesIcon, PlanIcon, ReviewIcon } from "./icons";

const LINKS = [
  { href: "/", label: "Review", icon: <ReviewIcon /> },
  { href: "/plan", label: "Kế hoạch", icon: <PlanIcon /> },
  { href: "/fund", label: "Quỹ thưởng", icon: <FundIcon /> },
  { href: "/memories", label: "Kỷ niệm", icon: <MemoriesIcon /> },
];

export function Nav({ personName }: { personName: string }) {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Điều hướng chính">
      <Link href="/" className="brand">
        <span className="brand-mark">
          <LogoIcon />
        </span>
        chill-plan
      </Link>
      <div className="nav-links">
        {LINKS.map((l) => {
          const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
          return (
            <Link key={l.href} href={l.href} className="nav-link" aria-current={active ? "page" : undefined}>
              {l.icon}
              {l.label}
            </Link>
          );
        })}
      </div>
      <div className="nav-foot">
        <div className="nav-note">
          <strong>Hằng ngày</strong>
          Check-in, nhắc lịch và điểm tuần vẫn ở nhóm Telegram.
        </div>
        <form action="/logout" method="post" className="nav-user">
          <span>{personName}</span>
          <button type="submit" className="link-button">
            Đăng xuất
          </button>
        </form>
      </div>
    </nav>
  );
}
