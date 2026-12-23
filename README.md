# Notes

Self-hosted notes and docs: quick private notes, nested docs you can share with
a team or by link, an in-app assistant and an MCP server.

## Getting started

Requires Node 24, pnpm and Docker.

```bash
pnpm install
cp .env.example .env.local   # then edit it
pnpm services:up             # Postgres on 5435, Dragonfly on 6380
pnpm db:migrate
pnpm db:seed                 # first admin, from ADMIN_* in .env.local
pnpm dev:all                 # the app and the backup worker
```

Open <http://localhost:3000>.

## Coder workspace

Where Docker is not available, such as a Coder workspace, use `pnpm dev:coder`.
It runs the app and the backup worker in one terminal with the same restart on
source edits, against a Postgres and Dragonfly that are already running — the
workspace template starts them on 5435 and 6380, the ports
[.env.example](.env.example) expects.

To run this app beside another one in the same workspace, give it a free port
and point the auth URLs at it:

```bash
pnpm dev:coder -p 3001   # with BETTER_AUTH_URL=http://localhost:3001 in .env.local
```

## Verified accounts

Only verified people can use the app. Verification is Better Auth's
`emailVerified`: sign-up emails a link (set `SMTP_HOST`; without it the link is
logged to the server console), Google accounts arrive verified, and admins can
verify or unverify anyone from **Admin > Users** (unverifying signs them out
everywhere and stops their MCP and agent access). Users an admin creates, and
the seeded admin (`pnpm db:seed`), start verified. Migration `0018` verifies
every existing admin; it runs automatically on deploy (`notes-migrate` in
`docker-compose.prod.yml`), or locally with `pnpm db:migrate`. Other existing
accounts without a verified email need an admin (or the emailed link).

## Connect AI clients

Everything the in-app assistant can do (notes, docs, sharing, reminders,
categories, tags, trash, spaces, and web search when it's set up) is also available to
outside agents, through the same server functions and access checks
(`src/lib/workspace-tools.ts`).

- **MCP:** point an MCP client at `<BETTER_AUTH_URL>/api/mcp`. It signs in
  with OAuth (Client ID Metadata Documents, MCP 2026-07-28) and asks for
  `mcp:read`; writes step up to `mcp:write`. Every tool takes an optional
  `space` (see `list_spaces`).
- **API keys:** a client that can't run the OAuth flow sends a personal key
  from Settings > Account in the `x-api-key` header instead. A read-only key
  gets `mcp:read` alone, so write tools refuse it. Keys reach the MCP tools
  only, never the account endpoints.
- **Agent Auth:** agents discover `/.well-known/agent-configuration`, register
  with their own key and ask for capabilities (the same tools). The user
  approves on `/device/capabilities` with the code the agent shows.

Apps and agents are listed, and can be disconnected, in Settings > Account >
Apps and agents; keys sit under API keys on the same page. Apply the `agent_*` tables with `pnpm db:migrate`.

## Deploy

[docker-compose.prod.yml](docker-compose.prod.yml) runs the whole stack from one
published image, `ghcr.io/amnifi/notes`. The image holds no settings; your
address and everything else come from `.env`:

```bash
cp .env.production.example .env   # then fill it in; the comments explain each value
docker compose -f docker-compose.prod.yml up -d
```

Set `IMAGE_TAG` in `.env` to pin a version, or to `beta` for the next one. Add
`--build` to build the image from this repository instead, which other
processors than amd64 need.

The app listens on `127.0.0.1:3000`; put a reverse proxy with HTTPS in front of
it. Sign-in limits are counted per caller address, taken from the proxy's
`X-Forwarded-For`; behind Cloudflare, or more than one proxy, set
`CLIENT_IP_HEADER` or `TRUSTED_PROXIES` as
[.env.production.example](.env.production.example) describes. The app connects
to Postgres as `notes_app`, a role that can only read and write rows. AI and
web search addresses people enter themselves must be public; list internal
ones, such as an Ollama server, in `INTERNAL_HOSTS`.

A Drizzle Gateway database console listens on `127.0.0.1:4983`. It has full
access to the database, so don't expose it to the internet.

## Releases

Every pull request runs [CI](.github/workflows/ci.yml). Merging one runs the
[Release](.github/workflows/release.yml) workflow, unless only documentation
changed:

| Branch | Release | Image tags |
| --- | --- | --- |
| `main` | `vX.Y.Z`, production | `X.Y.Z`, `latest` |
| `development` | `vX.Y.Z-beta.N`, a pre-release | `X.Y.Z-beta.N`, `beta` |

It runs the checks, pushes `ghcr.io/<owner>/notes`, tags the commit and, when
deploying is on, calls the host's deploy webhook. A `feat:` commit raises the
minor version, anything else the patch. Once a version has betas, the next
release from `main` finishes that version. For a major version, run the
workflow by hand and choose it.

Images are signed with the workflow and branch that built them. To check that
one is a production release before running it:

```sh
gh attestation verify oci://ghcr.io/amnifi/notes:latest --repo amnifi/notes \
  --signer-workflow amnifi/notes/.github/workflows/release.yml --source-ref refs/heads/main
```

The image is for linux/amd64 and holds no settings. Deploying is off unless you
set these in the repository settings:

| Name | Kind | Value |
| --- | --- | --- |
| `DEPLOY`, `DEPLOY_BETA` | variables | `true` to deploy after a release, or after a beta |
| `DEPLOY_WEBHOOK_URL` | secret of the `production` and `beta` environments | the webhook to call |

## Security

See [SECURITY.md](SECURITY.md) to report a vulnerability. Third-party source in
this repository is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

Copyright (C) 2026 Venkadachalam Kaliyappan. Licensed under the
[GNU Affero General Public License v3.0 only](LICENSE). If you run a modified
version for other people over a network, you must offer them its source.
Third-party source keeps its own licence.

The licence does not cover the Amnifi name and logos: use your own for a
modified version you distribute or host.
