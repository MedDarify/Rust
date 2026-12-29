# Wardline

A web app for a hospital network. It shows the beds, visits, patients, lab orders, claims and staff as
they are right now. Six helpers suggest the next step, and a person always decides.

![The overview](docs/screens/overview.jpeg)

## Tech stack

**Frontend**, in `frontend/`

<table>
  <tr>
    <td align="center" valign="top" width="110"><a href="https://nextjs.org"><img src="docs/logos/nextjs.svg" width="64" height="64" alt="" /></a><br /><b>Next.js</b><br />16</td>
    <td align="center" valign="top" width="110"><a href="https://react.dev"><img src="docs/logos/react.svg" width="64" height="64" alt="" /></a><br /><b>React</b><br />19</td>
    <td align="center" valign="top" width="110"><a href="https://www.typescriptlang.org"><img src="docs/logos/typescript.svg" width="64" height="64" alt="" /></a><br /><b>TypeScript</b><br />5 and 6</td>
    <td align="center" valign="top" width="110"><a href="https://redux-toolkit.js.org/rtk-query/overview"><img src="docs/logos/redux.svg" width="64" height="64" alt="" /></a><br /><b>RTK Query</b><br />Redux Toolkit 2</td>
    <td align="center" valign="top" width="110"><a href="https://ui.shadcn.com"><img src="docs/logos/shadcn-ui.svg" width="64" height="64" alt="" /></a><br /><b>shadcn/ui</b><br />components</td>
    <td align="center" valign="top" width="110"><a href="https://tailwindcss.com"><img src="docs/logos/tailwind-css.svg" width="64" height="64" alt="" /></a><br /><b>Tailwind CSS</b><br />4</td>
    <td align="center" valign="top" width="110"><a href="https://recharts.org"><img src="docs/logos/recharts.svg" width="64" height="64" alt="" /></a><br /><b>Recharts</b><br />3</td>
  </tr>
</table>

**Backend and pipeline**, in `backend/` and `ci/`

<table>
  <tr>
    <td align="center" valign="top" width="110"><a href="https://nestjs.com"><img src="docs/logos/nestjs.svg" width="64" height="64" alt="" /></a><br /><b>NestJS</b><br />12</td>
    <td align="center" valign="top" width="110"><a href="https://typeorm.io"><img src="docs/logos/typeorm.svg" width="64" height="64" alt="" /></a><br /><b>TypeORM</b><br />1</td>
    <td align="center" valign="top" width="110"><a href="https://www.postgresql.org"><img src="docs/logos/postgresql.svg" width="64" height="64" alt="" /></a><br /><b>PostgreSQL</b><br />17</td>
    <td align="center" valign="top" width="110"><a href="https://www.jenkins.io"><img src="docs/logos/jenkins.svg" width="64" height="64" alt="" /></a><br /><b>Jenkins</b><br />pipeline</td>
    <td align="center" valign="top" width="110"><a href="https://www.docker.com"><img src="docs/logos/docker.svg" width="64" height="64" alt="" /></a><br /><b>Docker</b><br />Compose</td>
    <td align="center" valign="top" width="110"><a href="https://vitest.dev"><img src="docs/logos/vitest.svg" width="64" height="64" alt="" /></a><br /><b>Vitest</b><br />5</td>
  </tr>
</table>

