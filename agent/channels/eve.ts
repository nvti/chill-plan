import { eveChannel } from "eve/channels/eve";
import { localDev, vercelOidc } from "eve/channels/auth";

// HTTP API: eve's terminal UI locally, and this Vercel project's own OIDC
// identity in production. The web UI will add its own authenticator later.
export default eveChannel({
  auth: [vercelOidc(), localDev()],
});
