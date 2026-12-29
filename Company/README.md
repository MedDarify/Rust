# Storey

Company management: buildings, departments, people, tasks, time off, payroll and a log of everything people do.
Rust (Axum, SQLx, PostgreSQL) at the back, Next.js at the front.

## Run it

With Docker:

```bash
cp .env.example .env     # then set POSTGRES_PASSWORD and JWT_SECRET
docker compose up --build
```

Without Docker, with a PostgreSQL database already running:

```bash
cd backend
DATABASE_URL=postgres://user:password@localhost:5432/company \
JWT_SECRET=$(openssl rand -hex 32) cargo run        # http://localhost:8080

cd frontend
npm install && npm run dev                          # http://localhost:3000
```

The backend creates and updates its tables when it starts. Open http://localhost:3000 and choose
**Create company**: whoever signs up becomes its admin.

### Sample data

Set `SEED_DEMO_DATA=true` and a `DEMO_PASSWORD` before the first start to get two companies with 24 people and
twelve weeks of history. Every sample account uses `DEMO_PASSWORD`, so never do this on a real installation.

| Username     | Role             |
| ------------ | ---------------- |
| `kbenali`    | Super admin      |
| `tmernissi`  | Company admin    |
| `yalami`     | HR manager       |
| `sbennis`    | Finance manager  |
| `zkabbaj`    | Facility manager |
| `ncherkaoui` | Team lead        |
| `sidrissi`   | Employee         |

## Where things are

```
backend/
  migrations/        database tables, run in order
  src/core/          sign-in, permissions, errors, checks on input, the activity log
  src/models/        what is stored and sent
  src/services/      the rules and the database queries
  src/controllers/   one function per request
  src/routes/        which address runs which function
frontend/src/
  app/               one folder per page
  core/              talking to the API, session, permissions, theme, messages
  config/ constant/  site name, currency, menu; labels for every status
  features/          the pages, grouped by subject
  components/        shared pieces, charts, and components from other libraries
  utils/             dates, numbers, CSV, forms
```

Currency and date format are set in `frontend/src/config/site.ts`. Every color is set at the top of
`frontend/src/app/globals.css`, once for light and once for dark.

## Permissions

People get permissions from their roles, plus any given to them alone. The backend checks them on every request and
keeps each company's data apart; only a super admin sees more than one company. **Roles and access** shows the full
table and lets a super admin change it.

## API

All answers are JSON; errors look like `{ "message": "…" }`. Signing in sets an HttpOnly cookie.

| Address                                                            | Methods                  |
| ------------------------------------------------------------------ | ------------------------ |
| `/health`                                                          | GET                      |
| `/api/auth/login`, `/register`, `/logout`                          | POST                     |
| `/api/auth/me`                                                     | GET, PATCH               |
| `/api/auth/password`                                               | PUT                      |
| `/api/companies`, `/buildings`, `/departments`, `/employees`, `/tasks` | GET, POST            |
| the same with `/{id}`                                              | GET, PATCH, DELETE       |
| `/api/employees/{id}/roles`, `/permissions`                        | PUT                      |
| `/api/roles`, `/api/permissions`                                   | GET                      |
| `/api/roles/{id}/permissions`                                      | PUT                      |
| `/api/leave`                                                       | GET, POST                |
| `/api/leave/{id}`                                                  | PATCH                    |
| `/api/notifications`                                               | GET                      |
| `/api/notifications/read`, `/{id}/read`                            | POST                     |
| `/api/search?q=`                                                   | GET                      |
| `/api/analytics/overview`, `/tasks`, `/people`, `/payroll`         | GET                      |
| `/api/admin/activity`, `/activity/stats`                           | GET                      |

## Components from other projects

- [React Bits](https://reactbits.dev): `CountUp` and `SpotlightCard` (MIT + Commons Clause)
- [AffectUI](https://www.affectui.com): `NotificationStack`
- [Board UI](https://www.boardui.com): the message that pops up after an action, adapted
- [shadcn/ui](https://ui.shadcn.com): base components and charts
