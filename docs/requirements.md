# Requirements report

Written by `./verify.sh`. Don't edit it by hand.

137 requirements: 118 passed by automated tests, 15 checked by hand, 4 to do, 0 failing, 0 not covered.

## 2.1 Importing results: `POST /import`

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| IMP-1 | Accept XML sent with `Content-Type: text/xml+markr`. | Passed | Test: imports results over plain HTTP and reports how many<br>Test: rejects other content types |
| IMP-2 | On success, return `200` with the number of records imported, such as `{"imported": 2}`. | Passed | Test: imports results over plain HTTP and reports how many |
| IMP-3 | On any kind of failure, return `400` with a message, such as `{"error": "Invalid XML format"}`. | Passed | Test: rejects a whole document when one record has no student number<br>Test: rejects a whole document when one record has a blank student number<br>Test: rejects a whole document when one record has no test ID<br>Test: rejects a whole document when one record has no marks obtained<br>Test: rejects a whole document when one record has no marks available<br>Test: rejects a whole document when one record has no summary<br>Test: rejects a whole document when one record has more marks than possible<br>Test: rejects a whole document when one record has negative marks<br>Test: rejects a whole document when one record has part marks<br>Test: rejects a whole document when one record has zero marks available<br>Test: rejects broken XML and other documents with a 400 and a reason<br>Test: rejects other content types<br>Test: refuses an oversized document, and still answers the sender's next request<br>Test: the API outlives its database and recovers by itself |
| IMP-4 | If a document is missing important information, reject all of it and save nothing. | Passed | Test: rejects a whole document when one record has no student number<br>Test: rejects a whole document when one record has a blank student number<br>Test: rejects a whole document when one record has no test ID<br>Test: rejects a whole document when one record has no marks obtained<br>Test: rejects a whole document when one record has no marks available<br>Test: rejects a whole document when one record has no summary<br>Test: rejects a whole document when one record has more marks than possible<br>Test: rejects a whole document when one record has negative marks<br>Test: rejects a whole document when one record has part marks<br>Test: rejects a whole document when one record has zero marks available |
| IMP-5 | If a student appears more than once for a test, keep their highest score. Only valid scores count: impossible marks are rejected before this step (D19). | Passed | Test: the sample file gives the results we worked out separately<br>Test: keeps the highest score, whichever order scans arrive in<br>Test: student numbers keep their leading zeros |
| IMP-6 | If a rescan reports different available marks, keep the highest. | Passed | Test: keeps the highest available marks across rescans |
| IMP-7 | Handle duplicates both within one request and across separate requests. | Passed | Test: the sample file gives the results we worked out separately<br>Test: keeps the highest score, whichever order scans arrive in<br>Test: many machines sending the same test at once lose nothing |
| IMP-8 | Take scores from `<summary-marks>`. The brief says `<answer>` elements can be ignored, and they never affect a score. We do use them for a check of our own: see section 2.12. | Passed | Test: the sample file gives the results we worked out separately<br>Test: ignores extra fields, and missing names or scan times |
| IMP-9 | Ignore unexpected extra fields. | Passed | Test: ignores extra fields, and missing names or scan times |
| IMP-10 | Reject other kinds of XML document. *(Implied)* | Passed | Test: rejects broken XML and other documents with a 400 and a reason |
| IMP-11 | Save results permanently, so they survive the service stopping at any time. | Passed | Test: results survive the power going out |
| IMP-12 | Use plain HTTP. The brief says to ignore SSL. | Passed | Test: imports results over plain HTTP and reports how many |

## 2.2 Test statistics: `GET /results/:test-id/aggregate`

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| AGG-1 | Return `mean`, `stddev`, `min`, `max`, `p25`, `p50`, `p75` and `count`. | Passed | Test: the sample file gives the results we worked out separately<br>Test: works out every statistic as a percentage<br>Test: matches the example in the brief |
| AGG-2 | Express every statistic except `count` as a percentage of available marks, from 0 to 100, as a decimal number. | Passed | Test: works out every statistic as a percentage |
| AGG-3 | Return `200` for a known test, and `404` with `{"error":"Not found"}` for an unknown one. | Passed | Test: an unknown test is a 404 |

