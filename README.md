# Agora Real Estate Follow-Up Assistant

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

Search sample homes for sale across the Bay Area and NY/NJ by voice or click. Compare homes, save favorites and schedule a simulated tour from two calendars. End the call or select **Save for follow-up**. Choose **Follow-up** to resume in this browser. If the last search had no matches, Riley asks what to change. A completed follow-up replaces the saved search. Reset clears it.

After removing your last favorite or cancelling your last tour, use **Save for follow-up** to update the saved copy. A new call requires at least eleven minutes left on the seven-day snapshot.

## Run locally

Use Node.js 24 and pnpm 9.15.9. Sign in to Agora CLI, then run these commands from a parent directory. To reuse a specific project, append `--project <project-id>` to the first command. Without a selection, the CLI can create a project if none exists.

```bash
agora init my-app --recipe agora-rental-follow-up-demo
cd my-app
pnpm install --frozen-lockfile
pnpm run doctor
pnpm run dev
```

Keep the CLI-generated `.env.local`. In a source checkout or npm-generated app, copy `env.local.example` only if `.env.local` is absent and fill in the two voice settings below before running doctor. Run doctor from the app directory. It checks Node 24, pnpm, the example file and both settings in the environment or `.env.local`. It does not validate credentials or callback access.

For click-only use, run `pnpm run dev` after installation and visit http://localhost:3000. The built-in catalog contains 18 fictional homes for sale (12 Bay Area, 3 New York City and 3 New Jersey). The cards and simulated tours work even when missing voice credentials prevent doctor from passing.

The first local install records its start time in `.agora-demo-install-time`. pnpm writes it before dependency resolution. With `npm install`, the install script reads the npm process start time when available. Reinstalling preserves the original value.

For voice set NEXT_PUBLIC_AGORA_APP_ID and NEXT_AGORA_APP_CERTIFICATE on an Agora project with RTC, Signaling (RTM) and Conversational AI. Set AGENT_TOOL_SERVER_URL to the same server’s public HTTPS origin, for example from `ngrok http 3000`, then restart. Without the URL Riley offers general guidance only. Set server-only REPLIERS_API_KEY for optional sample searches in the supported cities. Sample coverage may vary. Keep the certificate and key private.

## What to try

Ask “Show three-bedroom South Bay homes under $200,000.” On the follow-up say “Raise my budget to $1,500,000.” Compare the two sample matches and ask for tour times. Confirm, reload and change the viewing. Calls last up to ten minutes.

## Deployment and FAQ

Run `pnpm build` and `pnpm start`. A single local process can use memory. For Vercel or multiple instances, set the server-only `REDIS_URL` and the same Agora certificate on each instance. Set `AGENT_TOOL_SERVER_URL` to the production HTTPS origin in Production. Preview defaults to its own HTTPS deployment URL, which must allow Agora callbacks.

Run `pnpm verify` with credentials configured. The browser stores a signed, readable snapshot for up to seven days. Without a stable certificate a server restart invalidates it. Use only sample data. No real bookings, phone calls or CRM writes occur.

[Recipe and callback CSV](RECIPE.md) · [Architecture](ARCHITECTURE.md) · [MIT License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## Embedded preview

Serve the parent page and demo over HTTPS. Delegate microphone access with `allow="microphone"` on the iframe and permit the demo origin in the parent Permissions Policy. Allow a user gesture before voice starts. End voice before closing the preview. Navigation also requests a best-effort agent stop. If microphone access is blocked, open the demo in a new tab. Browser storage may be partitioned by the embedding site.
