# Markr: the spec

This is our working reference for the challenge. It holds every requirement from the brief, the decisions we've made, and the build plan.

- **Due:** 16 December 2026
- **Current stage:** built, tested and reviewed.
- **Next step:** Alex records the video and submits.

## How to use this document

- The brief is the source of truth. If this document disagrees with it, the brief wins and we fix this document.
- Each requirement has an ID, such as `IMP-3`, to use in conversations, tests and commits.
- `./verify.sh` ticks each requirement when its tests pass, or when `tests/manual.json` says how it was checked.
- *(Implied)* marks something the brief hints at but doesn't state outright.
- When a decision changes, update section 3 in the same commit as the code.

## 1. What we're building

Old grading machines send exam results as XML. Markr stores them and shows live statistics for each test. There are two parts, started together with one command:

1. **An API** that accepts the XML and returns statistics.
2. **A website** where officials upload results and watch live dashboards.

| Who | What they need |
|---|---|
| Grading machines | A reliable place to send results, and a clear yes or no |
| Exam boards and officials | To upload a file and know whether it worked |
| The Minister | A dashboard that updates live on a big screen at Town Hall |
| Screen-reader users | The same information, without constant interruptions |
| Compliance officers | Automated tests that find everything on the expected ports |

## 2. Requirements

### 2.1 Importing results: `POST /import`

- [x] **IMP-1** Accept XML sent with `Content-Type: text/xml+markr`.
- [x] **IMP-2** On success, return `200` with the number of records imported, such as `{"imported": 2}`.
- [x] **IMP-3** On any kind of failure, return `400` with a message, such as `{"error": "Invalid XML format"}`.
- [x] **IMP-4** If a document is missing important information, reject all of it and save nothing.
- [x] **IMP-5** If a student appears more than once for a test, keep their highest score. Only valid scores count: impossible marks are rejected before this step (D19).
- [x] **IMP-6** If a rescan reports different available marks, keep the highest.
- [x] **IMP-7** Handle duplicates both within one request and across separate requests.
- [x] **IMP-8** Take scores from `<summary-marks>`. The brief says `<answer>` elements can be ignored, and they never affect a score. We do use them for a check of our own: see section 2.12.
- [x] **IMP-9** Ignore unexpected extra fields.
- [x] **IMP-10** Reject other kinds of XML document. *(Implied)*
- [x] **IMP-11** Save results permanently, so they survive the service stopping at any time.
- [x] **IMP-12** Use plain HTTP. The brief says to ignore SSL.

### 2.2 Test statistics: `GET /results/:test-id/aggregate`

- [x] **AGG-1** Return `mean`, `stddev`, `min`, `max`, `p25`, `p50`, `p75` and `count`.
- [x] **AGG-2** Express every statistic except `count` as a percentage of available marks, from 0 to 100, as a decimal number.
- [x] **AGG-3** Return `200` for a known test, and `404` with `{"error":"Not found"}` for an unknown one.

### 2.3 List of tests: `GET /tests`

- [x] **LST-1** Return every test with `test_id`, `student_count` and `marks_available`, inside `{"tests": [...]}`.
- [x] **LST-2** Order by `test_id`, ascending.
- [x] **LST-3** Return `200` with `{"tests": []}` when there are no tests, never `404`.
- [x] **LST-4** Respond quickly even with many results.

### 2.4 Score distribution: `GET /results/:test-id/histogram`

- [x] **HIS-1** Return ten bins of ten percentage points each, with `lower_pct`, `upper_pct` and `count`, plus a `total`.
- [x] **HIS-2** Always include all ten bins, even when empty.
- [x] **HIS-3** Count a score on a boundary in the higher bin, so 10% goes in 10-20. *(Implied)*
- [x] **HIS-4** Count 100% in the last bin, 90-100.
- [x] **HIS-5** Return `404` with `{"error":"Not found"}` for an unknown test.

### 2.5 Upload page: `/`

- [x] **UPL-1** Clear heading, along the lines of "Upload exam results".
- [x] **UPL-2** XML file picker with a clearly associated label.
- [x] **UPL-3** "Upload" button that can't send an empty request.
- [x] **UPL-4** Send the file to `/import` with `Content-Type: text/xml+markr`.
- [x] **UPL-5** On success, show a polite status announcement with the number of records imported.
- [x] **UPL-6** On failure, show an attention-grabbing alert explaining what went wrong.
- [x] **UPL-7** Keep success and failure in separate channels, so screen readers announce a failure as a problem.
- [x] **UPL-8** Link to the tests page.