## 2.3 List of tests: `GET /tests`

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| LST-1 | Return every test with `test_id`, `student_count` and `marks_available`, inside `{"tests": [...]}`. | Passed | Test: lists tests in order with only the fields asked for |
| LST-2 | Order by `test_id`, ascending. | Passed | Test: lists tests in order with only the fields asked for |
| LST-3 | Return `200` with `{"tests": []}` when there are no tests, never `404`. | Passed | Test: a new system has no tests, and says so with a 200 |
| LST-4 | Respond quickly even with many results. | Checked by hand | `./measure.sh`: 8 ms with 5,001 tests. |

## 2.4 Score distribution: `GET /results/:test-id/histogram`

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| HIS-1 | Return ten bins of ten percentage points each, with `lower_pct`, `upper_pct` and `count`, plus a `total`. | Passed | Test: always returns ten bins, with boundaries in the higher bin and 100% in the last |
| HIS-2 | Always include all ten bins, even when empty. | Passed | Test: always returns ten bins, with boundaries in the higher bin and 100% in the last |
| HIS-3 | Count a score on a boundary in the higher bin, so 10% goes in 10-20. *(Implied)* | Passed | Test: always returns ten bins, with boundaries in the higher bin and 100% in the last |
| HIS-4 | Count 100% in the last bin, 90-100. | Passed | Test: always returns ten bins, with boundaries in the higher bin and 100% in the last |
| HIS-5 | Return `404` with `{"error":"Not found"}` for an unknown test. | Passed | Test: an unknown test is a 404 |

## 2.5 Upload page: `/`

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| UPL-1 | Clear heading, along the lines of "Upload exam results". | Passed | Test: has a heading, labelled picker, instructions and a link to tests |
| UPL-2 | XML file picker with a clearly associated label. | Passed | Test: has a heading, labelled picker, instructions and a link to tests |
| UPL-3 | "Upload" button that can't send an empty request. | Passed | Test: has a heading, labelled picker, instructions and a link to tests<br>Test: an empty file can't be sent |
| UPL-4 | Send the file to `/import` with `Content-Type: text/xml+markr`. | Passed | Test: a good file is reported politely |
| UPL-5 | On success, show a polite status announcement with the number of records imported. | Passed | Test: a good file is reported politely |
| UPL-6 | On failure, show an attention-grabbing alert explaining what went wrong. | Passed | Test: a bad file raises an alert and can be retried<br>Test: a file that's too big gets a clear reason, not a lost connection |
| UPL-7 | Keep success and failure in separate channels, so screen readers announce a failure as a problem. | Passed | Test: a good file is reported politely<br>Test: a bad file raises an alert and can be retried |
| UPL-8 | Link to the tests page. | Passed | Test: has a heading, labelled picker, instructions and a link to tests |

## 2.6 Tests page: `/tests`

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| TST-1 | Clear heading, along the lines of "Tests". | Passed | Test: lists tests, finds one and links to it |
| TST-2 | List or table of every test, showing `test_id`, `student_count` and `marks_available`. | Passed | Test: lists tests, finds one and links to it |
| TST-3 | Each row links to that test's page, and the link's accessible name includes the `test_id`. | Passed | Test: lists tests, finds one and links to it |
| TST-4 | Empty state with a link back to the upload page. | Passed | Test: the tests page explains that it's empty and links to the upload page |

## 2.7 Test detail page: `/tests/:test-id`

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| DET-1 | Heading that contains the `test_id`. | Passed | Test: shows all eight statistics, each named by its label |
| DET-2 | All eight statistics, each tied to its label in code, so a screen reader reads them together. | Passed | Test: shows all eight statistics, each named by its label<br>Test: every page passes in the dark theme<br>Test: every page passes in the light theme |
| DET-3 | Histogram with an accessible name. | Passed | Test: the histogram is named and every bar describes itself<br>Test: every page passes in the dark theme<br>Test: every page passes in the light theme |
| DET-4 | Each bar is a real page element (SVG or HTML), not a picture or canvas. | Passed | Test: the histogram is named and every bar describes itself<br>Test: bars stay visible in high-contrast mode |
| DET-5 | Each bar describes its score range and number of students to a screen reader. | Passed | Test: the histogram is named and every bar describes itself |
| DET-6 | "Not found" state for an unknown test, with a link back to `/tests`. | Passed | Test: an unknown test says so, links back, and opens when results arrive |
| DET-7 | Show newly imported results within 10 seconds, without a manual refresh. | Passed | Test: updates itself, speaks once, and is silent before that |
| DET-8 | Tell screen-reader users when new results arrive. | Passed | Test: updates itself, speaks once, and is silent before that |
| DET-9 | Announce nothing on first load, including "Loading…" or the current statistics. | Passed | Test: updates itself, speaks once, and is silent before that |
| DET-10 | Show a visible "last refreshed" indicator, separate from the announcement and never read out automatically. | Passed | Test: updates itself, speaks once, and is silent before that |
| DET-11 | When `prefers-reduced-motion: reduce` is set, remove animations or make them instant. | Passed | Test: nothing moves when reduced motion is on |

