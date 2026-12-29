# Gloam

A workspace where a small team chats with its files, writes documents, draws pictures, answers mail and lets agents do
the regular work. The sky behind the app follows the clock. Letters an agent writes wait for your yes.

It runs without an API key: a built-in engine does the sums, finds sentences in files and drafts texts. With a key, people
can also choose a Claude model.

![The first page](docs/screens/home.webp)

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
    <td align="center" valign="top" width="120"><a href="https://threejs.org"><img src="docs/logos/threejs.svg" width="64" height="64" alt="" /></a><br /><b>Three.js</b><br />sky, voice, pictures</td>
    <td align="center" valign="top" width="120"><a href="https://gsap.com"><img src="docs/logos/gsap.svg" width="64" height="64" alt="" /></a><br /><b>GSAP</b><br />scrolling</td>
    <td align="center" valign="top" width="120"><a href="https://motion.dev"><img src="docs/logos/motion.svg" width="64" height="64" alt="" /></a><br /><b>Motion</b><br />movement</td>
    <td align="center" valign="top" width="120"><a href="https://ui.aceternity.com"><img src="docs/logos/aceternity.svg" width="64" height="64" alt="" /></a><br /><b>Aceternity UI</b><br />spotlight</td>
  </tr>
</table>

**Backend**, in `backend/`

<table>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://nestjs.com"><img src="docs/logos/nestjs.svg" width="64" height="64" alt="" /></a><br /><b>NestJS</b><br />12, REST</td>
    <td align="center" valign="top" width="120"><a href="https://www.typescriptlang.org"><img src="docs/logos/typescript.svg" width="64" height="64" alt="" /></a><br /><b>TypeScript</b><br />6</td>
    <td align="center" valign="top" width="120"><a href="https://typeorm.io"><img src="docs/logos/typeorm.svg" width="64" height="64" alt="" /></a><br /><b>TypeORM</b><br />1</td>
    <td align="center" valign="top" width="120"><a href="https://www.postgresql.org"><img src="docs/logos/postgresql.svg" width="64" height="64" alt="" /></a><br /><b>PostgreSQL</b><br />17</td>
    <td align="center" valign="top" width="120"><a href="https://platform.claude.com"><img src="docs/logos/claude.svg" width="64" height="64" alt="" /></a><br /><b>Claude API</b><br />optional</td>
    <td align="center" valign="top" width="120"><a href="https://swagger.io"><img src="docs/logos/swagger.svg" width="64" height="64" alt="" /></a><br /><b>Swagger</b><br />API docs</td>
  </tr>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://opentelemetry.io"><img src="docs/logos/opentelemetry.svg" width="64" height="64" alt="" /></a><br /><b>OpenTelemetry</b><br />traces</td>
    <td align="center" valign="top" width="120"><a href="https://www.jaegertracing.io"><img src="docs/logos/jaeger.svg" width="64" height="64" alt="" /></a><br /><b>Jaeger</b><br />shows the traces</td>
  </tr>
</table>

**Pipeline and tests**, in `ci/`

<table>
  <tr>
    <td align="center" valign="top" width="120"><a href="https://www.jenkins.io"><img src="docs/logos/jenkins.svg" width="64" height="64" alt="" /></a><br /><b>Jenkins</b><br />pipeline</td>
    <td align="center" valign="top" width="120"><a href="https://vitest.dev"><img src="docs/logos/vitest.svg" width="64" height="64" alt="" /></a><br /><b>Vitest</b><br />5</td>
    <td align="center" valign="top" width="120"><a href="https://www.docker.com"><img src="docs/logos/docker.svg" width="64" height="64" alt="" /></a><br /><b>Docker</b><br />Compose</td>
  </tr>
</table>

## Run it

You need Docker, and Node.js for the first line. The app takes about 500 MB of memory, Jenkins about 1 GB more.

```sh
node ci/env.mjs                 # writes .env with random passwords and your time zone
docker compose up -d --build
```

Open <http://localhost:3700>. The first start fills in a made-up lamp studio: files, documents, chats, letters and six
agents with a month of runs. Everyone in it signs in with `gloam-demo` (`SAMPLE_PASSWORD` in `.env`).

