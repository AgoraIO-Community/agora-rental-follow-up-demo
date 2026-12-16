# Real Estate Follow-Up Assistant architecture

LandingPage owns Agora RTC/RTM setup, renewal, teardown and the ten-minute deadline. ConversationComponent owns the guarded audio hooks and transcript. HomeBoard owns the search workspace and serializes browser actions. The browser only requests microphone access after a start action.

The server issues a random browser session key. Invite binds a rotating tool credential to that key and the RTM channel. The invite route registers the HTTP functions in lib/agent-tools.ts when AGENT_TOOL_SERVER_URL is configured. The model receives a compact snapshot built from validated server data. Tool responses continue the same model turn. RTM carries an invalidation without buyer or property data. A focus read also reconciles missed events.

The homes route checks credentials and calls lib/home-session.ts. Mutations validate the revision. Async provider results must still match the revision on completion. Schedule changes run synchronously. Identical immediate retries have no additional effect. A simulated agent calendar is shared across properties within a session. No booking affects another visitor.

End or Save for follow-up creates a signed, readable browser snapshot. Restoring creates a new working copy. The app certificate signs snapshots, with a process-local random fallback for credential-free exploration. Restarting without a stable secret invalidates those saves. Active session state resides in a bounded process map. Browser snapshots are demo data, replayable until expiry. Reset removes the local snapshot and discards the active working session. This is not a production identity or calendar system.

See [the recipe](RECIPE.md) for tool configuration, provider limits and an offline callback campaign example.