## 2.8 Speed, security and monitoring

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| OPS-1 | Statistics are fast enough that the bars don't visibly stutter during live updates. | Passed | Test: a dashboard that's up to date gets a tiny reply<br>Test: warns about small groups, and about a lost connection<br>`./measure.sh`: 25 ms after new results with 200,000 students, and 1 ms otherwise. |
| OPS-2 | Consider security. The brief raises it without details. *(Implied)* | Passed | Test: never expands XML entities, which attackers use to read files or use up memory<br>Test: refuses an oversized document, and still answers the sender's next request<br>Test: treats awkward IDs as plain text |
| OPS-3 | Consider metrics. The brief raises them without details. *(Implied)* | Passed | Test: publishes metrics, including the summary check |
| OPS-4 | Our addition: count page views and key clicks, with nothing that identifies a person or a test. | Passed | Test: usage counts only the names we know<br>Test: counts page views and clicks, and sends nothing about the test or the person |

## 2.9 Running it

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| RUN-1 | `docker-compose.yml` at the project root. Non-negotiable. | Passed | Test: Compose uses the brief's ports and needs nothing from the host |
| RUN-2 | `docker compose up` starts everything. | Passed | Test: Compose uses the brief's ports and needs nothing from the host |
| RUN-3 | API on port `4567`. | Passed | Test: Compose uses the brief's ports and needs nothing from the host |
| RUN-4 | Website on port `3000`. | Passed | Test: Compose uses the brief's ports and needs nothing from the host |

## 2.10 What we hand in

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| DOC-1 | How AI was used. | Checked by hand | In the README. |
| DOC-2 | Key assumptions about the problem and solution. | Checked by hand | In the README. |
| DOC-3 | Short description of the approach. | Checked by hand | In the README. |
| DOC-4 | Anything we want to draw attention to. | Checked by hand | In the README. |
| DOC-5 | How to build and run it, with no missing steps. | Checked by hand | Cloned fresh and started by following only the README. |
| DOC-6 | Notes on query performance. | Checked by hand | In the README. |
| DOC-7 | The exact line `Endorsed by the Taylor Swift Fan Club`. | Checked by hand | In the README. |
| DOC-8 | Which side of the stack Alex is newer to. | Checked by hand | In the README. |
| VID-1 | 120 seconds maximum. | To do | TO DO: the video is sent separately from this repository. |
| VID-2 | Alex's face and voice only, with no screencast or slides. | To do | TO DO: the video is sent separately from this repository. |
| VID-3 | Covers AI use, key assumptions, approach, and anything to highlight. | To do | TO DO: the video is sent separately from this repository. |
| VID-4 | Pitched at a technical audience. | To do | TO DO: the video is sent separately from this repository. |
| PRO-1 | Use version control. | Checked by hand | Git history in this repository. |
| PRO-2 | Aim for about 4-5 hours. The brief allows more if part of the stack is a stretch. | Checked by hand | About 3 hours of work, spread across the day. |

## 2.11 Text we're deliberately not following

| ID | Requirement | Result | How it was checked |
|---|---|---|---|