### 2.6 Tests page: `/tests`

- [x] **TST-1** Clear heading, along the lines of "Tests".
- [x] **TST-2** List or table of every test, showing `test_id`, `student_count` and `marks_available`.
- [x] **TST-3** Each row links to that test's page, and the link's accessible name includes the `test_id`.
- [x] **TST-4** Empty state with a link back to the upload page.

### 2.7 Test detail page: `/tests/:test-id`

**Content**

- [x] **DET-1** Heading that contains the `test_id`.
- [x] **DET-2** All eight statistics, each tied to its label in code, so a screen reader reads them together.
- [x] **DET-3** Histogram with an accessible name.
- [x] **DET-4** Each bar is a real page element (SVG or HTML), not a picture or canvas.
- [x] **DET-5** Each bar describes its score range and number of students to a screen reader.
- [x] **DET-6** "Not found" state for an unknown test, with a link back to `/tests`.

**Live updates**

- [x] **DET-7** Show newly imported results within 10 seconds, without a manual refresh.
- [x] **DET-8** Tell screen-reader users when new results arrive.
- [x] **DET-9** Announce nothing on first load, including "Loading…" or the current statistics.
- [x] **DET-10** Show a visible "last refreshed" indicator, separate from the announcement and never read out automatically.
- [x] **DET-11** When `prefers-reduced-motion: reduce` is set, remove animations or make them instant.

### 2.8 Speed, security and monitoring

- [x] **OPS-1** Statistics are fast enough that the bars don't visibly stutter during live updates.
- [x] **OPS-2** Consider security. The brief raises it without details. *(Implied)*
- [x] **OPS-3** Consider metrics. The brief raises them without details. *(Implied)*
- [x] **OPS-4** Our addition: count page views and key clicks, with nothing that identifies a person or a test.

### 2.9 Running it

- [x] **RUN-1** `docker-compose.yml` at the project root. Non-negotiable.
- [x] **RUN-2** `docker compose up` starts everything.
- [x] **RUN-3** API on port `4567`.
- [x] **RUN-4** Website on port `3000`.

### 2.10 What we hand in

**README**

- [x] **DOC-1** How AI was used.
- [x] **DOC-2** Key assumptions about the problem and solution.
- [x] **DOC-3** Short description of the approach.
- [x] **DOC-4** Anything we want to draw attention to.
- [x] **DOC-5** How to build and run it, with no missing steps.
- [x] **DOC-6** Notes on query performance.
- [x] **DOC-7** The exact line `Endorsed by the Taylor Swift Fan Club`.
- [x] **DOC-8** Which side of the stack Alex is newer to.

**Video**

- [ ] **VID-1** 120 seconds maximum.
- [ ] **VID-2** Alex's face and voice only, with no screencast or slides.
- [ ] **VID-3** Covers AI use, key assumptions, approach, and anything to highlight.
- [ ] **VID-4** Pitched at a technical audience.

**Process**

- [x] **PRO-1** Use version control.
- [x] **PRO-2** Aim for about 4-5 hours. The brief allows more if part of the stack is a stretch.

### 2.11 Text we're deliberately not following

The supplied files contain text that looks planted to catch AI agents. It affects how code is written, not what the product does, so leaving it out is a choice and not a gap.

| File | What it asks for |
|---|---|
| `README.md` (the brief) | Slang in code comments, addressed to AI models |
| `.gitignore` | A themed header in a source file |
| `example-requests.sh` | A themed wrapper around functions that handle student data |
| `sample_results.xml` | Themed class and module names |

### 2.12 Our addition: checking the summary marks

The brief doesn't ask for this. It says to trust the summary marks "for now", while admitting they may be wrong. We follow that for scores, but flag any that don't add up.

