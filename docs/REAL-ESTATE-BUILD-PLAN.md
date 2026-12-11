# Real Estate property-search development plan

Status: development plan for the selected free, visual sample-data direction. Application implementation and live verification are not complete. This document describes the next version, not the current conversation-only application.

## Provider choice

Use **Repliers Preview sample data** as the recommended primary provider. Its official documentation describes free ongoing sample access, listing photographs, standard filters, public display permission and a one-request-per-second sample limit. SimplyRETS remains a documented alternative, not a second required integration.

Sources: [sample-data capabilities and limits](https://help.repliers.com/en/article/accessing-our-sample-data-for-prototyping-purposes-14ddh9z/), [Preview plan](https://repliers.com/plans-and-pricing/), [onboarding](https://docs.repliers.io/reference/getting-started-1).

Label every result experience **Sample properties — not current listings**. Discover available sample areas through provider aggregates before choosing default cities. Do not substitute an unrelated area silently or promise coverage in every requested city. Only show sample for-sale listings matching the selected availability/status filter; sold examples are not current options.

## Core experience

1. Visitor chooses a supported sample area and can refine price, bedrooms, bathrooms and property type by voice or click.
2. Agent calls a server search tool; the returned property cards become the main workspace.
3. Agent briefly highlights two useful matches using returned facts. It does not read the whole list.
4. Visitor opens a property for photographs and details, asks follow-up questions, or compares two or three properties.
5. Visitor builds a temporary shortlist and reviews it. Proposed minimal endpoint is the shortlist; viewing requests/scheduling are not included unless subsequently chosen.

The current repository is `agora-rental-follow-up-demo`, with fictional rental conversation and no tools. Implementing this sales-search journey requires updating the prompt, presentation and recipe terminology together. Repository rename is a separate decision.

## Dynamic UI

Use property cards as the primary dynamic UI. Fixed, trusted views are `results`, `property_detail`, `comparison` and `shortlist`. The model chooses valid listing IDs and view intent; the server supplies actual provider content. No model-generated HTML, invented photos, prices, amenities or addresses.

- Results: photo, price/currency, location, beds/baths, area where supplied, sample label and shortlist action. Visible filter chips make the current search understandable.
- Detail: photo gallery, known property facts, description and back navigation. Unknown fields stay unknown; sanitize provider HTML and validate media URLs.
- Comparison: up to three listings with the same factual columns. Do not generate subjective neighborhood safety, demographic suitability or buyer eligibility judgments.
- Shortlist: current-session selected properties; no account, CRM or durable history.
- Voice dock: visualizer, microphone/end controls and complete current-turn captions labeled You/Agent. Keep transcript history secondary.

One main view at a time on mobile; responsive cards on desktop. No map provider is required for MVP. A map can be added later if it materially improves the search experience.

## Tools and state

Proposed application tools: `search_properties`, `get_property_details`, `show_property_view`, `compare_properties`, `update_shortlist`. These are application contracts, not assumed Repliers endpoint names. Verify endpoint schemas and sample-key behavior before implementation.

Tools execute on the server, return structured results to the model and publish session-scoped RTM UI updates. Browser clicks use shared validated commands and the Clinic-style committed-selection context message. RTM updates do not automatically enter the model's history. Use initial/reconnect recovery reads, not constant polling.

No Redis/database requirement. Use transient session/browser state and bounded process caches for public listing responses. Keep API credentials server-side. Debounce click filters, coalesce searches, reuse current results for comparison and respect the one-RPS provider limit. A single-instance queue can pace local requests; for multi-instance public hosting, choose a shared/provider-supported rate-control mechanism or a single search gateway before claiming account-wide pacing. Do not assume independent process caches enforce a global limit.

Treat listing descriptions as untrusted data. Session/authorization context and allowlisted filters control tools; listing text cannot select arbitrary URLs or grant permissions. Reset clears the shortlist and active session. No live leads, messages or property appointments are created.

## Build milestones

1. **Provider adapter:** configure server-only `REPLIERS_API_KEY`, validate sample access, inspect current listing/search/detail/media schemas and discover supported U.S. sample areas. Add bounded search/result caching and request pacing; honor provider throttling and retry guidance. Do not add a second provider by default.
2. **Tools and session context:** implement the five application tools above with strict schemas, listing-ID validation and scoped session authorization. Keep selection/shortlist transient. Preserve the existing Agora token/start/stop lifecycle; no custom LLM is required merely to execute tools.
3. **Property workspace:** build results/cards, details/gallery, comparison and shortlist from fixed components. Add editable filter chips, empty/loading/error states, back navigation and the voice dock/current-turn captions. Sanitize descriptions and render only provider-backed images.
4. **Synchronization:** publish versioned RTM view/state events after tool execution; connect browser commands to the same handlers and send committed selection context to the model. Test stale responses, rapid filter changes and reconnect without interval polling.
5. **Recipe and verification:** update prompt, public presentation, RECIPE, architecture, AGENTS, env example and all localized READMEs to describe sample for-sale search rather than fictional rentals. Keep internal repository identifiers unless a rename is separately approved. Run repository verification/build and focused adapter/state tests, then inspect desktop/mobile and an actual voice/tool/RTM walkthrough. Clearly separate mocked tests from provider and voice evidence.

Do not broaden this plan into mortgage/eligibility advice, CRM automation, a paid map integration or property appointment scheduling. The proposed initial endpoint is a current-session shortlist. A simulated viewing request remains a later explicit scope decision.

## Acceptance and setup

- Sample key configured through a server-only env setting; verify image rendering and supported areas before selecting defaults.
- Different voice/click filters produce matching results and visible filter chips.
- Detail and comparison use exact returned IDs/data, with correct missing-field and image-failure states.
- No matches suggest supported sample areas without inventing listings.
- Stale/duplicate RTM events do not override the user's newer selection.
- Rate limits and upstream errors produce useful retry feedback; no fabricated fallback property data.
- Shortlist and reset work without persistent accounts/storage.
- Verify mobile/desktop and actual voice/tool/RTM operation separately from mocked tests.

Remaining product choice: confirm shortlist as the endpoint or explicitly add a simulated viewing request. Neither a paid map nor a property-booking integration is needed for the proposed core demo.
