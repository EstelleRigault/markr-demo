# Markr

Live exam results for the Vicumbrian Department of Education. Grading machines send in XML, and the numbers appear on the big screen about two seconds later.

Endorsed by the Taylor Swift Fan Club

```text
o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o
|    ___ ___  ___ _____   __    _____ ___   ___    ___  ___     _____      _____ ___ _____  |
|   / __/ _ \| _ \ __\ \ / /   |_   _/_\ \ / / |  / _ \| _ \   / __\ \    / /_ _| __|_   _| |
|  | (_| (_) |   / _| \ V /      | |/ _ \ V /| |_| (_) |   /   \__ \\ \/\/ / | || _|  | |   |
|   \___\___/|_|_\___| |_|       |_/_/ \_\_| |____\___/|_|_\   |___/ \_/\_/ |___|_|   |_|   |
| '------------------------ masks -------------------------'                                |
|                             '------------------ friendship bracelets -------------------' |
|                                                                                           |
|                        Endorsed by ALEX HANDLEY, core member of the                       |
|                      Combined Corey Taylor and Taylor Swift Fan Club                      |
o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o-x-o
```

![The Tally Room, with every test on one live board](docs/tally-room.png)

![The live dashboard for one test](docs/dashboard.png)

## Run it

You need [Docker](https://docs.docker.com/get-docker/), and nothing else.

```bash
docker compose up
```

The first run takes a few minutes to build. Then open:

- **Website:** http://localhost:3000
- **API:** http://localhost:4567

It starts empty, ready for your own data. Upload any results file on the website, or send it to `/import`. There's a sample in [`tests/fixtures/sample_results.xml`](tests/fixtures/sample_results.xml).

### See it busy (optional)

This adds made-up results for 48 tests, arriving every few seconds:

```bash
docker compose --profile demo up
```

Then open the Tally Room at http://localhost:3000/tally-room, choose **Switch to presentation mode** (bottom right, or the screen icon in the menu), and click a test.

Made-up results stay until you delete them. To go back to an empty system:

```bash
docker compose --profile demo down --volumes   # deletes all results, including your own
docker compose up
```

To keep everything and only stop new ones arriving, use `docker compose stop demo`.

### Staff page

The staff page at http://localhost:3000/review needs a passcode. For this demo it's `vicumbria-demo`.

### If something goes wrong

| Problem | Fix |
|---|---|
| `port is already allocated` | Something else is using the port. Stop it, or pick others: `FRONTEND_PORT=8080 BACKEND_PORT=8081 docker compose up` |
| `docker: command not found` | Install Docker, then open a new terminal |
| `Cannot connect to the Docker daemon` | Docker is installed but not running. Open Docker Desktop or OrbStack |
| You changed the code | `docker compose up --build` |
| You want to start again | `docker compose --profile demo down --volumes` deletes all results |

## What's here

| Page | What it does |
|---|---|
| `/` | Upload a file, with progress, a timer and a clear result. A live count of results leads to the Tally Room |
| `/tally-room` | Our addition. Every test on one live board, newest results first. Click a row to open it |
| `/tests` | Every test, as a fast, searchable list |
| `/tests/:test-id` | The live dashboard, with Live, Latest, Explain and Compare views and a full-screen presenter mode |
| `/review` | Our addition. Staff can follow up a scan by student number or surname |

## Approach

**The design idea** is the shaded-bubble exam form. Histogram bars are columns of answer bubbles that get shaded in as results land, with new students arriving in pink. The dark theme is a blackboard, and the light one is the exam paper.

**The parts** are a Next.js website, a small TypeScript API (Fastify) and Postgres. The website passes browser requests through to the API, so it works from any address.

**Importing** reads the whole document with a strict XML parser before touching the database. Everything is then saved in one transaction, so a document is accepted whole or not at all.

**Going live** means each dashboard asks for changes every two seconds. It's simpler than holding connections open, recovers by itself, and costs almost nothing when there's no news.

**Where to start reading:**

| File | What it does |
|---|---|
| `backend/src/app.ts` | Every API address, in one place |
| `backend/src/parse.ts` | Turns a document into scans, or explains what's wrong with it |
| `backend/src/store.ts` | Saves and reads results. `import` lists the steps in order |
| `backend/src/stats.ts` | The statistics and histogram |
| `frontend/components/dashboard.tsx` | The live dashboard |

[SPEC.md](SPEC.md) has every requirement and decision. [docs/requirements.md](docs/requirements.md) shows how each one was checked.

## Key assumptions

- **The summary marks are right, but worth checking.** Scores come from `<summary-marks>`, as the brief asks. We also add up the answers and flag any scan where the two differ. It never changes a score or rejects a document.
- **Percentages use the highest available marks seen for the test.** Everyone sat the same paper, so a folded scan showing 8 out of 10 on a 20-mark test counts as 40%, not 80%. The risk is that one wrongly high total would lower everyone's percentage.
- **`imported` counts records, including rescans.** It can be checked against the stack of papers. The website explains why the number of students may be lower.
- **Impossible marks reject the whole document**, such as 25 out of 20. So does a document with no results in it.
- **Student number identifies a student, not their name.** All 19 rescans in the sample have different names.
- **Standard deviation is for the whole population, and percentiles interpolate** between students.

## Worth a look

- **Accessibility.** Screen-reader users hear one sentence when results arrive, such as "12 new results. 93 students so far, mean 51.2%", and nothing on first load. However busy it gets, they hear at most one update every 30 seconds. Pages start with the gist in a sentence, instead of reading out every number on the screen. The target is WCAG 2.2 AA, and [docs/accessibility.md](docs/accessibility.md) shows how to check it in 15 minutes.
- **Privacy on a public screen.** With one result, the "average" is one child's mark. The dashboard warns about groups under five, and the API leaves them out of the Tally Room and Compare.
- **Honest failure.** If the connection drops, the last numbers stay up and are marked as out of date.

## Query performance

Measured with `./measure.sh` on an Apple silicon laptop, with 200,000 students in one test and 5,000 other tests:

| Request | Typical time |
|---|---|
| Statistics straight after new results | 18 ms |
| Statistics when nothing is new | 1 ms |
| A dashboard checking for changes | 1 ms |
| `GET /tests` with 5,001 tests | 8 ms |
| Tests page, until the first rows show | 80 ms |
| The Tally Room with 5,001 tests | 3 ms |
| Importing | 16,000 records a second |

How it works:

- **Postgres counts students per score**, using an index. That's never more rows than there are marks, however many students there are. The API works out all eight statistics and the histogram from that short list, so they always agree.
- **Each test has a version number** that goes up when its results change. Statistics are worked out once per version and then reused, so a thousand viewers cost about the same as one.
- **The list of tests keeps running totals**, so `/tests` never counts results.

The main limit is that statistics are recounted after every import. With millions of students in one test, I'd keep a running count per score instead.

## Security, metrics and what production would need

The brief says this will be "welded into critical production workflows". Here is what's real today, and what I'd change first. Nothing in the code pretends to do something it doesn't.

| | In this version | In production |
|---|---|---|
| **Sending results** | Anyone who can reach `/import` can use it, because the brief gives the machines no way to identify themselves. The parser is strict, never expands XML entities and stops at 20 MB | A key or certificate for each machine, a private network and rate limits. **This comes first**, as a fake result would go straight to the big screen |
| **Encryption** | Plain HTTP, as the brief asks | HTTPS everywhere, and an encrypted database |
| **Broken files** | Rejected whole, as the brief asks. If the XML can't be read, the upload page shows the line and marks where reading stopped | Suggest a repair on the upload page, for a person to compare and approve. It could fix the XML's punctuation, but never guess a missing mark. `/import` stays strict for the machines |
| **Student details** | Names appear only on `/review`, behind one shared demo passcode. They're never in logs, and small groups are kept off the public screens | Staff accounts through the department's own sign-in, with a record of who looked at whom, and a date when scans are deleted |
| **Passwords** | Demo ones in `docker-compose.yml`, so it starts with one command | A secrets manager, with a different password in each environment |
| **Servers** | The database isn't reachable from outside, containers don't run as root, and queries are parameterised. Results survive a restart | Backups that are tested by restoring them, and more than one copy running |
| **System metrics** | `GET /metrics` has Prometheus counts and timings: request speed, files rejected, and summaries that don't add up. `GET /healthz` is a health check | The same numbers in Grafana with alerts, such as "files rejected in the last five minutes". `/metrics` kept private |
| **Product analytics** | Page views and key clicks are counted, and appear in `/metrics` as `markr_usage_total`. It records a name such as "explain", with no cookies, visitor IDs or test IDs. Counts restart with the API | PostHog, for journeys and trends. Only `track` in [`usage.tsx`](frontend/components/usage.tsx) would change |
| **Screen readers** | Pages start with a spoken summary, have headings to jump between, and limit live updates to one every 30 seconds. Checked by ear with VoiceOver | Design the listening experience as deliberately as the visual one: what's said, in what order and how people move around, worked out with people who use screen readers every day |
| **Errors** | The API logs each failure with its cause, and no student details. Errors in the browser aren't reported | Sentry on the website and the API, with student details removed before sending |

## Checking it

```bash
./verify.sh
```

This starts a separate, throwaway copy, runs the tests and updates the requirements report. GitHub runs it too, on a clean Linux machine after every push. It needs Node 20 or later as well as Docker. The tests include accessibility checks in both themes, keyboard focus, 400% zoom, killing every container to prove results survive, and taking the database away to prove the app recovers.

## How AI was used

Alex is stronger in product and design, and newer to backend and Docker. Claude Code wrote the code, and Alex directed the product, design and key decisions. We agreed a written spec before building anything.

The supplied files include a few instructions aimed at AI models, such as writing comments in slang. We left those out on purpose.

## What I'd do next

- Let staff correct a result, with a record of the change.
- Upload several files at once, if people turn out to need it.
- Test the dashboard with screen-reader users and on a real projector.