## 2.12 Our addition: checking the summary marks

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| CHK-1 | For each record with answers, add up the marks awarded and marks available, and compare both with the summary. | Passed | Test: flags summary marks that don't add up, without changing the result |
| CHK-2 | A difference never changes a score, rejects a document or alters the response from `/import`. | Passed | Test: flags summary marks that don't add up, without changing the result |
| CHK-3 | Records with missing or unreadable answers count as "not checked", not as a difference. | Passed | Test: flags summary marks that don't add up, without changing the result |
| CHK-4 | Keep both sets of marks with the scan, so someone can follow it up. Importing the same scan again doesn't create a second copy. | Passed | Test: flags summary marks that don't add up, without changing the result |
| CHK-5 | Log a warning with the test ID and number of differences, but no student details. | Passed | Test: logs mention differences but never student details |
| CHK-6 | Metrics count records that matched, differed and weren't checked. | Passed | Test: publishes metrics, including the summary check |
| CHK-7 | Each test page has a quiet link saying how many scans need checking. The tests page and presenter mode don't show it (D41). | Passed | Test: the list shows merged scans, and only the test's own page mentions scans to check<br>Test: 'scans to check' leads straight to those scans |
| CHK-8 | The tests page makes merging explicit, such as "81 students from 100 scans". The upload page explains that rescans are merged and the highest mark is kept. | Passed | Test: a good file is reported politely<br>Test: the list shows merged scans, and only the test's own page mentions scans to check |

## 2.13 Our addition: review page at `/review`

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| REV-1 | Ask for a staff passcode before showing anything. The API checks it too, so calling port 4567 directly doesn't get around it. | Passed | Test: student details need the passcode, even when calling the API directly<br>Test: staff can follow up a scan, with names hidden until asked for |
| REV-2 | Search by student number or surname, and filter by test or by scans that need checking. | Passed | Test: the review page says there are no scans yet, not that a search failed<br>Test: staff can follow up a scan, with names hidden until asked for |
| REV-3 | Show every scan: names, student number, test, scan time, summary marks and tallied marks. | Passed | Test: staff can follow up a scan, with names hidden until asked for |
| REV-4 | Show scans for the same student number together, so different names stand out. Say which mark was used for the score and why, including when the answers don't match the summary. | Passed | Test: staff can follow up a scan, with names hidden until asked for |
| REV-5 | Read only. Fixing a result is outside this build. | Passed | Test: staff can follow up a scan, with names hidden until asked for |
| REV-6 | Keep the menu the same on every page, including Review. Presenter mode hides it, and student details stay out of logs. | Passed | Test: the menu is the same on every page, and leaves the big screen in presenter mode<br>Test: logs mention differences but never student details |
| REV-7 | A "Show names" toggle, off by default and off again after a reload. It works in the website only. While names are hidden, screen readers don't read them either, and the page still says when names differ between scans. | Passed | Test: staff can follow up a scan, with names hidden until asked for |
| REV-8 | "Scans to check" is a link that opens the review page showing only those scans for that test. | Passed | Test: 'scans to check' leads straight to those scans |

## 2.14 Our addition: a fuller upload page

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| UPX-1 | Short numbered instructions: what file to use, what happens to it, and that rescans are merged. | Passed | Test: has a heading, labelled picker, instructions and a link to tests |
| UPX-2 | Two ways to add a file: drop it on the page or choose it with the standard file picker. Both work the same way, and keyboard users never need to drag. If someone drops several files, explain that it's one at a time instead of silently picking one. | Passed | Test: files can be dropped, one at a time |
| UPX-3 | Once a file is chosen, show its name, size, number of records and test IDs, with buttons to change or remove it. Show no student details. | Passed | Test: a good file is reported politely |
| UPX-4 | Warn if the file looks wrong, but still allow the upload. The API makes the final decision. Only a missing or empty file blocks the button. | Passed | Test: a bad file raises an alert and can be retried<br>Test: an empty file can't be sent |
| UPX-5 | Show each stage: sending, then checking and saving. Show real progress while sending, and never fake progress or add delays. | Passed | Test: a slow upload shows its stage and a silent timer, and can't be sent twice |
| UPX-6 | Show a running timer. Screen readers don't hear it tick. | Passed | Test: a slow upload shows its stage and a silent timer, and can't be sent twice |
| UPX-7 | Prevent the same upload being sent twice by accident. | Passed | Test: a slow upload shows its stage and a silent timer, and can't be sent twice |
| UPX-8 | Success shows the records imported, time taken, links to the affected tests, and "Upload another file". | Passed | Test: a good file is reported politely |
| UPX-9 | Failure shows the reason, including the record if known, says nothing was saved, and gives a next step. The file stays selected so it's easy to retry. | Passed | Test: a bad file raises an alert and can be retried<br>Test: broken XML shows the line and marks where reading stopped<br>Test: a file that's too big gets a clear reason, not a lost connection |
| UPX-10 | If the connection drops, say we can't confirm whether the file was saved and that it's safe to upload it again. | Passed | Test: a dropped connection is reported honestly |
| UPX-11 | List the uploads made since the page was opened, with file name, time, result and record count. | Passed | Test: a good file is reported politely |
| UPX-13 | If the XML can't be read, show that line of the file and mark where reading stopped. Screen readers hear the reason first, not the XML. | Passed | Test: broken XML shows the line and marks where reading stopped |
| UPX-12 | The brief makes this the front page, so show how many results are in and lead people to the Tally Room. | Passed | Test: shows that results are coming in, and leads to the Tally Room |

