# Suture

A web app that runs a group of clinics: patients, calendar, visit notes, claims, staff and shifts. It reads all of
them together and says in one sentence what needs a decision today. Behind it are six Spring Boot services that talk
to each other over gRPC.

![The overview](docs/screens/home.jpeg)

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
    <td align="center" valign="top" width="120"><a href="https://threejs.org"><img src="docs/logos/threejs.svg" width="64" height="64" alt="" /></a><br /><b>Three.js</b><br />3D clinic</td>
    <td align="center" valign="top" width="120"><a href="https://gsap.com"><img src="docs/logos/gsap.svg" width="64" height="64" alt="" /></a><br /><b>GSAP</b><br />scrolling</td>
    <td align="center" valign="top" width="120"><a href="https://motion.dev"><img src="docs/logos/motion.svg" width="64" height="64" alt="" /></a><br /><b>Motion</b><br />movement</td>
    <td align="center" valign="top" width="120"><a href="https://ui.aceternity.com"><img src="docs/logos/aceternity.svg" width="64" height="64" alt="" /></a><br /><b>Aceternity UI</b><br />components</td>
  </tr>
</table>

**Backend**, in `backend/`

<table>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://dev.java"><img src="docs/logos/java.svg" width="64" height="64" alt="" /></a><br /><b>Java</b><br />21</td>
    <td align="center" valign="top" width="120"><a href="https://spring.io/projects/spring-boot"><img src="docs/logos/spring-boot.svg" width="64" height="64" alt="" /></a><br /><b>Spring Boot</b><br />4, six services</td>
    <td align="center" valign="top" width="120"><a href="https://grpc.io"><img src="docs/logos/grpc.svg" width="64" height="64" alt="" /></a><br /><b>gRPC</b><br />between services</td>
    <td align="center" valign="top" width="120"><a href="https://hibernate.org"><img src="docs/logos/hibernate.svg" width="64" height="64" alt="" /></a><br /><b>Hibernate</b><br />JPA</td>
    <td align="center" valign="top" width="120"><a href="https://github.com/flyway/flyway"><img src="docs/logos/flyway.svg" width="64" height="64" alt="" /></a><br /><b>Flyway</b><br />migrations</td>
    <td align="center" valign="top" width="120"><a href="https://www.postgresql.org"><img src="docs/logos/postgresql.svg" width="64" height="64" alt="" /></a><br /><b>PostgreSQL</b><br />18</td>
  </tr>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://swagger.io"><img src="docs/logos/swagger.svg" width="64" height="64" alt="" /></a><br /><b>Swagger</b><br />API docs</td>
    <td align="center" valign="top" width="120"><a href="https://docs.spring-boot-admin.com"><img src="docs/logos/spring-boot-admin.svg" width="64" height="64" alt="" /></a><br /><b>Spring Boot Admin</b><br />watches the services</td>
    <td align="center" valign="top" width="120"><a href="https://opentelemetry.io"><img src="docs/logos/opentelemetry.svg" width="64" height="64" alt="" /></a><br /><b>OpenTelemetry</b><br />traces</td>
    <td align="center" valign="top" width="120"><a href="https://www.jaegertracing.io"><img src="docs/logos/jaeger.svg" width="64" height="64" alt="" /></a><br /><b>Jaeger</b><br />shows the traces</td>
  </tr>
</table>

**Pipeline and quality**, in `ci/`

<table>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://www.jenkins.io"><img src="docs/logos/jenkins.svg" width="64" height="64" alt="" /></a><br /><b>Jenkins</b><br />pipeline</td>
    <td align="center" valign="top" width="120"><a href="https://www.sonarsource.com/products/sonarqube/"><img src="docs/logos/sonarqube.svg" width="64" height="64" alt="" /></a><br /><b>SonarQube</b><br />code check</td>
    <td align="center" valign="top" width="120"><a href="https://maven.apache.org"><img src="docs/logos/maven.svg" width="64" height="64" alt="" /></a><br /><b>Maven</b><br />build</td>
    <td align="center" valign="top" width="120"><a href="https://junit.org"><img src="docs/logos/junit.svg" width="64" height="64" alt="" /></a><br /><b>JUnit</b><br />service tests</td>
    <td align="center" valign="top" width="120"><a href="https://vitest.dev"><img src="docs/logos/vitest.svg" width="64" height="64" alt="" /></a><br /><b>Vitest</b><br />5</td>
    <td align="center" valign="top" width="120"><a href="https://www.docker.com"><img src="docs/logos/docker.svg" width="64" height="64" alt="" /></a><br /><b>Docker</b><br />Compose</td>
  </tr>
</table>

## Run it

You need Docker, and Node.js for the first line. The app takes about 2 GB of memory, Jenkins and SonarQube about
2.5 GB more. Give Docker 8 GB, and stop other projects before a build.

```sh
node ci/env.mjs                 # writes .env with random passwords and your time zone
docker compose up -d --build
```