The moving parts of the pages come from [Aceternity UI](https://ui.aceternity.com) and
[21st.dev](https://21st.dev), see [Credits](#credits).

## Run it

You need Docker.

```sh
cp .env.example .env    # then set POSTGRES_PASSWORD, DEMO_PASSWORD and JENKINS_PASSWORD
docker compose up -d --build
```

Open <http://localhost:3200>. The first start writes a sample hospital with 1,400 made-up patients.
Every sign-in below uses the `DEMO_PASSWORD` from `.env`.

| Sign in as | Role | Good to try |
| --- | --- | --- |
| `demo@wardline.test` | Admin | Everything, also the settings |
| `ops@wardline.test` | Operations | Beds, shifts, approving suggestions |
| `doctor@wardline.test` | Physician | Notes, vitals, signing lab results |
| `nurse@wardline.test` | Nurse | Moving patients on the board, admitting |
| `desk@wardline.test` | Front desk | Booking, checking in |
| `billing@wardline.test` | Billing | Claims, appeals, payments |
| `executive@wardline.test` | Executive | Reports, without any contact details |

To start empty with your own network, leave `DEMO_PASSWORD` empty before the first start. The app then
asks for a name, a time zone and the first admin.

## Jenkins

Jenkins runs in its own container and is set up from files, so there is nothing to click before the
first build.

```sh
docker compose --profile ci up -d --build jenkins
```

1. Open <http://localhost:8085> and sign in with `JENKINS_USER` and `JENKINS_PASSWORD` from `.env`.
2. Open the job **wardline** and press **Build with Parameters**.
3. Leave **DEPLOY** off to only check the code. Turn it on to also start the new version on port 3200.
4. Open the build to follow it. **Pipeline Overview** shows the stages, **Tests** lists every test, **Console Output** has the full log.

![The pipeline in Jenkins](docs/screens/jenkins.jpeg)

| Stage | What it does |
| --- | --- |
| Source | Copies this folder, also what is not committed yet. `.env` stays out. |
| Checks | Lint, types and unit tests of both sides, at the same time |
| API tests | Starts the real server on an empty PostgreSQL and works through it over HTTP |
| Images | Builds both images, tagged with the build number |
| Smoke test | Starts the whole app a second time under another name, signs in and reads a few pages |
| Deploy | Only with **DEPLOY** on. Swaps the running app for the new images. The data stays. |

A red stage stops the build, so nothing broken is deployed. To go back to an earlier deployed version,
use its build number: `IMAGE_TAG=3 docker compose up -d --no-build`.

**With GitHub.** Make a new Pipeline job, choose *Pipeline script from SCM*, enter the address of the
repository, and set the script path to `wardline/Jenkinsfile`. That Jenkins needs Docker, and for the
deploy step a *Secret file* credential named `wardline-env` with your `.env`.

**Keep it private.** This Jenkins can control Docker on your computer, which is as strong as an
administrator. That is why it only listens on `localhost` and refuses a weak password.
On Linux also set `DOCKER_GID` in `.env`.

Stop it with `docker compose stop jenkins`.

## Work on the code

```sh
docker compose up -d db
docker compose stop backend frontend        # frees the ports 4200 and 3200

cd backend && npm install                   # http://127.0.0.1:4200
set -a; . ../.env; set +a
export DATABASE_URL="postgres://$POSTGRES_USER:$POSTGRES_PASSWORD@127.0.0.1:$DB_PORT/$POSTGRES_DB"
npm run start:dev

cd frontend && npm install && npm run dev   # in a second terminal, http://localhost:3200
```

`npm run check` in either folder runs what the pipeline runs. `npm run test:api` in `backend/` makes its
own database and drops it again. After a change to an entity, run
`npm run migration:generate -- src/migrations/Name` and add the new file to `src/migrations/index.ts`.
Migrations run on their own when the server starts.

## How it is built

- **One address for the browser.** Next.js passes `/api` on to NestJS, so the session cookie is never sent to another site.
- **RTK Query** holds everything that comes from the server, in `frontend/src/store/api.ts`. A change refreshes only the lists it touches, and a card on the board moves before the server answers.
- **Rights live on the server.** `backend/src/core/permissions.ts` is one table of roles and areas. The pages read the same table to hide what a role cannot use.
- **Rules without a database** live in `backend/src/core/`: free times, visit steps, claim steps, nurse hours, and the six helpers. That is where most unit tests are.
- **The sample hospital moves.** `backend/src/demo/` lets patients arrive and claims get paid. It stops touching a row as soon as you change it.

## More pictures

| | |
| --- | --- |
| ![Schedule](docs/screens/schedule.jpeg) | ![Patient flow](docs/screens/flow.jpeg) |
| ![Beds](docs/screens/beds.jpeg) | ![A patient](docs/screens/patient.jpeg) |
| ![A suggestion](docs/screens/suggestion.jpeg) | ![Billing](docs/screens/billing.jpeg) |
| ![Reports](docs/screens/reports.jpeg) | ![Shifts](docs/screens/shifts.jpeg) |
| ![Dark mode](docs/screens/overview-dark.jpeg) | ![Landing page](docs/screens/landing.jpeg) |

## What it does not do

- It is a demo. It has not been checked against any health-data law, so do not put real patients in it.
- The helpers are written rules, not an AI model. “Ask” looks for key words.
- Reminders are saved, not sent. Payments and claims are recorded, not sent to a bank or an insurer.
- Invitations are links that you send yourself.

## Credits

- The idea and the look start from the public preview pictures of the [MediCore UI kit](https://iliasconfidency.gumroad.com/l/medicore-healthcare-ui). No file of the kit is used here.
- [Aceternity UI](https://ui.aceternity.com): Container Scroll, Spotlight, Background Ripple, Bento Grid, Sticky Scroll, Timeline, Animated Tooltip and Vanish Input, changed to fit.
- 21st.dev: [Radial Progress](https://21st.dev/@kanchanasw/components/radial-progress) by KanchanaSW (MIT), changed into the bed gauge. The board follows the structure of [Avara Kanban Board](https://21st.dev/@algorizetech/components/avara-kanban-board).