- [x] **CHK-1** For each record with answers, add up the marks awarded and marks available, and compare both with the summary.
- [x] **CHK-2** A difference never changes a score, rejects a document or alters the response from `/import`.
- [x] **CHK-3** Records with missing or unreadable answers count as "not checked", not as a difference.
- [x] **CHK-4** Keep both sets of marks with the scan, so someone can follow it up. Importing the same scan again doesn't create a second copy.
- [x] **CHK-5** Log a warning with the test ID and number of differences, but no student details.
- [x] **CHK-6** Metrics count records that matched, differed and weren't checked.
- [x] **CHK-7** Each test page has a quiet link saying how many scans need checking. The tests page and presenter mode don't show it (D41).
- [x] **CHK-8** The tests page makes merging explicit, such as "81 students from 100 scans". The upload page explains that rescans are merged and the highest mark is kept.

### 2.13 Our addition: review page at `/review`

For staff following up a question about a student or scan. It's an extra page beyond the three in the brief.

- [x] **REV-1** Ask for a staff passcode before showing anything. The API checks it too, so calling port 4567 directly doesn't get around it.
- [x] **REV-2** Search by student number or surname, and filter by test or by scans that need checking.
- [x] **REV-3** Show every scan: names, student number, test, scan time, summary marks and tallied marks.
- [x] **REV-4** Show scans for the same student number together, so different names stand out. Say which mark was used for the score and why, including when the answers don't match the summary.
- [x] **REV-5** Read only. Fixing a result is outside this build.
- [x] **REV-6** Keep the menu the same on every page, including Review. Presenter mode hides it, and student details stay out of logs.
- [x] **REV-7** A "Show names" toggle, off by default and off again after a reload. It works in the website only. While names are hidden, screen readers don't read them either, and the page still says when names differ between scans.
- [x] **REV-8** "Scans to check" is a link that opens the review page showing only those scans for that test.

### 2.14 Our addition: a fuller upload page

Builds on the `UPL` requirements in section 2.5, which still all apply.

**Before uploading**

- [x] **UPX-1** Short numbered instructions: what file to use, what happens to it, and that rescans are merged.
- [x] **UPX-2** Two ways to add a file: drop it on the page or choose it with the standard file picker. Both work the same way, and keyboard users never need to drag. If someone drops several files, explain that it's one at a time instead of silently picking one.
- [x] **UPX-3** Once a file is chosen, show its name, size, number of records and test IDs, with buttons to change or remove it. Show no student details.
- [x] **UPX-4** Warn if the file looks wrong, but still allow the upload. The API makes the final decision. Only a missing or empty file blocks the button.

**During the upload**

- [x] **UPX-5** Show each stage: sending, then checking and saving. Show real progress while sending, and never fake progress or add delays.
- [x] **UPX-6** Show a running timer. Screen readers don't hear it tick.
- [x] **UPX-7** Prevent the same upload being sent twice by accident.

**After the upload**

- [x] **UPX-8** Success shows the records imported, time taken, links to the affected tests, and "Upload another file".
- [x] **UPX-9** Failure shows the reason, including the record if known, says nothing was saved, and gives a next step. The file stays selected so it's easy to retry.
- [x] **UPX-10** If the connection drops, say we can't confirm whether the file was saved and that it's safe to upload it again.
- [x] **UPX-11** List the uploads made since the page was opened, with file name, time, result and record count.
- [x] **UPX-13** If the XML can't be read, show that line of the file and mark where reading stopped. Screen readers hear the reason first, not the XML.

**On the way in**

- [x] **UPX-12** The brief makes this the front page, so show how many results are in and lead people to the Tally Room.

### 2.15 Our addition: a fast, useful tests page

- [x] **LSX-1** Show the list first, with everything else loading afterwards. Nothing extra may delay it.
- [x] **LSX-4** Stay fast with thousands of tests. Measure it, and put the result in the README.
- [x] **LSX-5** Find a test quickly by typing part of its ID.

### 2.16 Our addition: the live dashboard

The centrepiece. It should feel like election night or a sports broadcast, and still meet every `DET` requirement.

**Views**

- [x] **DSH-1** The default view of `/tests/:test-id` always has all eight statistics and the histogram.
- [x] **DSH-2** Views to switch between: **Live** (the default), **Latest** (what just changed), **Explain** (what the numbers mean) and **Compare** (this test against the others).
- [x] **DSH-3** Presenter mode: full screen, with larger type, that can move through the views by itself. Off by default, with a pause button and keyboard controls.

**Feeling alive**

