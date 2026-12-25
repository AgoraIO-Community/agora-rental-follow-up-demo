# Agora Real Estate Follow-Up Assistant

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

> This demo uses Agora Conversational AI v3 (`agora-agents` 3.x, Platform API `https://agents.api.agora.io`). The v2 implementation is kept on the [`v2` branch](https://github.com/AgoraIO-Community/agora-rental-follow-up-demo/tree/v2).

Search sample homes across the Bay Area and NY/NJ by voice or click. Compare homes, save favorites and schedule a simulated tour from two calendars. End the call or select **Save for follow-up**. Choose **Follow-up** to resume in this browser. If the last search had no matches, Riley asks what to change. A completed follow-up replaces the saved search. Reset clears it.

After removing your last favorite or cancelling your last tour, use **Save for follow-up** to update the saved copy. A new call requires at least eleven minutes left on the seven-day snapshot.

## Run locally

From a parent directory, sign in with the Agora CLI and run `agora init my-app --recipe agora-rental-follow-up-demo`, then `cd my-app`. Use `--project <project-id>` to select an existing project. Keep the generated `.env.local` and complete the configuration below.

Use Node 24 and pnpm 9.15.9. Run `pnpm install --frozen-lockfile`, copy `env.local.example` to `.env.local` if absent, then run `pnpm dev`. Visit http://localhost:3000. The 18 fictional homes with generated images and the tour calendar work without a microphone or API key.

The first local install records its start time in `.agora-demo-install-time`. pnpm writes it before dependency resolution. With `npm install`, the install script reads the npm process start time when available. Reinstalling preserves the original value.

For voice set NEXT_PUBLIC_AGORA_APP_ID and NEXT_AGORA_APP_CERTIFICATE on an Agora project with Conversational AI and RTM. Set AGENT_TOOL_SERVER_URL to the same server’s public HTTPS origin, for example from `ngrok http 3000`, then restart. Without the URL Riley offers general guidance only. Set server-only REPLIERS_API_KEY for optional sample searches in the supported cities. Sample coverage may vary. Keep the certificate and key private.

## What to try

Ask “Show three-bedroom South Bay homes under $200,000.” On the follow-up say “Raise my budget to $1,500,000.” Compare the two sample matches and ask for tour times. Confirm, reload and change the viewing. Calls last up to ten minutes.

## Deployment and FAQ

Run `pnpm build` and `pnpm start`. A single local process can use memory. For Vercel or multiple instances, set the server-only `REDIS_URL` and the same Agora certificate on each instance. Set `AGENT_TOOL_SERVER_URL` to the production HTTPS origin in Production. Preview defaults to its own HTTPS deployment URL, which must allow Agora callbacks.

Run `pnpm verify` with credentials configured. The browser stores a signed, readable snapshot for up to seven days. Without a stable certificate a server restart invalidates it. Use only sample data. No real bookings, phone calls or CRM writes occur.

[Recipe and callback CSV](RECIPE.md) · [Architecture](ARCHITECTURE.md) · [MIT License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## Embedded preview

Serve the parent page and demo over HTTPS. Delegate microphone access with `allow="microphone"` on the iframe and permit the demo origin in the parent Permissions Policy. Allow a user gesture before voice starts. End voice before closing the preview. Navigation also requests a best-effort agent stop. If microphone access is blocked, open the demo in a new tab. Browser storage may be partitioned by the embedding site.
