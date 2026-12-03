# Convey 0.25.1 — required driver updates

- Driver app automatically checks for newer numbered releases on launch, foreground return, reconnect, modal close and once a minute while open.
- Required update dialog blocks ordinary interaction and cannot be dismissed with Escape. Check for updates reloads the latest app while keeping IndexedDB records.
- Prompt waits for saved operations, Dispatch imports, forms, scanners, Settings edits and unsaved batch building. It never reloads an unsaved form automatically.
- Offline or failed checks do not lock the driver out. A visible update dialog releases when the phone goes offline and returns on reconnection. Older/stale version metadata never forces a downgrade.
- Existing older installations need one normal update to receive this new checking behavior; code already running on a phone cannot be changed remotely.
- Dispatch now labels saved pairings Live or Test explicitly, including its header. Switching remains selection of a saved Live pairing, or connecting a new Live pairing through Settings.

Validation: 150 app tests pass, including deferred prompts, single-prompt behavior, connection failure recovery and numerical version comparison. Browser verified required prompt, Escape protection and update reload on isolated future-version fixture.