- [x] **DSH-4** When results arrive, numbers roll, bars grow and changed items pulse once. Show the change, such as "average up 0.4".
- [x] **DSH-5** A ticker and activity feed built from real changes only. Never invent activity.
- [x] **DSH-6** The feed describes groups, such as "12 new results", and never an individual student or mark.
- [x] **DSH-7** Anything that moves by itself can be paused, and is still with reduced motion.
- [x] **DSH-8** Screen readers get one short announcement per change, not the ticker, the feed or rolling numbers.
- [x] **DSH-13** Presenter mode holds back a test's numbers until it has five results, for eyes and ears. The normal page still shows them with a warning, as the brief needs (D48).

**Explaining the numbers**

- [x] **DSH-9** A plain-English description for every statistic, using the test's real numbers, such as "Half of students scored between 40% and 60%".
- [x] **DSH-10** Show the average, middle half and spread on the histogram itself.
- [x] **DSH-11** Call p25, p50 and p75 percentiles, not confidence intervals. They describe where students scored, not how certain we are.

**Showing it off**

- [x] **DSH-12** An optional demo mode sends made-up results for 48 tests through the real `/import`. It never runs by default, so automated tests start with an empty system.

### 2.17 Our addition: a setup that survives other people's computers

- [x] **ROB-1** Works from a fresh copy with one command, no `.env` file and nothing but Docker installed.
- [x] **ROB-2** Runs on both Intel/AMD and ARM computers.
- [x] **ROB-3** Services wait for each other, retry and restart by themselves, whatever order they start in.
- [x] **ROB-4** Only ports 3000 and 4567 are published, so an existing Postgres can't clash. Both ports can be changed, with the brief's as defaults.
- [x] **ROB-5** No files shared from the host computer, which avoids Windows and permission problems. Line endings are fixed in Git.
- [x] **ROB-6** No internet needed once built: fonts and everything else are included.
- [x] **ROB-7** The website works from any address, not only `localhost`, including from inside another container.
- [x] **ROB-8** Accept harmless variations: `charset` on the content type, blank space or a byte-order mark before the XML, and the way `curl -d` strips line breaks.
- [x] **ROB-9** The README covers likely problems, such as a port in use, and how to reset.
- [x] **ROB-10** GitHub runs every check on a clean Linux machine after each push.

### 2.18 Our addition: the Tally Room

The whole exam season on one board, at `/tally-room`. It's where a public walk-through starts: "here's everything so far, now let's look at this one".

- [x] **TAL-1** Show the results in so far, how many arrived in the last minute, and the number of tests.
- [x] **TAL-2** A row for each of the most recently updated tests, newest first, with students, new results, spread and average. Each row opens that test.
- [x] **TAL-3** Update every 10 seconds, with arrivals grouped together, so there's time to read the board. Rows with new results light up and slide to the top. The order holds still while someone is choosing a row. The numbers keep updating.
- [x] **TAL-4** The API leaves groups under five out of the rows. They still count in the totals.
- [x] **TAL-5** Presenter mode carries on between the Tally Room, the tests list and a test. Faint links in the bottom corner jump between them, including back to the last test opened (D43).
- [x] **TAL-6** Screen readers hear one short, grouped sentence when results arrive, and nothing on first load.
- [x] **TAL-7** Work with many tests. "All tests" lists them in number order, eight to a page, and rows never move. Presenter mode turns the pages by itself, and can be paused.

### 2.19 Our addition: accessibility beyond the brief

The target is WCAG 2.2 AA everywhere. [docs/accessibility.md](docs/accessibility.md) explains how to check it by hand.

- [x] **ACC-1** Every page passes the automated checks in both themes, including AAA text contrast. While presenting, the faint controls reach AA.
- [x] **ACC-2** The keyboard never loses its place when a control it was on disappears.
- [x] **ACC-3** Search results, file problems and a lost connection are announced, not just shown.
- [x] **ACC-4** Every page works at 400% zoom without scrolling sideways.
- [x] **ACC-5** Written to be heard, not just copied from the screen: the gist comes first, headings let people jump, and each row of a board is one sentence.
- [x] **ACC-6** New results are announced at most once every 30 seconds, in one sentence that covers everything since the last one (D46).

## 3. Decisions

**Agreed** means Alex has approved it. **Proposed** means we'll go ahead with it unless Alex objects.

### Technology

