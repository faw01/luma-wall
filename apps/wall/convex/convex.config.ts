// Typed deployment environment variables.
//
// Declaring them here is what puts them on the `env` object exported from
// `./_generated/server`, so Convex functions read `env.WALL_VIEW_TOKEN` instead
// of `process.env.WALL_VIEW_TOKEN` and a typo fails the build rather than
// silently reading undefined at 2am during the event.
//
// Declaring a name does NOT set its value. Set those separately:
//   npx convex env set WALL_VIEW_TOKEN "$(openssl rand -hex 32)"
//   npx convex env set LUMA_WEBHOOK_SECRET whsec_...
//
// CONVEX_SITE_URL and CONVEX_CLOUD_URL are platform-provided and already on
// `env`; redeclaring them here breaks the deploy.
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    // Gmail credit delivery. Off unless CREDIT_EMAIL_ENABLED is exactly "true",
    // matching apps/wall/server/config.ts.
    CREDIT_EMAIL_ENABLED: v.optional(v.string()),
    CREDIT_REDEEM_URL: v.optional(v.string()),
    EVENT_NAME: v.optional(v.string()),
    GMAIL_APP_PASSWORD: v.optional(v.string()),
    GMAIL_USER: v.optional(v.string()),

    // Optional so the deployment still pushes before the webhook is wired.
    // http.ts answers 503 "Webhook disabled" while it is unset or still the
    // .env.example placeholder, matching the Next.js route it replaces.
    LUMA_WEBHOOK_SECRET: v.optional(v.string()),
    // Required. The wall browser talks to Convex directly, so this shared
    // secret is the only thing standing between the public internet and the
    // board query. board.ts fails closed if it is empty.
    WALL_VIEW_TOKEN: v.string(),
  },
});

export default app;
