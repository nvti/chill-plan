import { redirect } from "next/navigation";
import { ArrowOutIcon, LogoIcon } from "../_components/icons";
import { currentPerson } from "../_lib/session";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (await currentPerson()) redirect("/");
  const { expired } = await searchParams;
  const bot = process.env.TELEGRAM_BOT_USERNAME;
  return (
    <div className="login">
      <section className="login-hero">
        <div className="brand">
          <span className="brand-mark" style={{ width: 40, height: 40, borderRadius: 12 }}>
            <LogoIcon size={22} />
          </span>
          chill-plan
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <h1 className="login-title">
            Hai người.
            <br />
            Một kế hoạch.
            <br />
            <span>Cùng nhau làm tới.</span>
          </h1>
          <p className="login-lede">Nơi hai người cùng lập kế hoạch và review theo tuần, tháng, quý. Việc hằng ngày vẫn ở nhóm Telegram.</p>
        </div>
        <div />
      </section>
      <section className="login-panel">
        <div className="login-box">
          {expired && (
            <div role="alert" className="alert">
              Link này đã hết hạn hoặc đã dùng rồi. Gõ <strong>/web</strong> lần nữa để lấy link mới.
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h2 style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.02em" }}>Vào bằng Telegram</h2>
            <p className="sub" style={{ lineHeight: 1.5 }}>Không cần mật khẩu. Bot gửi cho bạn một link riêng.</p>
          </div>
          <ol className="login-steps">
            <li>
              <span className="step-no">1</span>
              <div className="step-text">
                <strong>Mở nhóm của hai bạn</strong>
                <span>Hoặc nhắn riêng cho bot</span>
              </div>
            </li>
            <li>
              <span className="step-no">2</span>
              <div className="step-text">
                <strong>Gõ lệnh</strong>
                <code className="command">/web</code>
              </div>
            </li>
            <li>
              <span className="step-no">3</span>
              <div className="step-text">
                <strong>Bấm link bot gửi</strong>
                <span>Link dùng một lần, hết hạn sau 15 phút. Đăng nhập được nhớ 30 ngày.</span>
              </div>
            </li>
          </ol>
          {bot && (
            <a className="primary" href={`https://t.me/${bot}`}>
              Mở Telegram
              <ArrowOutIcon />
            </a>
          )}
        </div>
      </section>
    </div>
  );
}
