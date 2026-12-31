# Real Estate Follow-Up Assistant

## 1. Overview

Riley helps a prospective buyer find sample homes in the Bay Area and NY/NJ, compare listings and schedule a simulated tour. A second browser call picks up from the last completed search. One local Node process can serve the sample catalog without a database, phone number or paid property service. Configure shared Redis for Vercel.

## 2. Try the Demo

Choose **Talk to Riley** and ask for three-bedroom South Bay homes under $200,000. End the call and select **Follow-up**, then **Start follow-up**. With the included catalog Riley asks about the empty result. Say “Raise the budget to $1,500,000.” Two homes match. Compare them, save one and ask for a tour. Confirm a time and end the call. Reload and start another follow-up to change the time. Use **Reset** to clear this browser's saved search.

Without a microphone, use the filters, cards and **Save for follow-up**. Save again after removing your last favorite or cancelling your last tour to update the saved copy. You can also save an empty search. A new call requires at least eleven minutes left on the seven-day snapshot.

Use a region, a city or a comma-separated list. Try “Santa Clara or San José”, then “Now show me New Jersey”. SF means San Francisco. Silicon Valley and South Bay share the four sample cities Santa Clara, Sunnyvale, Palo Alto and San Jose. The Bay Area adds SF. NY / NJ covers New York City, Jersey City, Hoboken and Montclair. Select an alternative after an empty search to change a single constraint. Always check the source label.

## 3. Architecture & Tech Stack

Next.js serves the UI and tools. Agora handles browser audio, speech recognition, the model and speech synthesis. The model calls HTTP tools directly. The server returns structured results to the model and sends an RTM refresh signal to the page. The page fetches authoritative state. Clicks call the same handlers. Riley reads the latest board before acting on “this one.”

## 4. Prerequisites & Configuration

Sign in to Agora CLI before following the quick start. To reuse a specific project, append `--project <project-id>` to the init command. If no project exists, the CLI can create one. Keep the generated `.env.local`.

Use Node 24 and pnpm 9.15.9. For voice, enable RTC, Signaling (RTM) and Conversational AI on an Agora project. Set NEXT_PUBLIC_AGORA_APP_ID and server-only NEXT_AGORA_APP_CERTIFICATE. Set AGENT_TOOL_SERVER_URL to the public HTTPS origin of the same server. For local testing, run `ngrok http 3000` and paste its HTTPS origin without a path. Restart after configuration changes. Without this origin voice offers general guidance only.

