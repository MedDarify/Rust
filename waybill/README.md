# Waybill

A dispatch desk for a trucking company. It shows every load and truck on a live map, finds the load that will be late,
and lets agents propose what to do: another road, another driver, a new delivery window, a message to the customer. You
decide how much each agent may do alone. Behind it are six Go services that talk to each other over RabbitMQ.

![The first page: what needs a decision today](docs/screens/today.jpeg)

## Tech stack

**Frontend**, in `frontend/`

<table>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://nextjs.org"><img src="docs/logos/nextjs.svg" width="64" height="64" alt="" /></a><br /><b>Next.js</b><br />16</td>
    <td align="center" valign="top" width="120"><a href="https://react.dev"><img src="docs/logos/react.svg" width="64" height="64" alt="" /></a><br /><b>React</b><br />19</td>
    <td align="center" valign="top" width="120"><a href="https://www.typescriptlang.org"><img src="docs/logos/typescript.svg" width="64" height="64" alt="" /></a><br /><b>TypeScript</b><br />5</td>
    <td align="center" valign="top" width="120"><a href="https://redux-toolkit.js.org/rtk-query/overview"><img src="docs/logos/redux.svg" width="64" height="64" alt="" /></a><br /><b>RTK Query</b><br />Redux Toolkit 2</td>
    <td align="center" valign="top" width="120"><a href="https://ui.shadcn.com"><img src="docs/logos/shadcn-ui.svg" width="64" height="64" alt="" /></a><br /><b>shadcn/ui</b><br />components</td>
    <td align="center" valign="top" width="120"><a href="https://tailwindcss.com"><img src="docs/logos/tailwind-css.svg" width="64" height="64" alt="" /></a><br /><b>Tailwind CSS</b><br />4</td>
  </tr>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://recharts.org"><img src="docs/logos/recharts.svg" width="64" height="64" alt="" /></a><br /><b>Recharts</b><br />3, shadcn charts</td>
    <td align="center" valign="top" width="120"><a href="https://threejs.org"><img src="docs/logos/threejs.svg" width="64" height="64" alt="" /></a><br /><b>Three.js</b><br />3D truck and map</td>
    <td align="center" valign="top" width="120"><a href="https://maplibre.org"><img src="docs/logos/maplibre.svg" width="64" height="64" alt="" /></a><br /><b>MapLibre</b><br />live map</td>
    <td align="center" valign="top" width="120"><a href="https://gsap.com"><img src="docs/logos/gsap.svg" width="64" height="64" alt="" /></a><br /><b>GSAP</b><br />scrolling</td>
    <td align="center" valign="top" width="120"><a href="https://motion.dev"><img src="docs/logos/motion.svg" width="64" height="64" alt="" /></a><br /><b>Motion</b><br />movement</td>
    <td align="center" valign="top" width="120"><a href="https://ui.aceternity.com"><img src="docs/logos/aceternity.svg" width="64" height="64" alt="" /></a><br /><b>Aceternity UI</b><br />components</td>
  </tr>
</table>

**Backend**, in `backend/`

<table>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://go.dev"><img src="docs/logos/go.svg" width="64" height="64" alt="" /></a><br /><b>Go</b><br />1.27</td>
    <td align="center" valign="top" width="120"><a href="https://gin-gonic.com"><img src="docs/logos/gin.svg" width="64" height="64" alt="" /></a><br /><b>Gin</b><br />the web API</td>
    <td align="center" valign="top" width="120"><a href="https://www.rabbitmq.com"><img src="docs/logos/rabbitmq.svg" width="64" height="64" alt="" /></a><br /><b>RabbitMQ</b><br />between services</td>
    <td align="center" valign="top" width="120"><a href="https://gorm.io"><img src="docs/logos/gorm.svg" width="64" height="64" alt="" /></a><br /><b>GORM</b><br />database access</td>
    <td align="center" valign="top" width="120"><a href="https://www.postgresql.org"><img src="docs/logos/postgresql.svg" width="64" height="64" alt="" /></a><br /><b>PostgreSQL</b><br />18, goose migrations</td>
    <td align="center" valign="top" width="120"><a href="https://swagger.io"><img src="docs/logos/swagger.svg" width="64" height="64" alt="" /></a><br /><b>Swagger</b><br />API docs</td>
  </tr>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://opentelemetry.io"><img src="docs/logos/opentelemetry.svg" width="64" height="64" alt="" /></a><br /><b>OpenTelemetry</b><br />traces</td>
    <td align="center" valign="top" width="120"><a href="https://www.jaegertracing.io"><img src="docs/logos/jaeger.svg" width="64" height="64" alt="" /></a><br /><b>Jaeger</b><br />shows the traces</td>
    <td align="center" valign="top" width="120"><a href="https://prometheus.io"><img src="docs/logos/prometheus.svg" width="64" height="64" alt="" /></a><br /><b>Prometheus</b><br />metrics</td>
  </tr>