Open <http://localhost:3400>. The first start fills in Alder Medical Group, a made-up practice with four clinics,
4,000 patients and a year of visits. Every sign-in uses the password `suture-demo` (`DEMO_PASSWORD` in `.env`).

| Sign in as | Role | Good to try |
| --- | --- | --- |
| `owner@suture.test` | Owner | Everything, also people, roles and the services map |
| `manager@suture.test` | Manager | Fill a thin day from the waitlist, publish shifts, compare clinics |
| `doctor@suture.test` | Clinician | Patient files, sign a visit note, renew a medicine |
| `frontdesk@suture.test` | Front desk | Book a visit, check a patient in. Works on a phone. |
| `billing@suture.test` | Billing | Send claims, approve appeals and take them back, explain a deposit |

To start empty with your own practice, leave `DEMO_PASSWORD` empty before the first start. The first page then asks
for the owner.

| Address | What it is |
| --- | --- |
| <http://localhost:3400> | Suture |
| <http://localhost:4400/api/docs> | Swagger |
| <http://localhost:8190> | Spring Boot Admin. Sign in with `MONITOR_USER` and `MONITOR_PASSWORD` from `.env`. |
| <http://localhost:16687> | Jaeger, the traces |
| <http://localhost:8087> | Jenkins, when started |
| <http://localhost:9001> | SonarQube, when started |

## Where to start looking

Sign in as the owner. One payer, Crestline Advantage, began to refuse imaging claims from the Eastgate clinic.

1. **Findings** shows it as a sentence, with the claims behind it and how sure each part is.
2. **Review appeals** lists the refused claims whose approval number is already in the files.
3. **Approve** them. They leave after ten minutes, and until then **Take back** stops them.
4. **Ask** “Why did Eastgate collect less last month?” to see where the money went.

![A finding with its evidence](docs/screens/finding.jpeg)

## The services

```mermaid
flowchart LR
  B([Browser]) --> W[Next.js 3400] -->|/api| G[Gateway 4400]
  G -->|gRPC| I[Identity] & C[Care] & S[Schedule] & L[Billing] & N[Insights]
  S -->|visit over| C
  C -->|note signed| L & S
  C -->|which visit?| S
  N -->|reads| C & S & L
  I --- DI[(suture_identity)]
  C --- DC[(suture_care)]
  S --- DS[(suture_schedule)]
  L --- DL[(suture_billing)]
  N --- DN[(suture_insights)]
```

| Service | What it knows |
| --- | --- |
| Gateway | REST for the browser, sign-in cookie, rights of each role, live events, Swagger |
| Identity | People, sessions, invitations, the activity log |
| Care | Patients, allergies, medicines, results, messages, visit notes |
| Schedule | Clinics, rooms, staff, shifts, time off, the calendar, the waitlist |
| Billing | Claims, appeals, deposits, invoices |
| Insights | Findings, questions, written reports |

- **One jar, one image.** `SERVICE` says which service starts. Each has its own Spring profile, database and Flyway migrations.
- **Only the gateway speaks to the browser.** The others speak gRPC and are not reachable from outside Docker.
- **The contracts are in `backend/src/main/proto/`.** Maven turns them into Java, `npm run types` turns them into TypeScript.
- **Each service owns its database.** A test (ArchUnit) fails when one service uses the code of another.
- **Events survive a crash.** A service saves an event in the same transaction as the change, and sends it afterwards.
- **One service down does not close the app.** The pages show the rest and say what is missing.

![A clinic, live and in 3D](docs/screens/clinic.jpeg)

## Jenkins

Jenkins and SonarQube run in their own containers and set themselves up from files.

```sh
docker compose --profile ci up -d --build jenkins sonarqube
```

1. Open <http://localhost:8087> and sign in with `JENKINS_USER` and `JENKINS_PASSWORD` from `.env`.
2. Open the job **suture** and press **Build with Parameters**.
3. Leave **SONAR** on. Turn **DEPLOY** on only when the new version should also go live on port 3400.
4. Open the build. **Pipeline Overview** shows the stages, **Tests** lists every test.

![The pipeline in Jenkins](docs/screens/jenkins.jpeg)

| Stage | What it does |
| --- | --- |
| Source | Copies this folder, also what is not committed yet. `.env` stays out. |
| Check images | Builds the images the checks run in |
| Checks | Backend and frontend at the same time. The backend tests start all six services on an empty PostgreSQL. |
| SonarQube | Sends code and coverage, and waits for the verdict |
| Images | Builds both images, tagged with the build number |
| Smoke test | Starts a second copy of the app, opens every page of the menu, books a visit, approves appeals and takes them back |
| Deploy | Only with **DEPLOY** on. Swaps the running app for the new images. The data stays. |

A red stage stops the build, so nothing broken goes live. To go back to an older build, use its number:

```sh
BACKEND_IMAGE=suture-backend:5 FRONTEND_IMAGE=suture-frontend:5 docker compose up -d --no-build
```

**With GitHub.** Make a Pipeline job, choose *Pipeline script from SCM*, enter the address of the repository and set
the script path to `suture/Jenkinsfile`.

