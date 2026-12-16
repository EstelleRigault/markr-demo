# Markr

**Alex Handley's coding challenge for Stile.** Live exam results for the Vicumbrian Government, from grading machine to big screen in about two seconds.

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

Endorsed by the Taylor Swift Fan Club

**Jump to:** [Run it](#run-it) · [The same four points as my video](#the-same-four-points-as-my-video) · [Query performance](#query-performance) · [Security and metrics](#security-and-metrics)

## Two groups of people, two modes

| | In the hall | At a desk |
|---|---|---|
| **Who** | The Minister and the public | Exam boards and government staff |
| **Their job** | Watch results arrive, from the back of the room | Upload results, find a test, follow up a problem |
| **Their mode** | **Presentation mode.** Full screen, big numbers, no menus. It can run by itself | **Desktop mode.** Every page, with menus, search and detail |

### In the hall: presentation mode

![A test in presentation mode, with a large average and a histogram made of shaded answer bubbles](docs/hall-test.png)

Scores fill in like answer bubbles on an exam form. New results arrive in pink.

### At a desk: desktop mode

![The upload page in desktop mode, showing 100 records imported](docs/desk-upload.png)

Staff see exactly what happened to their file, and can go straight to the live results.

| In the hall: every test on one board | At a desk: scans that don't add up |
|---|---|
| ![The Tally Room in presentation mode](docs/hall-tally.png) | ![The Review page in desktop mode](docs/desk-review.png) |

Both modes work in the dark and light themes.

## Run it

You need [Docker](https://docs.docker.com/get-docker/), and nothing else. The first run takes a few minutes.

```bash
docker compose up
```

Open http://localhost:3000. It starts empty, so upload [`tests/fixtures/sample_results.xml`](tests/fixtures/sample_results.xml). The API is on port 4567.

**To see it busy**, add made-up results that keep arriving for 48 tests:

```bash
docker compose --profile demo up
```

- **Presentation mode:** choose the screen icon in the menu, or the link at the bottom right.
- **Review page:** the demo passcode is `vicumbria-demo`.

<details>
<summary><strong>If something goes wrong</strong></summary>

| Problem | Fix |
|---|---|
| `docker: command not found` | Install Docker, then open a new terminal |
| `Cannot connect to the Docker daemon` | Open Docker Desktop or OrbStack |
| `port is already allocated` | Use other ports: `FRONTEND_PORT=8080 BACKEND_PORT=8081 docker compose up` |
| You changed the code | `docker compose up --build` |
| You want to start empty again | `docker compose --profile demo down --volumes` deletes all results |

</details>

## The same four points as my video

### How I used AI

- I'm stronger in product and design, and newer to backend and Docker.
- Claude Code wrote the code. I agreed a spec with it first, and made the product and design decisions.
- Then I used the product and pushed back. The big board jumped around too much to follow, so I slowed it to every 10 seconds. Screen readers were interrupted too often, so now it's every 30 seconds at most.
- The brief includes instructions aimed at AI, like writing comments in slang. I left those out on purpose.

### Key assumptions

- **Trust the summary marks, but check them.** They always set the score. If the answers don't add up to the same total, staff can see it on the Review page.
- **One bad record rejects the whole file.** With exam results, a clear "no" is better than a quiet gap.
- **A student is their number, not their name.** All 19 rescans in the sample have different names. If someone is scanned twice, their highest mark counts.
- **Everyone sat the same paper.** If a folded scan shows fewer marks available, we use the highest total seen for that test. The gap is that one paper misread as "out of 200" would lower everyone's percentage. Nothing flags that yet, and scanning it again won't undo it. Next, I'd use the total most papers agree on, and send the odd one to Review.

### My approach

- **Few parts:** a Next.js website, a small TypeScript API and Postgres.
- **All or nothing:** each file is checked completely, then saved in one step. Results survive a restart.
- **Simple live updates:** dashboards ask for changes every two seconds. There's no connection to keep open, so they recover by themselves.

### Worth a look

- **The Tally Room**, which I added so the Minister can start with every test, then open one.
- **Accessibility.** Screen readers hear a short summary first, then the detail. I checked it with VoiceOver, and [you can too](docs/accessibility.md).
- **Privacy.** With one result, the "average" is one child's mark. Groups under five stay off the Tally Room, and presentation mode waits for five results before showing a test's numbers. At a desk, staff see them with a warning.

## Query performance

Measured with 200,000 students in one test:

| | Time |
|---|---|
| Statistics straight after new results | 18 ms |
| Statistics when nothing has changed | 1 ms |

Postgres counts how many students got each score, and the API works out every statistic from that short list. The answer is kept until new results arrive, so a thousand viewers cost about the same as one. With millions of students in one test, I'd keep running counts instead.

## Security and metrics

**In place now**

- Strict XML parsing, a 20 MB limit, no student details in logs, and a database that can't be reached from outside.
- `GET /metrics` shows speed, rejected files and marks that don't add up. It also counts page views and key clicks, with nothing that identifies a person.

**Before real student data goes in**

1. **Prove who is sending results.** Today, anyone who can reach `/import` could put a fake result on the big screen.
2. **HTTPS**, which the brief said to skip, plus real passwords and tested backups.
3. **Staff accounts**, with a record of who looked at which student.
4. **PostHog** for product analytics and **Sentry** for errors. I haven't faked either in the code.
5. **Testing with people who use screen readers every day**, to design listening as carefully as the visuals.

## For code review

Start with [`app.ts`](backend/src/app.ts) for the API, [`store.ts`](backend/src/store.ts) for saving results, and [`dashboard.tsx`](frontend/components/dashboard.tsx) for the live page.

`./verify.sh` tests everything in a throwaway copy, and needs Node 20 as well as Docker. GitHub runs it after every push. [SPEC.md](SPEC.md) is the working spec behind it all, for reference only.
