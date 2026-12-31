# Real Estate Follow-Up Assistant architecture

LandingPage owns Agora RTC/RTM setup, renewal, teardown and the ten-minute deadline. ConversationComponent owns the guarded audio hooks and transcript. HomeBoard owns the search workspace and serializes browser actions. The browser only requests microphone access after a start action.

The server issues a random browser session key. Invite binds a rotating tool credential to that key and the RTM channel. The invite route registers the HTTP functions in lib/agent-tools.ts when AGENT_TOOL_SERVER_URL is configured. The model receives a compact snapshot built from validated server data. Tool responses continue the same model turn. RTM carries an invalidation without buyer or property data. A focus read also reconciles missed events.

For searches, details, comparisons and tour options, the model receives a plain `spokenSummary` alongside structured data. Pending confirmations keep their separate recap and consent checks. The managed model sends its response directly to MiniMax. Assistant caption formatting happens after speech generation and does not rewrite consent evidence or the synthesis input.

The homes route checks credentials and calls lib/home-session.ts. Mutations validate the revision. Async provider results must still match the revision on completion. Schedule changes run synchronously. Identical immediate retries have no additional effect. A simulated agent calendar is shared across properties within a session. No booking affects another visitor.

End or Save for follow-up creates a signed, readable browser snapshot. Restoring creates a new working copy. The app certificate signs snapshots, with a process-local random fallback for credential-free exploration. Restarting without a stable secret invalidates those saves. Browser snapshots are demo data, replayable until expiry. Reset removes the local snapshot and discards the active working session.

With REDIS_URL, both routes share expiring sessions under `{rental-follow-up:<environment>:v1}:`. An atomic compare-and-set checks the entire session, including authorization and consent changes that leave the board revision unchanged. A conflicting operation reloads the record and revalidates its inputs before retrying. Both stores cap sessions at 500. A local process can use memory. Vercel requires Redis and a stable certificate. The optional provider uses a shared per-key rate limit and process-local response caches.

The browser keeps unsubmitted filter edits across board refreshes. Quick city searches use the edited price and bedroom count. A failed search can retry its original inputs after the provider cooldown. The server exposes the first comparison choice and pending viewing through ReadBoard. These temporary choices expire on navigation and are excluded from saved searches.

BookViewing, ChangeViewing and CancelViewing prepare a draft. ChangeViewing takes the receipt, new slot and revision. The server resolves the home from the receipt. After a separate yes, ConfirmViewing takes no arguments and uses the active draft and revision.

The browser checks the spoken recap against the current address, action, date, local start time and zone. It reports classifications and a reply ID without sending transcript text to the homes endpoint. A correction revokes approval immediately. Only updates to that same reply can restore it. The server requires a matching recap and affirmative reply on the same channel and revision. The recap expires after one minute and the reply authorizes one matching write for up to fifteen seconds. Changing the selection, reconnecting or ending the call clears consent. The on-screen confirmation button remains available when speech is ambiguous.

Each property time zone advances its calendar independently once every original slot has passed. The server retains a shared check for reserved instants across all properties. Older snapshots use their original session date until each calendar rolls forward.

Active sessions expire after one hour of inactivity. Binding a call, reading the board and completing an action renew that hour within the original seven-day lifetime. Starting a call requires eleven minutes remaining to allow ten minutes of conversation and one minute for saving.

See [the recipe](RECIPE.md) for tool configuration, provider limits and an offline callback campaign example.
