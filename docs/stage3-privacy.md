# Stage 3 — location retirement
The updated app makes no geolocation permission requests or captures. The server blocks location submissions and discards legacy sport route data before storage. Previously measured numerical distances, times, sessions, and other journal data remain. Existing finalized competition snapshots are unchanged; live boards credit eligible activities without approval.

## Deployment and historical cleanup
1. Test the release on staging and verify the full CI workflow. Stop old app writers before cleanup.
2. Take a verified, access-restricted database backup outside the repository. Never publish coordinates or credentials. Retain the backup only in accordance with the owner's retention policy.
3. With the normal deployment database environment, run `node src/purge-location-cli.js` (dry run; prints counts only).
4. After confirming the backup, run `node src/purge-location-cli.js --backup-confirmed`. The transaction removes location evidence and historical route coordinates while preserving numerical distance, activity timing, and other fields. It refreshes record digests. The old schema columns remain empty for compatibility.
5. Run the dry run again: all counts should be zero. Restart with the new app. Verify that fresh gym and sport sessions make no location requests and that journal entries, distances, and live competition totals are still available.
6. Reload/upgrade the PWA on each device. The updated sport cache is sanitized on account access. Old offline devices and previously exported backups are not remotely erased by this migration.

The cleanup is deliberately not automatic on database initialization. It must not be executed against production without the verified backup and maintenance steps above.
