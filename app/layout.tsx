import type { ReactNode } from "react";

export const metadata = { title: "chill-plan", description: "Kế hoạch 2027 của hai vợ chồng" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, padding: "2rem", maxWidth: 720 }}>{children}</body>
    </html>
  );
}