</table>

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

You need Docker, and Node.js for the first line. The app takes about 1 GB of memory, Jenkins and SonarQube about
3 GB more. Give Docker 8 GB, and stop other projects before a build.

```sh
node ci/env.mjs                 # writes .env with random passwords
docker compose up -d --build
```

Open <http://localhost:3600>. The first start fills in a made-up transport company in Morocco: 24 customers, 84 drivers,
88 trucks and two months of loads. The trucks then drive by themselves, on real roads and with the real time of day.
Every sign-in uses the password `waybill-demo` (`SAMPLE_PASSWORD` in `.env`).

| Sign in as | Role | Good to try |
| --- | --- | --- |
| `owner@waybill.test` | Owner | Everything, also people, agent rules and the services |
| `dispatch@waybill.test` | Dispatcher | Give loads to drivers, report a jam, send a truck around it |
| `customers@waybill.test` | Customer service | Answer messages, book a new window, share a tracking link |
| `fleet@waybill.test` | Fleet manager | Trucks, drivers, services, a new truck from its VIN |
| `viewer@waybill.test` | Viewer | Looks at everything and changes nothing |

To start with your own company, set `SAMPLE_COMPANY=false` in `.env` before the first start. The first page then asks
for the owner.

| Address | What it is |
| --- | --- |
| <http://localhost:3600> | Waybill |
| <http://localhost:4600/api/docs/index.html> | Swagger |
| <http://localhost:15673> | RabbitMQ, every queue. Sign in as `waybill` with `RABBITMQ_PASSWORD` from `.env`. |
| <http://localhost:16688> | Jaeger, the traces |
| <http://localhost:8088> | Jenkins, when started |
| <http://localhost:9002> | SonarQube, when started |

## Where to start looking

Sign in as the owner.

1. **Today** shows the load that needs you most, on a truck you can turn, with the road it should take instead.
2. Press **Approve** on an idea. The truck changes its road, the customer's window and the log follow.
3. **Tracking** shows all trucks. **Report a jam** closes a road, and a few seconds later the first trucks run late.
4. **Agents** lists what each agent may do. Change a task and press **Try it on old cases**: it plays the last two weeks
   again with the new setting, before you save it.
5. **New shipment** reads a PDF order and fills in the form.
6. Open a load on the road and press **Share**. The link shows the customer the truck, and nothing about prices.

![Tracking](docs/screens/tracking.jpeg)

## The services

```mermaid
flowchart LR
  B([Browser]) --> W[Next.js 3600] -->|/api| G[Gateway, Gin 4600]
  G <-->|questions and answers| R{{RabbitMQ}}
  R <--> I[Identity] & F[Freight] & V[Fleet] & D[Desk] & A[Agents]
  I --- DI[(waybill_identity)]
  F --- DF[(waybill_freight)]
  V --- DV[(waybill_fleet)]
  D --- DD[(waybill_desk)]
  A --- DA[(waybill_agents)]
```

