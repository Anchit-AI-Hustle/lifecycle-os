# Personal-agent scheduler integration

The existing `lifecycle-os-cron` Worker dispatches the Times personal-agent due queue through a Cloudflare service binding named `PERSONAL_AGENTS`, targeting the `times-personal-assistants` Worker.

- Cron schedule: `30 * * * *` (hourly at minute 30 UTC).
- Each invocation calls `PERSONAL_AGENTS.fetch('https://personal-agents.internal/internal/run-due', { method: 'POST' })`.
- The target Worker has no public route for `/internal/run-due`; it is intended to be called through the service binding.
- The existing catalogue task remains dispatched at 18:30 UTC.
- The existing staggered article watcher remains dispatched at 01:30, 03:30, 05:30, 07:30, 09:30, 11:30 and 13:30 UTC.
- This reuses the existing account Cron slot and does not add a new paid service or Cron trigger.

The integration does not write to Lifecycle OS customer workspaces. Personal-agent data and briefings are stored in the ET_NEWS D1 database by the target Worker.

The service binding must be retained in future deployments:
```json
{ "type": "service", "name": "PERSONAL_AGENTS", "service": "times-personal-assistants" }
```

The hourly schedule is intentionally coarse. A user's briefing can be delivered on the next :30 UTC run, so delivery may be up to 30 minutes after the requested local time.