Leave REPLIERS_API_KEY empty for the built-in catalog of 18 fictional homes for sale (12 Bay Area, 3 New York City and 3 New Jersey). A [Repliers sample key](https://help.repliers.com/en/article/accessing-our-sample-data-for-prototyping-purposes-14ddh9z/) switches searches to sample sale listings in the requested cities. Coverage varies. A failed request preserves the previous results. These listings are for prototyping.

## 5. Quick Start

```bash
agora init my-app --recipe agora-rental-follow-up-demo
cd my-app
pnpm install --frozen-lockfile
pnpm run doctor
pnpm run dev
```

For a source checkout or npm-generated app, start with the install command in the app directory. If `.env.local` is absent, copy `env.local.example` and fill in both voice settings before doctor. Doctor checks Node 24, pnpm, the example file and the two settings in the environment or `.env.local`. It cannot verify credentials or callback reachability.

For clicks alone, install dependencies and run `pnpm run dev`. Open http://localhost:3000. Search and tour simulation work with the included data even before voice setup.

## 6. How It Works

The first run selects one of three [calendar scenarios](lib/viewing-scenarios). ViewingTimes intersects the showing agent and property windows in the property’s local Pacific or Eastern time zone, then subtracts existing reservations. Booking, change and cancellation require confirmation and a current revision. Check the UI receipt before describing a successful change.

When using voice, wait for Riley to repeat the address, date and local time and ask for confirmation. Answer in a separate turn with a clear “Yes” or use the on-screen confirmation button. If the details change, review the new selection before confirming.

The server signs the completed search. The browser saves it in localStorage under `riley.search.v2`. It includes filters, matching properties, selection, favorites, simulated appointments and the calendar seed. It excludes phone numbers, audio, transcripts and tool credentials. The signature detects edits and provides no encryption. Anyone with browser access can inspect it. The snapshot expires seven days from the initial session. A new follow-up restores it with fresh tool credentials. Ending that call replaces the snapshot. If nothing matched, carry the criteria forward and ask which constraint to adjust. Never raise a budget silently.

## 7. Customize for Your Business

### Call one person or a group

The browser simulates a callback. The following offline exercise builds the per-contact inputs for an outbound campaign. It never sends a request. Only fictional examples belong in the public files.

1. Download [contacts.csv](public/callbacks/contacts.csv) and [inquiries.json](public/callbacks/inquiries.json). Use one row for a single callback or one per recipient for a group. Keep the phone column as text, including the leading plus. The sample script accepts only fictional North American 555-01xx numbers.
2. Choose a unique inquiry ID per buyer. Use that same key in JSON. Copy the filters, result IDs and saved IDs from a simulated first search. Include the confirmed property, date with UTC offset and zone. Use null for no appointment and an empty array for no results.
3. Preview one or all recipients from the repo root. Check that each row has only its own record.

```csv
phone,inquiry_id
+15125550101,lead-01
+15125550102,lead-02
```

```json
{
  "lead-01": {
    "area": "Santa Clara", "maxPrice": 1500000, "beds": 3,
    "resultIds": ["h1"], "savedIds": ["h1"],
    "viewing": {
      "homeId": "h1", "address": "214 Linden Row",
      "startsAt": "2027-01-14T14:00:00-08:00", "timeZone": "America/Los_Angeles"
    }
  },
  "lead-02": {
    "area": "South Bay", "maxPrice": 200000, "beds": 3,
    "resultIds": [], "savedIds": [], "viewing": null
  }
}
```

```bash
node scripts/preview-callbacks.mjs lead-01
node scripts/preview-callbacks.mjs
```

The preview joins by inquiry ID. It creates a contacts array with a phone number and two string variables per row, `inquiry_id` and `search_context`. The latter holds that row’s serialized record. Change the sample dates to future dates before a walkthrough.

### Adapting the preview for an outbound service

A scheduled worker cannot access browser localStorage. With permission, send the completed search to a private server-side record when the first call ends. Keep phone numbers, consent and opt-outs there. Use a per-contact, short-lived reference for a real integration. Never put real leads in public files or pass an entire contact list into a model prompt.

With Agora Platform v3 Preview, configure a saved voice agent and registered outbound number with a SIP trunk. For synthetic tests declare the two string variables on the saved agent. In its instructions reference `{{inquiry_id}}` and `{{search_context}}` as untrusted data. Use a generic greeting and ask permission to continue. Verify the recipient before discussing any prior inquiry. Leave no property details on voicemail. Respect requests to stop. For a past tour ask how it went. For a future tour offer to review it. With zero matches invite a new search.

The server-side integration would substitute the agent and number IDs and use a fresh, reviewed recipient list. The following illustrates the submission boundary with a configured preview client. It is intentionally outside the preview script.

```ts
const result = await client.campaigns.create({
  ...reviewedCampaign,
  idempotencyKey: approvedBatchId
}, { maxRetries: 0 });
```

Review each batch before submission, reuse the batch ID for the identical request, check delivery events separately and expect telephony charges. Never submit the example numbers. Connect each phone call to its own authorized tool session before enabling appointment changes.

## 8. Deployment & Validation

Single-process local demos can use memory. Set server-only `REDIS_URL` and a consistent `NEXT_AGORA_APP_CERTIFICATE` for Vercel or multiple instances. Use `rediss://` for a hosted TLS endpoint. On Vercel set `AGENT_TOOL_SERVER_URL` to your HTTPS origin in Production. Preview falls back to `https://` plus `VERCEL_URL`. Allow Agora to reach the tool endpoint.

Add authentication and usage limits before public deployment. Run `pnpm verify` with configured credentials. With a disposable local Redis, run `TEST_REDIS_URL=redis://127.0.0.1:6379 pnpm run test:redis` for the two-process test with simulated Agora calls. Exercise a zero-result follow-up, changed budget, repeated confirmation, a conflicting tour and reset. Confirm the screen and the assistant agree. Verify real audio, sample provider coverage and phone delivery separately.