| Sign in as | Role | Good to try |
| --- | --- | --- |
| `mira@gloam.test` | Admin | Everything, also people, the plan and the log |
| `theo@gloam.test` | Admin | The tables and the sales numbers |
| `ada@gloam.test` | Member | Documents and pictures |
| `sam@gloam.test` | Member | The first day: three questions, then the app |

To start with your own workspace, leave `SAMPLE_PASSWORD` empty in `.env` before the first start. The first page then asks
for the admin.

| Address | What it is |
| --- | --- |
| <http://localhost:3700> | Gloam |
| <http://localhost:4700/api/docs> | Swagger |
| <http://localhost:16689> | Jaeger, the traces |
| <http://localhost:8089> | Jenkins, when started |

### Use Claude

Put an API key into `.env` as `ANTHROPIC_API_KEY` and run `docker compose up -d backend`. The models then show up under the
question field. The default is Claude Opus 5.6, which needs an organization with 30-day data retention.

## Where to start looking

Sign in as Mira.

1. Ask **“Which regions missed their target last quarter?”** You see the steps, the sums as a chart, and the file they come from.
2. **Agents** shows four letters that wait. Change one, approve it, and look at the next.
3. Open **Sales report** and press **Run now**. It reads the table again and writes a document.
4. **Studio** draws four pictures from a sentence. Pick one, then change its light and colours by hand.
5. Open a document and press **Make it shorter**. You see each change, word by word, and take only the ones you like.
6. **Voice**: ask aloud and hear the answer.
7. **Settings, Look** changes the sky, the colour of the buttons, and light or dark.

![An answer with its chart](docs/screens/chat.webp)

## How it works

```mermaid
flowchart LR
  B([Browser]) --> W[Next.js 3700] -->|/api, REST| N[NestJS 4700]
  N --> P[(PostgreSQL)]
  N --> E{Who answers?}
  E --> L[Built-in engine]
  E --> C[Claude API]
  T[Clock for the agents] --> N
  N -.-> J[Jaeger]
```

- **One REST API.** An answer is a normal `POST` whose response arrives piece by piece (`text/event-stream`). Closing the
  request stops the answer, and what was written is kept.
- **The built-in engine** is written rules, not a language model. It understands questions about tables, searches texts,
  counts, drafts letters and plans, and says so when it does not know.
- **Numbers are counted in code**, also when Claude answers: the model asks for a sum through a tool and gets the result.
- **Agents** run on a schedule in the time zone of the workspace. Each step is saved. Anything that leaves the workspace
  waits as an approval.
- **Pictures** are recipes of a few numbers. A small Three.js program draws them on your screen, so a picture takes a few bytes.
- **Documents** carry a version number. When two people save at once, the second one is told instead of overwriting.

![Agents](docs/screens/agents.webp)

## Jenkins

Jenkins runs in its own container and sets itself up from files.

```sh
docker compose --profile ci up -d --build jenkins
```

1. Open <http://localhost:8089> and sign in with `JENKINS_USER` and `JENKINS_PASSWORD` from `.env`.
2. Open the job **gloam** and press **Build with Parameters**. Turn **DEPLOY** on only when the new version should also go live on port 3700.
3. Open the build. **Pipeline Overview** shows the stages, **Tests** lists every test.

![The pipeline in Jenkins](docs/screens/jenkins.webp)

| Stage | What it does |
| --- | --- |
| Source | Copies this folder, also what is not committed yet. `.env` stays out. |
| Check images | Builds the images the checks run in |
| Checks | Both sides at the same time: lint, types and unit tests. Then the API tests start the real server on an empty PostgreSQL. |
| Images | Builds both images, tagged with the build number |
| Smoke test | Starts a second copy of the app, opens every page, asks a question, stops an answer, and checks who may see what |
| Deploy | Only with **DEPLOY** on. Swaps the running app for the new images. The data stays. |

A red stage stops the build. To go back to an older build that was deployed, use its number:
`IMAGE_TAG=8 docker compose up -d --no-build`.

