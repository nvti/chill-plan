import type { ReactNode } from "react";
import { Nav } from "../_components/nav";
import { requirePerson } from "../_lib/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requirePerson();
  return (
    <div className="shell">
      <Nav personName={me.name} />
      <main className="main">{children}</main>
    </div>
  );
}