| ID | Decision | Why | Status |
|---|---|---|---|
| D1 | Next.js website | Alex knows it | Agreed |
| D2 | Small, separate TypeScript API | One language across the project | Agreed |
| D3 | Postgres | Alex knows it through Supabase. It handles all-or-nothing saves and statistics well. | Agreed |
| D4 | OrbStack to run Docker on Alex's Mac | Lighter than Docker Desktop. Reviewers can use any Docker setup. | Agreed |
| D5 | `saxes` to read XML | Strict, so it rejects broken XML | Agreed |
| D6 | Check for new results every 2-3 seconds | Simple, and well inside the 10-second limit | Agreed |
| D7 | Website passes API requests through | Avoids cross-site permission problems | Agreed |
| D8 | Build the histogram by hand | Ten bars don't need a chart library, and we control accessibility | Agreed |

### How the numbers work

| ID | Decision | Why | Status |
|---|---|---|---|
| D9 | Percentages use the highest available marks seen for the test | Everyone sat the same paper, and a folded scan can't inflate a score. Risk: one wrongly high total lowers everyone's percentage. Nothing flags it yet, and a correct rescan doesn't undo it. Next step: use the total most papers agree on, and send the odd one to Review. | Agreed |
| D10 | `imported` counts records, not students, and the website makes merging explicit | Matches the brief's wording, can be checked against the stack of papers, and nobody thinks results went missing | Agreed |
| D11 | Population standard deviation | The brief's example shows `0.0` for one result. The sample version is undefined there. | Agreed |
| D12 | Percentiles interpolate between scores | A common method. The brief doesn't name one. | Agreed |
| D13 | API returns full precision and the website rounds | Keeps the data exact and the screen readable | Agreed |

### What we accept and store

| ID | Decision | Why | Status |
|---|---|---|---|
| D14 | Match students by student number, not name | Rescans in the sample often have different names | Agreed |
| D15 | Store IDs as text | Some student numbers start with zeros | Agreed |
| D16 | The API sorts `test_id` as text. The tests page sorts in number order, so 9 comes before 10. | Text order is the plainest reading of the brief, and number order is what people expect. They're the same when IDs are the same length. | Agreed |
| D17 | Required: student number, test ID, and both summary marks. We don't fall back to adding up the answers. | Without a summary there's no score we've been told to trust, and the brief says to reject documents missing important bits | Agreed |
| D18 | Keep every scan as it arrived, including names when present. Names appear only on the review page. Records with no name or scan time are still accepted. | If a student number is misread, the name and original scans are how someone works out what happened | Agreed |
| D19 | Reject marks that aren't whole numbers, are negative, or exceed the available marks. Reject zero available marks. One bad record rejects the whole document, and the error says which record and why. | They can't produce a valid percentage, and the brief warns that partly accepted documents cause confusion | Agreed |
| D20 | Reject the wrong `Content-Type` with `400` | The brief says `400` for any kind of failure | Agreed |
| D32 | Reject a document with no results in it | It's missing the most important bit, and reporting success would hide a fault | Proposed |
| D33 | Read each document into memory, with a 20 MB limit (`MAX_UPLOAD_MB` changes it) | Much simpler than reading it in pieces. The sample is under 0.2 MB, so this leaves plenty of room | Proposed |
| D34 | Leave groups under five out of `GET /tally` in the API | The browser never receives them, so no page has to remember to hide them | Proposed |
| D35 | Show the same menu on every page, including test pages. Only presenter mode hides it. | Alex's feedback. A menu that changes between pages is confusing, and Review has a passcode anyway | Agreed |
| D36 | Add the Tally Room, named after the hall where Australian election results go up. It's first in the menu, and `/` stays the upload page as the brief asks | Nothing showed all the tests together | Agreed |
| D37 | The Tally Room shows no overall average and no "percent counted" | Tests differ in difficulty and size, so one average would mislead. The data never says how many students to expect | Agreed |
| D38 | The tests page is only a fast list. Remove the Detailed grid | The Tally Room does that job better, and it's less code | Agreed |
| D39 | Update the Tally Room every 10 seconds instead of every 2. Test pages stay at 2 | Alex found the board jumped around too much to follow | Agreed |
| D40 | Give the Tally Room two modes, Newest and All tests, instead of a "Hold order" button | With many tests, newest first only ever shows eight of them. All tests also gives anyone who wants a still board one | Proposed |
| D41 | Keep scans to check off the tests page, and show them as a plain link on each test's own page | Alex's feedback. The tests page is for finding a test and seeing its counts, and the warnings were the brightest thing on it | Agreed |
| D42 | Lighter design: Instrument Sans at medium weight, few boxes, and bright colour only for results, the main button and problems. A shaded answer bubble marks whatever is chosen or counted | Alex's feedback. Heavy type and solid colour everywhere competed with the results | Agreed |
| D43 | Start presenting from an icon in the menu, or a plain "Switch to presentation mode" link in the bottom corner of the Tally Room, the tests page and each test. From Upload or Review, the icon opens the Tally Room. While presenting, that corner holds the few controls needed, kept faint. One Pause stops everything, including the ticker | Alex's feedback. The big screen should show only what's needed, but nobody should miss the mode in a demo | Agreed |
| D44 | Count page views and clicks in the metrics we already have. Don't add PostHog or Sentry, or pretend to. The README says where each would go | Alex's call. The topics should be covered without fake code | Agreed |