| Service | What it knows |
| --- | --- |
| Gateway | REST for the browser, sign-in cookie, rights of each role, live events, Swagger |
| Identity | People, sessions, invitations, the activity log |
| Freight | Customers, loads, papers, roads and jams, where every truck is and when it arrives |
| Fleet | Trucks, drivers, services, licences |
| Desk | Exceptions, messages, templates |
| Agents | Ideas, how much each agent may do alone, limits, the brief |

One program, one image. `SERVICE` says which one starts. Each service has its own database and its own migrations, and
only talks to that one.

### How RabbitMQ is used

There are two kinds of messages.

- **A question** needs an answer now, such as "which drivers fit this load?". It goes to `waybill.calls`, and one copy of
  the service takes it. The answer comes back on RabbitMQ's direct reply-to. When a service is down, RabbitMQ
  returns the question at once and the page says which part is missing.
- **An event** tells what happened, such as `shipment.late`. It goes to `waybill.events`, and every service that wants it
  has a queue of its own. The queues survive a restart of RabbitMQ.

So that nothing gets lost or done twice:

- A service saves an event in the same transaction as the change, and sends it afterwards (an outbox).
- A service remembers which events it has worked on, so an event that arrives twice counts once.
- An event that fails five times goes to `waybill.dead`, where you can read it on the RabbitMQ page.

![Agents and what they may do](docs/screens/agents.jpeg)

## Jenkins

Jenkins and SonarQube run in their own containers and set themselves up from files.

```sh
docker compose --profile ci up -d --build jenkins sonarqube
```

1. Open <http://localhost:8088> and sign in with `JENKINS_USER` and `JENKINS_PASSWORD` from `.env`.
2. Open the job **waybill** and press **Build with Parameters**.
3. Leave **SONAR** on. Turn **DEPLOY** on only when the new version should also go live on port 3600.
4. Open the build. **Pipeline Overview** shows the stages, **Tests** lists every test.

![The pipeline in Jenkins](docs/screens/jenkins.jpeg)

| Stage | What it does |
| --- | --- |
| Source | Copies this folder, also what is not committed yet. `.env` stays out. |
| Check images | Builds the images the checks run in. Go code that is not formatted or that `go vet` refuses stops here. |
| Checks | Backend and frontend at the same time. The backend tests start all six services on an empty PostgreSQL and RabbitMQ. |
| SonarQube | Sends code and coverage, and waits for the verdict |
| Images | Builds both images, tagged with the build number |
| Smoke test | Starts a second copy of the app, opens every page of the menu, books a load, gives it a driver and cancels it |
| Deploy | Only with **DEPLOY** on. Swaps the running app for the new images. The data stays. |

A red stage stops the build, so nothing broken goes live. To go back to an older build that was deployed, use its number:

```sh
BACKEND_IMAGE=waybill-backend:8 FRONTEND_IMAGE=waybill-frontend:8 docker compose up -d --no-build
```

**Keep it private.** This Jenkins can control Docker, which is as strong as an administrator. It only listens on
`localhost`. On Linux also set `DOCKER_GID` in `.env`.

## SonarQube

Sign in at <http://localhost:9002> as `admin` with `SONAR_PASSWORD` from `.env`, and open **Waybill**. The build fails
when reliability, security or maintainability is below A, when tests cover less than 80% of the rules and services, or
when more than 3% of the code is repeated. Screens are checked in a browser, so they do not count for coverage.
`sonar-project.properties` lists every exception with its reason.

![SonarQube](docs/screens/sonarqube.jpeg)

## See what the services do

**RabbitMQ**, <http://localhost:15673>. **Queues and Streams** shows two lines per service, one for
questions and one for events: how many messages wait, and how many go through per second.

![The queues in RabbitMQ](docs/screens/rabbitmq.jpeg)

**Traces.** Open <http://localhost:16688>, pick `waybill-gateway` and press **Find Traces**. One line per question, through
RabbitMQ and into the other service.

![One request through the services](docs/screens/jaeger.jpeg)

**Swagger**, <http://localhost:4600/api/docs/index.html>, lists every address with its fields. Open `POST /api/session`, press
**Try it out** and sign in. After that the other calls work too, because the browser keeps the cookie.

