# Countersign

A web app for online shops. Five agents watch the stock, prices, refund requests, orders and product
pages. What fits your limits they can do alone. Everything else comes to you as a slip to sign.

![Home](docs/home.webp)

## Tech stack

**Frontend**, in `frontend/`

<table>
  <tr>
    <td align="center" valign="top" width="110"><a href="https://nextjs.org"><img src="docs/logos/nextjs.svg" width="56" height="56" alt="" /></a><br /><b>Next.js</b><br />16</td>
    <td align="center" valign="top" width="110"><a href="https://react.dev"><img src="docs/logos/react.svg" width="56" height="56" alt="" /></a><br /><b>React</b><br />19</td>
    <td align="center" valign="top" width="110"><a href="https://www.typescriptlang.org"><img src="docs/logos/typescript.svg" width="56" height="56" alt="" /></a><br /><b>TypeScript</b><br />5</td>
    <td align="center" valign="top" width="110"><a href="https://tanstack.com/query"><img src="docs/logos/tanstack-query.svg" width="56" height="56" alt="" /></a><br /><b>TanStack Query</b><br />5</td>
    <td align="center" valign="top" width="110"><a href="https://ui.shadcn.com"><img src="docs/logos/shadcn-ui.svg" width="56" height="56" alt="" /></a><br /><b>shadcn/ui</b><br />components</td>
    <td align="center" valign="top" width="110"><a href="https://tailwindcss.com"><img src="docs/logos/tailwind-css.svg" width="56" height="56" alt="" /></a><br /><b>Tailwind CSS</b><br />4</td>
    <td align="center" valign="top" width="110"><a href="https://recharts.org"><img src="docs/logos/recharts.svg" width="56" height="56" alt="" /></a><br /><b>Recharts</b><br />3</td>
  </tr>
</table>

**Backend**, in `backend/`

<table>
  <tr>
    <td align="center" valign="top" width="110"><a href="https://www.rust-lang.org"><img src="docs/logos/rust.svg" width="56" height="56" alt="" /></a><br /><b>Rust</b><br />2024 edition</td>
    <td align="center" valign="top" width="110"><a href="https://github.com/tokio-rs/axum"><img src="docs/logos/axum.svg" width="56" height="56" alt="" /></a><br /><b>Axum</b><br />0.8</td>
    <td align="center" valign="top" width="110"><a href="https://www.sea-ql.org/SeaORM/"><img src="docs/logos/seaorm.svg" width="56" height="56" alt="" /></a><br /><b>SeaORM</b><br />2</td>
    <td align="center" valign="top" width="110"><a href="https://www.postgresql.org"><img src="docs/logos/postgresql.svg" width="56" height="56" alt="" /></a><br /><b>PostgreSQL</b><br />17</td>
    <td align="center" valign="top" width="110"><a href="https://www.docker.com"><img src="docs/logos/docker.svg" width="56" height="56" alt="" /></a><br /><b>Docker</b><br />Compose</td>
  </tr>
</table>

## Run it

You need Docker.

```sh
cp .env.example .env    # then set POSTGRES_PASSWORD and DEMO_PASSWORD
docker compose up --build -d
```

Open <http://localhost:3100>. Sign in with `demo@countersign.test` and the `DEMO_PASSWORD` from
`.env`, or open your own store. The sample store has three more people with the same password, one
for each role: `mika@fernway.test` (admin), `jo@fernway.test` (approver), `lee@fernway.test` (viewer).

### Work on the code

```sh
docker compose up -d db

cd backend                                  # http://127.0.0.1:8090
set -a; . ../.env; set +a
export DATABASE_URL="postgres://$POSTGRES_USER:$POSTGRES_PASSWORD@127.0.0.1:$DB_PORT/$POSTGRES_DB"
cargo run

cd frontend && npm install && npm run dev -- -p 3100
```

The database tables are made on the first start (`backend/src/migrations`).

### Checks

```sh
cd backend && cargo test
cd frontend && npm run lint && npm run build
API=http://127.0.0.1:8090 python3 scripts/check_api.py    # 177 checks against a running server
```

`check_api.py` signs up new people and opens new stores, so run it against a spare database.

## What is inside

- **Home**: sales against the goal, the slips that can't wait, and what each agent did hour by hour
- **Approvals**: change a slip, sign it, send it back with a reason, or undo it for 24 hours.
  Keys: `J` `K` move, `S` signs, `R` sends back
- **Orders, products, customers**: search, create, export, import from CSV, supplier orders, groups
- **Agents**: limits, pause, run now, and a log of everything they did
- **Channels, insights**: fees and margins for each place you sell, a weekly report to share or download
- **Settings**: team and roles, read-only API keys, work log
- `⌘K` finds anything. **Ask** answers questions about the store

## How the code is laid out

```
backend/src/core        rules and maths, no database, unit tested
backend/src/services    what the app does, in transactions
backend/src/routes      the HTTP API, one file for each part
backend/src/entities    SeaORM tables
frontend/src/features   one file for each screen
frontend/src/components shared pieces: slips, charts, forms, shell
frontend/src/lib        API client, TanStack Query hooks, formatting
```

Money is stored in cents and times in UTC.

## What is not connected

- **Marketplaces.** Channels hold fees and settings. "Sync" runs the agents again. A real link goes in
  `sync` in `backend/src/routes/channels.rs`.
- **Email.** Messages and invites are saved. You copy the invite link and send it yourself.
- **Payments.** Refunds and plans are only written down. No money moves.
- **AI model.** The agents are fixed rules in `backend/src/core/agents.rs`, and Ask looks for key words.
  Both work without a key and never make up numbers.

## Where the design comes from

The layout and the idea of a shop run by agents follow the public preview pictures of Marlow, a paid UI kit:
the narrow icon bar, the floating top bar, the dark card with the week's sales, the agent clock and the pill
buttons. The colors are changed to light, black and green. No file from the kit is used. The code, name, logo,
texts and drawings were made for this project.