### Checking the summary marks

| ID | Decision | Why | Status |
|---|---|---|---|
| D21 | Use the summary for scores, and flag when the answers don't add up to it | Follows the brief without trusting the machines blindly | Agreed |
| D22 | Serve per-test counts of scans, merged scans and differences from a separate address, `GET /scans/summary` | Keeps the brief's responses exactly as specified, so automated tests still pass | Agreed |
| D23 | Public pages show counts only. Student details are on a review page behind a staff passcode. | Someone can follow up without database access, and the public can't see student details | Agreed |
| D24 | One shared passcode, set in `docker-compose.yml` with a documented demo value | Works with no setup. Real use needs individual accounts and a record of who looked at what. | Agreed |
| D25 | Names on the review page are hidden until someone turns them on | Most lookups only need the student number. This is for privacy from people nearby, not security: the passcode does that job. | Agreed |

### Upload page

| ID | Decision | Why | Status |
|---|---|---|---|
| D26 | A feature-rich upload page with instructions, drag and drop, live status and a timer | Officials need to know exactly what is happening to their results | Agreed |
| D27 | One file at a time, with no bulk upload for now | One file can already hold any number of results, and the machines send theirs automatically. Each file gets one clear answer. | Agreed |
| D47 | Rewrite the README for people: the two user groups first, then the same four points as the video. The exact endorsement line sits under the ASCII art | Alex's call. Reviewers are busy, and the README should sound like a person | Agreed |
| D48 | While presenting, show "Waiting for more results" until a test has five | A warning on the projector comes too late: the hall has already seen the mark. At a desk, staff and automated tests still need every number | Agreed |
| D46 | Wait at least 30 seconds between spoken updates, up from 12 on test pages and 10 in the Tally Room. The first is still said straight away | Alex's feedback. Someone staying on a busy page shouldn't be bombarded | Agreed |
| D45 | Show where a broken file went wrong, but don't repair it. The README says how a repair would work in production | A wrong guess in an exam result is worse than a rejection, and the brief says to reject the whole document. Promising a repair on the page would be pretending | Agreed |

### Dashboard and delivery

| ID | Decision | Why | Status |
|---|---|---|---|
| D28 | Build in a new, clean folder with its own Git history, next to the supplied files. Leave those untouched. | Alex's request | Agreed |
| D29 | Creativity and design come first, once the requirements are met | The dashboard is the heart of the brief | Agreed |
| D30 | Views switch only when asked. Automatic switching belongs to presenter mode. | Automated tests and screen-reader users always find the same page | Agreed |
| D31 | Visual direction: election-night broadcast, drawn with exam-form answer bubbles. Dark is a blackboard, light is the exam paper. | Suits live public results and belongs to this subject. Dark looks dramatic, and light reads better in a bright hall. | Agreed |

## 4. Facts about the sample data

From analysing `sample_results.xml`. These make good test cases.

- 100 records, all for test `9863`, each out of 20 marks.
- 81 different students, 19 of whom were scanned twice. All 19 pairs have different names, so a name mismatch can't be used as an automatic warning on this data.
- Some rescans scored lower than the first scan, so "keep the latest" would be wrong.
- After keeping the highest scores: mean about 50.80%, minimum 30%, maximum 75%.
- No required fields are missing, and every summary matches its answers.
- The example XML inside the brief is broken: question 4 is missing a quote mark. It should be rejected.

