# Convey 0.25.0 — simpler Dispatch

- Three large, permanent bottom tabs: New, Complete and Settings.
- New: bright Add Delivery action, distinct Single / Batch / Add to Existing Batch choices, then a prominent Scan Ticket choice and quieter manual entry fallback. Draft review retains edits, route tools and retries.
- Complete: per-driver local archive of Dispatch-created deliveries, filtered by Seattle completion date. Records survive later driver snapshots; driver-created and other pairings’ orders are not copied into this archive. Previously discarded history cannot be recovered. Current and future records are retained on this counter phone.
- Settings: three-step driver pairing tutorial with Next, Back and Cancel, saved driver selection/rename, screen wake control, Maps choice, cleared-order recovery, update check and management link.
- Large controls and type, little permanent instructional copy. Driver schedule confirmation remains before sending.
- Clear orders accepts unfinished stale entries, not only completed statuses. Old entries are preselected; current out-for-delivery work is protected. Clearing changes only this counter’s view, with recovery in Settings. It does not cancel a queued delivery or erase driver history. Older rejected command messages no longer dominate the working screen.
- Existing-batch additions use encrypted Dispatch transport and require the updated driver capability. The driver checks ownership, originating order IDs, current shift, 12-stop limit and departure state before accepting. Duplicate sends are idempotent. New orders retain the batch’s color and append after existing stops, subject to scheduled priorities.
- Driver catering entry reminds drivers to write food label cards using the note cards in the cupboard.

## Validation

147 automated frontend tests pass, including retained per-driver history, Seattle dates, stale detection, existing-batch appends, encrypted round-trip, retry idempotence and rejected started/foreign/oversized batches.
Browser checks use fictional local orders: 390×844 layout, delivery type and scan/manual choices, manual draft review/send, existing batch chooser, stale-order clearing, date-filtered completed history, and pairing tutorial navigation.
No reminder/scanner backend deployment is required for this release.
