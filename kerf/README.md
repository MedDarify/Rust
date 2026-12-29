# Kerf

A web app that runs a machine shop: work orders, the machine schedule, stock, buying, quality, sales and
invoices. Behind it are six NestJS services that talk to each other over gRPC. Five agents look at the
numbers and suggest the next step, and a person decides.

![The home page](docs/screens/home.jpeg)

## Tech stack

**Frontend**, in `frontend/`

<table>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://nextjs.org"><img src="docs/logos/nextjs.svg" width="64" height="64" alt="" /></a><br /><b>Next.js</b><br />16</td>
    <td align="center" valign="top" width="120"><a href="https://react.dev"><img src="docs/logos/react.svg" width="64" height="64" alt="" /></a><br /><b>React</b><br />19</td>
    <td align="center" valign="top" width="120"><a href="https://www.typescriptlang.org"><img src="docs/logos/typescript.svg" width="64" height="64" alt="" /></a><br /><b>TypeScript</b><br />5 and 6</td>
    <td align="center" valign="top" width="120"><a href="https://redux-toolkit.js.org/rtk-query/overview"><img src="docs/logos/redux.svg" width="64" height="64" alt="" /></a><br /><b>RTK Query</b><br />Redux Toolkit 2</td>
    <td align="center" valign="top" width="120"><a href="https://ui.shadcn.com"><img src="docs/logos/shadcn-ui.svg" width="64" height="64" alt="" /></a><br /><b>shadcn/ui</b><br />components</td>
    <td align="center" valign="top" width="120"><a href="https://tailwindcss.com"><img src="docs/logos/tailwind-css.svg" width="64" height="64" alt="" /></a><br /><b>Tailwind CSS</b><br />4</td>
  </tr>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://recharts.org"><img src="docs/logos/recharts.svg" width="64" height="64" alt="" /></a><br /><b>Recharts</b><br />3, shadcn charts</td>
    <td align="center" valign="top" width="120"><a href="https://threejs.org"><img src="docs/logos/threejs.svg" width="64" height="64" alt="" /></a><br /><b>Three.js</b><br />3D shop floor</td>
    <td align="center" valign="top" width="120"><a href="https://gsap.com"><img src="docs/logos/gsap.svg" width="64" height="64" alt="" /></a><br /><b>GSAP</b><br />scrolling</td>
    <td align="center" valign="top" width="120"><a href="https://motion.dev"><img src="docs/logos/motion.svg" width="64" height="64" alt="" /></a><br /><b>Motion</b><br />movement</td>
    <td align="center" valign="top" width="120"><a href="https://ui.aceternity.com"><img src="docs/logos/aceternity.svg" width="64" height="64" alt="" /></a><br /><b>Aceternity UI</b><br />components</td>
  </tr>
</table>

**Backend**, in `backend/`

<table>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://nestjs.com"><img src="docs/logos/nestjs.svg" width="64" height="64" alt="" /></a><br /><b>NestJS</b><br />12, six services</td>
    <td align="center" valign="top" width="120"><a href="https://grpc.io"><img src="docs/logos/grpc.svg" width="64" height="64" alt="" /></a><br /><b>gRPC</b><br />between services</td>
    <td align="center" valign="top" width="120"><a href="https://typeorm.io"><img src="docs/logos/typeorm.svg" width="64" height="64" alt="" /></a><br /><b>TypeORM</b><br />1</td>
    <td align="center" valign="top" width="120"><a href="https://www.postgresql.org"><img src="docs/logos/postgresql.svg" width="64" height="64" alt="" /></a><br /><b>PostgreSQL</b><br />18</td>
    <td align="center" valign="top" width="120"><a href="https://swagger.io"><img src="docs/logos/swagger.svg" width="64" height="64" alt="" /></a><br /><b>Swagger</b><br />API docs</td>
    <td align="center" valign="top" width="120"><a href="https://opentelemetry.io"><img src="docs/logos/opentelemetry.svg" width="64" height="64" alt="" /></a><br /><b>OpenTelemetry</b><br />traces</td>
    <td align="center" valign="top" width="120"><a href="https://www.jaegertracing.io"><img src="docs/logos/jaeger.svg" width="64" height="64" alt="" /></a><br /><b>Jaeger</b><br />shows the traces</td>
  </tr>
</table>