**Keep it private.** This Jenkins can control Docker, which is as strong as an administrator. It only listens on
`localhost`. On Linux also set `DOCKER_GID` in `.env`.

## Swagger and traces

<http://localhost:4700/api/docs> lists every address with its fields. Open `POST /api/auth/login`, press **Try it out** and
sign in. After that the other calls work too, because the browser keeps the cookie.

![Swagger](docs/screens/swagger.webp)

Open <http://localhost:16689>, pick `gloam-api` and press **Find Traces** to see each request with its SQL.

![One request in Jaeger](docs/screens/jaeger.webp)

## Work on the code

You need Node.js 24. Keep the database from Docker and stop the other two: `docker compose stop frontend backend`.

```sh
cd backend && npm install && npm run build
set -a && . ../.env && set +a
DATABASE_URL="postgres://gloam:$POSTGRES_PASSWORD@localhost:5438/gloam" npm start
cd frontend && npm install && npm run dev         # in a second terminal, http://localhost:3700
```

`npm run check` in each folder runs lint, types and unit tests. `npm run test:api` in `backend/` starts the server on
databases of its own and removes them again. It needs `DATABASE_URL` and a build.

- `backend/src/engine/` holds the built-in engine and the one for Claude, behind the same interface.
- `backend/src/core/` holds rules without a database: tables, time zones, schedules, texts.
- `backend/src/views.ts` holds what the API answers with. `npm run types` copies it to the web app.
- `frontend/src/store/` holds the RTK Query calls, and the answers that are being written.
- `frontend/src/components/three/` holds the sky, the voice and the pictures.
- `frontend/src/features/landing/` is the front page: scrolling moves the clock.

## More pictures

| | |
| --- | --- |
| ![Front page in the morning](docs/screens/landing.webp) | ![Front page in the afternoon](docs/screens/landing-studio.webp) |
| ![Front page at night](docs/screens/landing-night.webp) | ![Sign in](docs/screens/login.webp) |
| ![Studio](docs/screens/studio.webp) | ![Voice](docs/screens/voice.webp) |
| ![Library](docs/screens/library.webp) | ![A document](docs/screens/document.webp) |
| ![Projects](docs/screens/projects.webp) | ![A project](docs/screens/project.webp) |
| ![One agent](docs/screens/agent.webp) | ![One run](docs/screens/run.webp) |
| ![Mail](docs/screens/mail.webp) | ![Usage](docs/screens/usage.webp) |
| ![Dark mode](docs/screens/home-dark.webp) | ![Usage in dark mode](docs/screens/usage-dark.webp) |

On a phone:

| | | | |
| --- | --- | --- | --- |
| ![Home](docs/screens/phone-home.webp) | ![A chat](docs/screens/phone-chat.webp) | ![Studio](docs/screens/phone-studio.webp) | ![Front page](docs/screens/phone-landing.webp) |

## What it does not do

- The mailbox is a sample. No letter leaves the app, also after your yes.
- The part for Claude is tested against a stand-in server, not against the real API with a paid key.
- Pictures come from code with six kinds of shapes, not from an image model.
- Voice uses the speech of the browser. Chrome sends the sound to Google to turn it into text, and Firefox cannot listen.
- An invitation is a link that you send yourself. Plans have limits but no payment.
- Texts, tables and code are read. PDF and Word files can be stored, but answers do not look inside.
- `docker compose down -v` deletes all data. The next start writes the sample again.

## Credits

- The idea and the mood start from [Mo AI](https://ui8.net/mamdism/products/mo-ai---workspace-ui-kit-with-code), a UI kit by Mamdism. No file of it is used here. All code, texts and the logo were made for Gloam.
- [Liquid Glass](https://21st.dev/@suraj-xd/components/liquid-glass) by suraj-xd on 21st.dev, and Spotlight from [Aceternity UI](https://ui.aceternity.com), changed to fit.
- [shadcn/ui](https://ui.shadcn.com): the basic parts and the charts, on [Recharts](https://recharts.org).
- Logos belong to their owners. Most shapes come from [Simple Icons](https://simpleicons.org) and [Devicon](https://devicon.dev).