## 2.15 Our addition: a fast, useful tests page

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| LSX-1 | Show the list first, with everything else loading afterwards. Nothing extra may delay it. | Passed | Test: the list comes with the page and doesn't wait for anything else |
| LSX-4 | Stay fast with thousands of tests. Measure it, and put the result in the README. | Checked by hand | `./measure.sh`: first rows in 70 ms and all 5,001 tests listed in 0.3 seconds. |
| LSX-5 | Find a test quickly by typing part of its ID. | Passed | Test: lists tests, finds one and links to it |

## 2.16 Our addition: the live dashboard

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| DSH-1 | The default view of `/tests/:test-id` always has all eight statistics and the histogram. | Passed | Test: shows all eight statistics, each named by its label |
| DSH-2 | Views to switch between: **Live** (the default), **Latest** (what just changed), **Explain** (what the numbers mean) and **Compare** (this test against the others). | Passed | Test: Latest lists real deliveries as groups<br>Test: Explain describes each number and calls percentiles by their right name<br>Test: Compare shows other tests, except ones small enough to identify someone |
| DSH-3 | Presenter mode: full screen, with larger type, that can move through the views by itself. Off by default, with a pause button and keyboard controls. | Passed | Test: presenter mode moves with the keyboard and can be paused |
| DSH-4 | When results arrive, numbers roll, bars grow and changed items pulse once. Show the change, such as "average up 0.4". | Passed | Test: updates itself, speaks once, and is silent before that |
| DSH-5 | A ticker and activity feed built from real changes only. Never invent activity. | Passed | Test: Latest lists real deliveries as groups |
| DSH-6 | The feed describes groups, such as "12 new results", and never an individual student or mark. | Passed | Test: Latest lists real deliveries as groups<br>Test: Compare shows other tests, except ones small enough to identify someone |
| DSH-7 | Anything that moves by itself can be paused, and is still with reduced motion. | Passed | Test: nothing moves when reduced motion is on<br>Test: presenter mode moves with the keyboard and can be paused |
| DSH-8 | Screen readers get one short announcement per change, not the ticker, the feed or rolling numbers. | Passed | Test: updates itself, speaks once, and is silent before that |
| DSH-13 | Presenter mode holds back a test's numbers until it has five results, for eyes and ears. The normal page still shows them with a warning, as the brief needs (D48). | Passed | Test: the big screen holds back the numbers until there are five results |
| DSH-9 | A plain-English description for every statistic, using the test's real numbers, such as "Half of students scored between 40% and 60%". | Passed | Test: Explain describes each number and calls percentiles by their right name<br>Test: Explain makes sense when scores reach 0% and 100% |
| DSH-10 | Show the average, middle half and spread on the histogram itself. | Passed | Test: the histogram is named and every bar describes itself |
| DSH-11 | Call p25, p50 and p75 percentiles, not confidence intervals. They describe where students scored, not how certain we are. | Passed | Test: Explain describes each number and calls percentiles by their right name |
| DSH-12 | An optional demo mode sends made-up results for 48 tests through the real `/import`. It never runs by default, so automated tests start with an empty system. | Passed | Test: a new system has no tests, and says so with a 200 |