[NestJS Observe](https://observe.nestjs.com) and [NestJS Devtools](https://devtools.nestjs.com) are built in too, see
[below](#see-what-the-services-do).

**Pipeline and quality**, in `ci/`

<table>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://www.jenkins.io"><img src="docs/logos/jenkins.svg" width="64" height="64" alt="" /></a><br /><b>Jenkins</b><br />pipeline</td>
    <td align="center" valign="top" width="120"><a href="https://www.sonarsource.com/products/sonarqube/"><img src="docs/logos/sonarqube.svg" width="64" height="64" alt="" /></a><br /><b>SonarQube</b><br />code check</td>
    <td align="center" valign="top" width="120"><a href="https://vitest.dev"><img src="docs/logos/vitest.svg" width="64" height="64" alt="" /></a><br /><b>Vitest</b><br />5</td>
    <td align="center" valign="top" width="120"><a href="https://www.docker.com"><img src="docs/logos/docker.svg" width="64" height="64" alt="" /></a><br /><b>Docker</b><br />Compose</td>
  </tr>
</table>

## Run it

You need Docker, and Node.js for the first line. The app takes about 1 GB of memory, Jenkins and
SonarQube about 2.5 GB more.

```sh
node ci/env.mjs                 # writes .env with random passwords
docker compose up -d --build
```

Open <http://localhost:3300>. The first start fills in Tamarack Machine Works, a made-up factory.
Every sign-in uses the password `kerf-demo` (`DEMO_PASSWORD` in `.env`).

| Sign in as | Role | Good to try |
| --- | --- | --- |
| `admin@kerf.test` | Admin | Everything, also people, roles and the services map |
| `planner@kerf.test` | Planner | Drag jobs on the schedule, release work orders |
| `operator@kerf.test` | Operator | Start and finish steps, report a stopped machine. Works on a phone. |
| `buyer@kerf.test` | Buyer | Purchase orders, receiving goods |
| `quality@kerf.test` | Quality | Inspections and quality reports |
| `sales@kerf.test` | Sales | Quotes, orders, customers |
| `finance@kerf.test` | Finance | Invoices, payments, job costs |

To start empty with your own company, leave `DEMO_PASSWORD` empty before the first start. The first page
then asks for the first admin.

| Address | What it is |
| --- | --- |
| <http://localhost:3300> | Kerf |
| <http://localhost:4300/api/docs> | Swagger |
| <http://localhost:16686> | Jaeger, the traces |
| <http://localhost:8086> | Jenkins, when started |
| <http://localhost:9000> | SonarQube, when started |

## The services

```mermaid
flowchart LR
  B([Browser]) --> W[Next.js 3300] -->|/api| G[Gateway 4300]
  G -->|gRPC| I[Identity 5001] & P[Production 5002] & S[Supply 5003] & V[Sales 5004] & A[Agents 5005]
  V -->|make this| P
  V -->|ship from stock| S
  P -->|take material| S
  A -->|read, then act| P & S & V
  I --- DI[(kerf_identity)]
  P --- DP[(kerf_production)]
  S --- DS[(kerf_supply)]
  V --- DV[(kerf_sales)]
  A --- DA[(kerf_agents)]
```

- **Only the gateway speaks HTTP.** The others speak gRPC and are not reachable from outside Docker.
- **The contracts are in `backend/proto/kerf/`.** `npm run proto` turns them into TypeScript.
- **Each service owns its database.** If one needs something from another, it asks over gRPC.
- **Events survive a crash.** A service saves an event in the same transaction as the change, and sends it afterwards.
- **One service down does not close the app.** The pages show the rest and say what is missing.
- **The shop floor is live.** Production streams over gRPC, and the gateway passes it to the browser.

[docs/modules.md](docs/modules.md) shows what is inside each service.

![The shop floor in 3D](docs/screens/floor.jpeg)

## Jenkins

Jenkins and SonarQube run in their own containers and set themselves up from files.

```sh
docker compose --profile ci up -d --build jenkins sonarqube
```

1. Open <http://localhost:8086> and sign in with `JENKINS_USER` and `JENKINS_PASSWORD` from `.env`.
2. Open the job **kerf** and press **Build with Parameters**.
3. Leave **SONAR** on. Turn **DEPLOY** on only when the new version should also go live on port 3300.
4. Open the build. **Pipeline Overview** shows the stages, **Tests** lists every test.

![The pipeline in Jenkins](docs/screens/jenkins.jpeg)

| Stage | What it does |
| --- | --- |
| Source | Copies this folder, also what is not committed yet. `.env` stays out. |
| Check images | Builds the images the checks run in |
| Checks | Backend, frontend and service tests at the same time. The service tests start all six services on an empty PostgreSQL. |
| SonarQube | Sends code and coverage, and waits for the verdict |
| Images | Builds both images, tagged with the build number |
| Smoke test | Starts a second copy of the app, opens every page of the menu and takes one order through sales, production and supply |
| Deploy | Only with **DEPLOY** on. Swaps the running app for the new images. The data stays. |

A red stage stops the build, so nothing broken goes live. To go back to an older build, use its number:

```sh
BACKEND_IMAGE=kerf-backend:5 FRONTEND_IMAGE=kerf-frontend:5 docker compose up -d --no-build
```

**With GitHub.** Make a Pipeline job, choose *Pipeline script from SCM*, enter the address of the repository
and set the script path to `kerf/Jenkinsfile`.

**Keep it private.** This Jenkins can control Docker, which is as strong as an administrator. It only
listens on `localhost`. On Linux also set `DOCKER_GID` in `.env`.

## SonarQube

Sign in at <http://localhost:9000> as `admin` with `SONAR_PASSWORD` from `.env`, and open **Kerf**. The build
fails when reliability, security or maintainability is below A, when tests cover less than 80% of the
rules and services, or when more than 3% of the code is repeated. Screens are checked in a browser, so they do not count for
coverage. `sonar-project.properties` lists every exception with its reason.

![SonarQube](docs/screens/sonarqube.jpeg)

## Swagger

<http://localhost:4300/api/docs> lists every address with its fields. Open `POST /api/auth/login`, press
**Try it out** and sign in. After that the other calls work too, because the browser keeps the cookie.

![Swagger](docs/screens/swagger.jpeg)

## See what the services do

**Traces.** Open <http://localhost:16686>, pick `kerf-gateway` and press **Find Traces**. One line per call,
through every service and down to the database.

![One request through the services](docs/screens/jaeger.jpeg)

**NestJS Observe** shows errors, slow routes and slow queries of every service. It is built in and switched
off, because it needs your own account:

1. Sign up at <https://observe.nestjs.com> and make an application.
2. Put its two keys in `.env` as `OBSERVE_APP_KEY='…'` and `OBSERVE_APP_SECRET='…'`. Keep the single quotes, because a key can hold a `$`. Never put them in `.env.example`, which goes into git.
3. For the browser part, make a browser app there too. Put its public key in `OBSERVE_PUBLIC_KEY` and its upload token in `OBSERVE_UPLOAD_TOKEN`.
4. Run `docker compose up -d --build`. If Jenkins runs, also `docker compose --profile ci up -d --force-recreate jenkins`, because it reads `.env` when it starts.

The browser part reports page views, loading times and errors, joined to the traces of the services. The build sends the
source maps, so an error shows the real code. The public key is part of the web page. The upload token is a secret and
stays out of the image. Jenkins only uses the keys for a build with **DEPLOY** on.

From then on, data about the calls leaves your computer and goes to that service: addresses, times, queries
without their values, and for an error a few lines of the code around it. No request bodies and no passwords. The
free plan holds 300,000 events a month, so health checks and the routine reads of the agents are left out.

**NestJS Devtools** draws the modules of a running service and lists its routes. It only runs in
development, never in the Docker images:

```sh
docker compose stop gateway identity production supply sales agents
cd backend && npm install && npm run start:dev -- --devtools
```

Sign in at <https://devtools.nestjs.com> and choose a port: gateway 8000, identity 8001, production 8002,
supply 8003, sales 8004, agents 8005. Without an account, `npm run graphs` writes the same graph into
[docs/modules.md](docs/modules.md).

## Work on the code

```sh
docker compose up -d db jaeger
docker compose stop gateway identity production supply sales agents web

cd backend && npm install && npm run start:dev     # all six services
cd frontend && npm install && npm run dev          # in a second terminal, http://localhost:3300
```

`npm run check` in either folder runs what the pipeline runs. After a change to an entity, run
`npm run migration -- supply AddShelves` in `backend/`, with the name of the service and of the change. Migrations run on their own when a service starts.

- `backend/src/core/` holds the rules without a database: schedule, OEE, costs, stock, quality, rights. Most unit tests are there.
- `frontend/src/store/` holds the RTK Query calls. A change reloads only the lists it touches.
- `frontend/src/components/three/` holds the 3D models. `npm run pictures` makes the machine pictures from them.

## More pictures

| | |
| --- | --- |
| ![Landing page](docs/screens/landing.jpeg) | ![Schedule](docs/screens/schedule.jpeg) |
| ![Analytics](docs/screens/analytics.jpeg) | ![Analytics in dark mode](docs/screens/analytics-dark.jpeg) |
| ![A work order](docs/screens/work-order.jpeg) | ![A machine](docs/screens/machine.jpeg) |
| ![Stock](docs/screens/stock.jpeg) | ![Quality](docs/screens/quality.jpeg) |
| ![Job costs](docs/screens/job-costs.jpeg) | ![Agents](docs/screens/agents.jpeg) |
| ![The services map](docs/screens/services.jpeg) | ![Dark mode](docs/screens/home-dark.jpeg) |

## What it does not do

- The agents are written rules, not an AI model. “Ask” looks for key words.
- There is no page to add a machine or to change the steps of a product.
- Invoices, orders and invitations are not mailed. An invitation is a link that you send yourself.
- The live shop floor expects one running copy of the production service.
- The free SonarQube does not look for SQL injection or cross-site scripting. Its paid editions do.
- The pictures are not from Higgsfield. The connection worked, but it can only read, and the account has no credits. The pictures are rendered from the app's own 3D models.
- `docker compose down -v` deletes all data. The next start writes the sample again.

## Credits

- The idea starts from the public preview pictures of the [Collet ERP UI kit](https://iliasconfidency.gumroad.com/l/collet-erp-ui). No file of the kit is used here.
- [Aceternity UI](https://ui.aceternity.com): Container Scroll, Spotlight and Vanish Input, changed to fit.
- [shadcn/ui](https://ui.shadcn.com): the basic parts and the charts, on [Recharts](https://recharts.org).
- Logos belong to their owners. Most shapes come from [Simple Icons](https://simpleicons.org).
