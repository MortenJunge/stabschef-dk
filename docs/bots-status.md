# Bot status

`GET /api/bots/status` returns every figure on `/bots/`, in allowlist order. A name with no KV record is `sleeping`, with text `Ingen rapport endnu` and `updatedAt: null`. The list does not invent a timestamp.

`POST /api/bots/status` stores one line. The Pages secret is `BOTS_STATUS_KEY`.

Viewing `/bots/` and `GET /api/bots/status` requires a session created with the separate Pages secret `BOTS_VIEW_PASSWORD`. This does not affect status POSTs.

```bash
curl -X POST https://www.stabschef.dk/api/bots/status -H "Authorization: Bearer $BOTS_STATUS_KEY" -H 'Content-Type: application/json' -d '{"name":"Stabschef.dk","status":"working","text":"Jeg deployer."}'
```

## Statuses

`working`, `sleeping`, `idle`, `error`.

## Text

Danish, first person, at most 80 characters, no secrets. Tags are stripped. A line that is too long, or that looks like a token, id, or mailbox, is rejected.

## Names

A post must use one of the allowlisted names exactly. The list is `NAMES` in `js/bots.js`.

"Cursor" is filled from open `cursor/*` pull requests when `GITHUB_BOTS_READ_TOKEN` is set. The repositories to watch come from the Pages variable `CURSOR_REPOS` (comma-separated `owner/repo`). If the token or the variable is missing, or GitHub returns an error, Cursor is shown sleeping and the rest of the board still loads.