## 5. Design direction

This is where we want to stand out.

- **Big screen first.** The test page should be readable from the back of a hall: large numbers, strong contrast, little clutter.
- **Clear hierarchy.** Lead with the average, number of students and histogram. The other statistics support them.
- **Honest live numbers.** Say "results so far", because early averages will move.
- **Privacy for small groups.** With one result, the average is one student's mark. Show a warning on the website when a test has very few results. The API still follows the brief.
- **Explain the count.** The sample shows 100 imported but 81 students. Say so plainly, with real numbers, wherever people might wonder.
- **Calm movement.** Bars move smoothly when results arrive, and instantly with reduced motion.
- **Useful errors.** Say what went wrong, that nothing was saved, and what to do next.
- **Stay steady when the connection drops.** Keep the last numbers on screen and show that they're out of date.

## 6. Technical plan

```
Grading machine ──────────► API (port 4567) ──► Postgres ──► saved volume
                                 ▲
Browser ──► Website (port 3000) ─┘
```

**Planned layout**

```
docker-compose.yml
README.md
verify.sh            checks every requirement
measure.sh           measures speed
SPEC.md              this document
backend/             the API and demo mode
frontend/            the website
tests/               tests, sample data and manual checks
docs/                requirements report and pictures
```

**Data.** The main tables:

- `tests` has one row per test with running totals, and a version number that goes up when anything changes.
- `scans` keeps every scan as it arrived: names, student number, test ID, scan time, summary marks and tallied marks. The review page uses it.
- `results` has one row per student per test, with the highest marks. The statistics use it, so they stay fast. The test ID and student number together identify a row, so the database itself prevents duplicates.
- `activity` records what each import did to each test, as groups only. The Latest view uses it.

**Importing**

1. Read and check the whole document before touching the database.
2. Compare each record's answers with its summary, before merging, so every scan is checked.
3. Merge duplicates within the document.
4. Save the scans and merged results in one transaction, keeping the higher marks where a row already exists.

**Web addresses.** `/tests` is both a website page and an API address. On port 3000, `/tests` shows the page, `/api/...` passes through to the API, and `/import` passes straight through.

**Speed.** Postgres counts students per score, and the API works out every statistic from that short list. Results are reused until the test's version changes. Measurements are in the README.

**Security and monitoring.** Safe XML parsing, an upload size limit, parameterised database queries, no student details in logs, a health check and basic request metrics. The README will say what's missing for real use, such as individual logins and SSL.

## 7. Build plan

### Phase 1: Foundations
- [x] Install OrbStack and confirm Docker works
- [x] Create the clean project folder and set up Git, then move this spec and copy the sample data into it
- [x] Get an empty website, API and database starting with `docker compose up`

**Done when:** ports 3000 and 4567 both respond.

### Phase 2: API
- [x] Import, with tests for every `IMP` requirement
- [x] Statistics, test list and histogram, with tests
- [x] Summary marks check, with tests using made-up differences, because the sample has none
- [x] Check that data survives a restart

**Done when:** the sample file gives the numbers in section 4.

### Phase 3: Working website
- [x] All three pages, working but plain
- [x] Scan, merged and needs-checking counts on the tests page
- [x] Review page, after the three required pages work
- [x] Demo mode
- [x] Live updates and screen-reader announcements
- [x] Browser tests for the main journeys

**Done when:** an upload in one tab updates the test page in another within 10 seconds.

### Phase 4: Design
- [x] Agree on a visual direction with Alex
- [x] Design the Live view, then Explain, Latest and Compare, then presenter mode
- [x] Design the upload page, then the tests page
- [x] Check empty, error, not-found, small-group and disconnected states
- [x] Check contrast, reduced motion and screen-reader labels automatically
- [x] Alex tries it with VoiceOver. The automated checks cover the keyboard

**Done when:** Alex is happy to show it on a big screen.

### Phase 5: Prove it and hand in
- [x] Measure speed with a large dataset
- [x] Write the README
- [x] Run it from a fresh copy, following only the README, and check each `ROB` requirement
- [x] Go through every requirement in section 2
- [ ] Alex records the video
- [ ] Submit