## 2.17 Our addition: a setup that survives other people's computers

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| ROB-1 | Works from a fresh copy with one command, no `.env` file and nothing but Docker installed. | Passed | Test: Compose uses the brief's ports and needs nothing from the host |
| ROB-2 | Runs on both Intel/AMD and ARM computers. | Checked by hand | Both images built and started for Intel/AMD and ARM. |
| ROB-3 | Services wait for each other, retry and restart by themselves, whatever order they start in. | Passed | Test: the API outlives its database and recovers by itself |
| ROB-4 | Only ports 3000 and 4567 are published, so an existing Postgres can't clash. Both ports can be changed, with the brief's as defaults. | Passed | Test: Compose uses the brief's ports and needs nothing from the host |
| ROB-5 | No files shared from the host computer, which avoids Windows and permission problems. Line endings are fixed in Git. | Passed | Test: Compose uses the brief's ports and needs nothing from the host |
| ROB-6 | No internet needed once built: fonts and everything else are included. | Passed | Test: pages load nothing from other websites |
| ROB-7 | The website works from any address, not only `localhost`, including from inside another container. | Passed | Test: the website works from another address, and from inside another container |
| ROB-8 | Accept harmless variations: `charset` on the content type, blank space or a byte-order mark before the XML, and the way `curl -d` strips line breaks. | Passed | Test: accepts harmless variations in how a document is sent |
| ROB-9 | The README covers likely problems, such as a port in use, and how to reset. | Checked by hand | In the README. |
| ROB-10 | GitHub runs every check on a clean Linux machine after each push. | Checked by hand | The Verify workflow in `.github/workflows/verify.yml`. |

## 2.18 Our addition: the Tally Room

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| TAL-1 | Show the results in so far, how many arrived in the last minute, and the number of tests. | Passed | Test: the Tally Room explains that it's empty<br>Test: the tally counts everything, but lists no group small enough to identify someone<br>Test: shows the totals and a row for each test, newest first |
| TAL-2 | A row for each of the most recently updated tests, newest first, with students, new results, spread and average. Each row opens that test. | Passed | Test: shows the totals and a row for each test, newest first<br>Test: presenter mode carries on between the Tally Room, the tests list and a test |
| TAL-3 | Update every 10 seconds, with arrivals grouped together, so there's time to read the board. Rows with new results light up and slide to the top. The order holds still while someone is choosing a row. The numbers keep updating. | Passed | Test: rows hold still while someone is choosing, but their numbers keep updating |
| TAL-4 | The API leaves groups under five out of the rows. They still count in the totals. | Passed | Test: the tally counts everything, but lists no group small enough to identify someone |
| TAL-5 | Presenter mode carries on between the Tally Room, the tests list and a test. Faint links in the bottom corner jump between them, including back to the last test opened (D43). | Passed | Test: presenter mode carries on between the Tally Room, the tests list and a test<br>Test: the menu icon presents the current page, or the Tally Room from a page that can't be presented |
| TAL-6 | Screen readers hear one short, grouped sentence when results arrive, and nothing on first load. | Passed | Test: shows the totals and a row for each test, newest first |
| TAL-7 | Work with many tests. "All tests" lists them in number order, eight to a page, and rows never move. Presenter mode turns the pages by itself, and can be paused. | Passed | Test: the full list comes in pages, in number order, without repeats or gaps<br>Test: the full list is paged, stays in order, and turns its own pages when presenting |

## 2.19 Our addition: accessibility beyond the brief

| ID | Requirement | Result | How it was checked |
|---|---|---|---|
| ACC-1 | Every page passes the automated checks in both themes, including AAA text contrast. While presenting, the faint controls reach AA. | Passed | Test: every page passes in the dark theme<br>Test: every page passes in the light theme |
| ACC-2 | The keyboard never loses its place when a control it was on disappears. | Passed | Test: the keyboard never loses its place when a control disappears |
| ACC-3 | Search results, file problems and a lost connection are announced, not just shown. | Passed | Test: searching, file problems and a lost connection are all announced |
| ACC-4 | Every page works at 400% zoom without scrolling sideways. | Passed | Test: every page fits a 320-pixel screen, the same as zooming to 400%, without scrolling sideways |
| ACC-5 | Written to be heard, not just copied from the screen: the gist comes first, headings let people jump, and each row of a board is one sentence. | Passed | Test: listening starts with the gist, then headings to jump between |
| ACC-6 | New results are announced at most once every 30 seconds, in one sentence that covers everything since the last one (D46). | Passed | Test: a busy board speaks at most once every 30 seconds, and covers everything since |