**Keep it private.** This Jenkins can control Docker, which is as strong as an administrator. It only listens on
`localhost`. On Linux also set `DOCKER_GID` in `.env`.

## SonarQube

Sign in at <http://localhost:9001> as `admin` with `SONAR_PASSWORD` from `.env`, and open **Suture**. The build fails
when reliability, security or maintainability is below A, when tests cover less than 80% of the rules and services, or
when more than 3% of the code is repeated. Screens are checked in a browser, so they do not count for coverage.
`sonar-project.properties` lists every exception with its reason.

![SonarQube](docs/screens/sonarqube.jpeg)

## See what the services do

NestJS Observe and Devtools, used in Kerf, only work with NestJS. These two do the same job for Spring, and nothing leaves
your computer.

**Spring Boot Admin**, <http://localhost:8190>. Every service signs itself up here. You see health, memory, threads,
beans, scheduled jobs and migrations, and can change a log level while the service runs.

![Spring Boot Admin](docs/screens/monitor.jpeg)

**Traces.** Open <http://localhost:16687>, pick `gateway` and press **Find Traces**. One line per call, through every
service.

![One request through the services](docs/screens/jaeger.jpeg)

**Swagger**, <http://localhost:4400/api/docs>, lists every address with its fields. Open `POST /api/auth/login`, press
**Try it out** and sign in. After that the other calls work too, because the browser keeps the cookie.

![Swagger](docs/screens/swagger.jpeg)

## Work on the code

You need Java 21 and Node.js 24. Maven comes with the project.

```sh
docker compose stop && docker run -d --rm --name suture-dev-db -p 5436:5432 -e POSTGRES_USER=suture -e POSTGRES_PASSWORD=suture postgres:18-alpine
for s in identity care schedule billing insights; do docker exec suture-dev-db createdb -U suture suture_$s; done

cd backend && ./mvnw package -DskipTests && ./dev.sh     # all six services, ./dev.sh stop ends them
cd frontend && npm install && npm run dev                # in a second terminal, http://localhost:3400
```

`./mvnw spotless:check verify` in `backend/` and `npm run check` in `frontend/` run what the pipeline runs. After a change to a contract,
run `npm run types` in `frontend/`.

- `backend/src/main/java/app/suture/core/` holds the rules without a database: free times, prices, rights, medicine checks.
- `backend/src/main/resources/db/` holds the migrations of each service. They run on their own when a service starts.
- `frontend/src/store/` holds the RTK Query calls. A change reloads only the lists it touches.
- `frontend/src/components/three/` holds the 3D clinic and the thread of the landing page.

## More pictures

| | |
| --- | --- |
| ![Landing page](docs/screens/landing.jpeg) | ![An answer with its numbers](docs/screens/answer.jpeg) |
| ![Calendar](docs/screens/calendar.jpeg) | ![A plan for a thin day](docs/screens/plan.jpeg) |
| ![Appeals](docs/screens/appeals.jpeg) | ![A deposit that does not match](docs/screens/deposit.jpeg) |
| ![A patient file](docs/screens/patient.jpeg) | ![A visit note](docs/screens/note.jpeg) |
| ![Analytics](docs/screens/analytics.jpeg) | ![Analytics in dark mode](docs/screens/analytics-dark.jpeg) |
| ![Revenue](docs/screens/revenue.jpeg) | ![Shifts](docs/screens/shifts.jpeg) |
| ![The services map](docs/screens/services.jpeg) | ![Dark mode](docs/screens/home-dark.jpeg) |

On a phone:

| | | |
| --- | --- | --- |
| ![Overview](docs/screens/phone-home.jpeg) | ![Calendar](docs/screens/phone-calendar.jpeg) | ![A claim](docs/screens/phone-claim.jpeg) |

## What it does not do

- **It is not for real patients.** It has no certificate for health data, and all people in it are made up.
- Findings and answers are written rules, not an AI model. “Ask” looks for key words.
- The allergy warning compares names only. It does not know that amoxicillin is a kind of penicillin.
- Claims and appeals do not go to a real payer. The sample practice plays the payer too.
- Messages, invoices and invitations are not mailed. An invitation is a link that you send yourself.
- The free SonarQube does not look for SQL injection or cross-site scripting. Its paid editions do.
- The pictures are not from Higgsfield. The connection can only read. They are rendered from the app's own 3D models.
- `docker compose down -v` deletes all data. The next start writes the sample again.

## Credits

- The idea starts from the public preview pictures of the [VitalSync practice UI kit](https://iliasconfidency.gumroad.com/l/vitalsync-practice-ui). No file of the kit is used here.
- [Aceternity UI](https://ui.aceternity.com): Container Scroll, Spotlight and Vanish Input, changed to fit.
- [shadcn/ui](https://ui.shadcn.com): the basic parts and the charts, on [Recharts](https://recharts.org).
- Logos belong to their owners. Most shapes come from [Simple Icons](https://simpleicons.org) and [Devicon](https://devicon.dev).