![Swagger](docs/screens/swagger.jpeg)

## Work on the code

You need Go 1.27 and Node.js 24.

```sh
backend/dev.sh                                           # the six services from the code, Ctrl+C ends them
cd frontend && npm install && npm run dev                # in a second terminal, http://localhost:3600
```

Stop the web app in Docker first (`docker compose stop web`), because both use port 3600.

`npm run check` in `frontend/` runs what the pipeline runs. The backend tests need the two servers:

```sh
cd backend && set -a && . ../.env && set +a
TEST_DATABASE="postgres://waybill:$POSTGRES_PASSWORD@localhost:5437/waybill?sslmode=disable" \
TEST_RABBITMQ="amqp://waybill:$RABBITMQ_PASSWORD@localhost:5673/" go test ./...
```

Every test uses a schema and queues of its own and removes them again.

- `backend/internal/contract/` holds every question and event with its fields. `npm run types` in `frontend/` turns them into TypeScript.
- `backend/internal/core/` holds the rules without a database: roads and arrival times, which driver fits, driving hours, loading a trailer, what an agent may do alone.
- `backend/internal/whole/` tests the six services together, through the front door.
- `frontend/src/store/` holds the RTK Query calls. An event from the server reloads only the lists it touches.
- `frontend/src/components/three/` holds the 3D truck and the 3D map of the landing page.

## More pictures

| | |
| --- | --- |
| ![Landing page](docs/screens/landing.jpeg) | ![A load](docs/screens/shipment.jpeg) |
| ![Shipments](docs/screens/shipments.jpeg) | ![Dispatch board](docs/screens/dispatch.jpeg) |
| ![Exceptions](docs/screens/exceptions.jpeg) | ![One exception](docs/screens/exception.jpeg) |
| ![A truck](docs/screens/vehicle.jpeg) | ![A driver](docs/screens/driver.jpeg) |
| ![Inbox](docs/screens/inbox.jpeg) | ![A customer](docs/screens/customer.jpeg) |
| ![Analytics](docs/screens/analytics.jpeg) | ![Analytics in dark mode](docs/screens/analytics-dark.jpeg) |
| ![Planned rounds](docs/screens/routes.jpeg) | ![Dark mode](docs/screens/today-dark.jpeg) |

On a phone:

| | | |
| --- | --- | --- |
| ![Today](docs/screens/phone-today.jpeg) | ![Shipments](docs/screens/phone-shipments.jpeg) | ![What a customer sees](docs/screens/phone-track.jpeg) |

## What it does not do

- The agents are written rules, not an AI model. They follow limits and always say why.
- There is no GPS. The sample trucks move by a calculation with the speed of each road. In a company of your own, a driver's position is calculated the same way from the time of departure.
- Jams do not come from a traffic service. People report them, and the sample company has some of its own.
- Messages are not sent as email or SMS. In the sample company the app writes the answers of customers and drivers too. An invitation is a link that you send yourself.
- The road map holds the motorways and main roads between the towns of the sample, not every street.
- The PDF reader understands orders with text in them. It does not read scans.
- `docker compose down -v` deletes all data. The next start writes the sample again.

## Credits

- The idea starts from a public video of FleetFlow AI, a design by Ilias Miah. No file of it is used here. All code, texts, the logo and the 3D truck were made for Waybill.
- Map: [OpenFreeMap](https://openfreemap.org) and [MapLibre](https://maplibre.org). Roads: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL, measured with [OSRM](https://project-osrm.org). Coast on the landing page: [Natural Earth](https://www.naturalearthdata.com).
- [Aceternity UI](https://ui.aceternity.com): Container Scroll, Spotlight and Vanish Input, changed to fit.
- [shadcn/ui](https://ui.shadcn.com): the basic parts and the charts, on [Recharts](https://recharts.org).
- Logos belong to their owners. Most shapes come from [Simple Icons](https://simpleicons.org) and [Devicon](https://devicon.dev).