### If time runs short
Protect these, in order: `docker compose up`, correct API behaviour, accessibility, the test page design, the README and video. Cut the review page first, then the Compare view, then the upload list (UPX-11). The scans are saved either way, so the review page can be added later.

### Not building
Individual user accounts, SSL, bulk upload, charts from the `<answer>` data, editing or deleting results, and instant streaming updates.

## 8. Open questions

| ID | Question | Suggested answer |
|---|---|---|
| Q1 | How is this submitted? The brief doesn't say. | Alex to check |
| Q2 | Is D32 right? | Yes |

## 9. Change log

| Date | Change |
|---|---|
| 16 Dec 2026 | First version, from the brief and sample data |
| 16 Dec 2026 | Added the summary marks check (section 2.12, D21-D23) at Alex's request |
| 16 Dec 2026 | D19 agreed: impossible marks reject the whole document |
| 16 Dec 2026 | D9, D10 and D22 agreed. Added the review page (section 2.13) and keeping every scan (D18, D23, D24). |
| 16 Dec 2026 | D18, D23 and D24 agreed. Added the show names toggle (REV-7, D25). |
| 16 Dec 2026 | Added the fuller upload page (section 2.14, D26, D27). Revised D16 and D17. |
| 16 Dec 2026 | D16 and D17 agreed. Bulk upload considered and left out for now (D27). |
| 16 Dec 2026 | Alex approved the full build, so earlier Proposed decisions are now Agreed. Added the tests page, live dashboard and robust setup (sections 2.15-2.17, D28-D31). |
| 16 Dec 2026 | Built end to end. Updated the technical plan to match, and added D32. |
| 16 Dec 2026 | Reviewed it as a sceptic would. Added live results to the front page (UPX-12), automatic checks on GitHub (ROB-10) and high-contrast support. Fixed the connection after an oversized file. |
| 16 Dec 2026 | Simplified the code after a review for maintainability: smaller import steps and parser, one list request for the tests page, small groups filtered by the API (D34), and a 20 MB upload limit (D33). |
| 16 Dec 2026 | Alex's first design feedback: same menu everywhere (REV-6, D35), "scans to check" opens those scans (REV-8), and an icon for the theme button. |
| 16 Dec 2026 | Added the Tally Room (section 2.18, D36, D37). Removed the Detailed view from the tests page (LSX-2, LSX-3, D38). |
| 16 Dec 2026 | More of Alex's design feedback: the Tally Room updates every 10 seconds (TAL-3, D39), and the review page says plainly which mark was used (REV-4). |
| 16 Dec 2026 | The demo now has 48 tests, and the Tally Room can page through all of them (TAL-7, D40), at Alex's request. |
| 16 Dec 2026 | Took visual weight out of every page at Alex's request: new font, more compact upload, review and tests pages, and scans to check removed from the tests page (CHK-7, D41, D42). |
| 16 Dec 2026 | Presenter mode now covers the tests page too, with its controls moved to a faint line in the bottom corner (TAL-5, D43), at Alex's request. |
| 16 Dec 2026 | Strict accessibility review at Alex's request. Fixed lost keyboard focus, silent messages, weak borders and the review table at high zoom, and added section 2.19. |
| 16 Dec 2026 | Added simple usage counts (OPS-4, D44), and a README section on what production would need, at Alex's request. |
| 16 Dec 2026 | The upload page shows where broken XML went wrong (UPX-13, D45), and the README covers repairing files in production, at Alex's request. |
| 16 Dec 2026 | Rewrote what screen readers hear (ACC-5) and slowed spoken updates to every 30 seconds (ACC-6, D46), at Alex's request. Fixed the missing shaded bubble on Explain while presenting. |
| 16 Dec 2026 | Checked every page with no results, because reviewers start empty. Fixed the stretched button on the empty Tally Room, gave Review its own empty message, and made the README lead with your own data and show how to clear the demo. |
| 16 Dec 2026 | Reworked the README together. Alex set the direction: write for busy people, lead with the two user groups, and match the video. Claude drafted it and took new pictures of both modes and themes (D47). |
| 16 Dec 2026 | After a mock review: presenter mode holds back small groups (DSH-13, D48), the README and D9 admit the gap with a misread total, and the status notes are up to date. |
