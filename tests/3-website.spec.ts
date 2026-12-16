import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { answers, doc, file, listen, newId, paper, sample, scores, send } from "./helpers";

const open = (page: Page, id: string) => page.goto(`/tests/${encodeURIComponent(id)}`);
const present = (page: Page) => page.getByRole("main").getByRole("button", { name: "Switch to presentation mode" }).click();
const picker = (page: Page) => page.getByLabel(/xml file/i);
const uploadButton = (page: Page) => page.getByRole("button", { name: /^upload$/i });

/** Every WCAG rule axe knows, up to AAA. While presenting, the faint controls only need to reach AA. */
async function checkAccessibility(page: Page, { presenting = false } = {}) {
  // Wait for entrance animations, because half-faded text fails contrast checks.
  await page.waitForTimeout(1500);
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice", ...(presenting ? [] : ["wcag2aaa"])];
  const { violations } = await new AxeBuilder({ page }).options({ runOnly: { type: "tag", values: tags } }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
}

test.describe("upload page", () => {
  test("[UPL-1] [UPL-2] [UPL-3] [UPL-8] [UPX-1] has a heading, labelled picker, instructions and a link to tests", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Upload exam results" })).toBeVisible();
    await expect(picker(page)).toHaveAttribute("type", "file");
    await expect(uploadButton(page)).toBeDisabled();
    await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
    await page.getByRole("link", { name: "Tests" }).click();
    await expect(page).toHaveURL(/\/tests$/);
  });

  test("[UPL-4] [UPL-5] [UPL-7] [UPX-3] [UPX-8] [UPX-11] [CHK-8] a good file is reported politely", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("status")).toHaveText("");
    await picker(page).setInputFiles(file(sample, "sample.xml"));
    await expect(page.getByText(/168 KB with 100 records for test 9863/)).toBeVisible();
    const request = page.waitForRequest((r) => r.url().endsWith("/import"));
    await uploadButton(page).click();
    expect((await request).method()).toBe("POST");
    expect((await request).headers()["content-type"]).toBe("text/xml+markr");
    await expect(page.getByRole("status")).toContainText("100 records imported");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByText(/Rescans are merged, so the number of students may be lower/)).toBeVisible();
    await expect(page.getByRole("region", { name: "This session" }).getByRole("listitem")).toContainText(["sample.xml"]);
    await page.getByRole("link", { name: "Watch test 9863" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("9863");
  });

  test("[UPL-6] [UPL-7] [UPX-4] [UPX-9] a bad file raises an alert and can be retried", async ({ page }) => {
    await page.goto("/");
    await picker(page).setInputFiles(file("<exam/>"));
    await expect(page.getByText(/doesn't look like an exam results file/)).toBeVisible();
    await uploadButton(page).click();
    await expect(page.getByRole("alert")).toContainText("expected <mcq-test-results> but found <exam>");
    await expect(page.getByRole("alert")).toContainText("Nothing from this file was saved");
    await expect(page.getByRole("status")).toHaveText("");
    await expect(uploadButton(page)).toBeEnabled();
  });

  test("[UPX-9] [UPX-13] broken XML shows the line and marks where reading stopped", async ({ page }) => {
    await page.goto("/");
    // The example in the brief, with its missing quote after "4". Blank lines at the start mustn't shift the line.
    const broken = '\n\n<mcq-test-results>\r\n  <mcq-test-result>\r\n    <answer question="4 marks-available="1" marks-awarded="1">AC</answer>\r\n';
    await picker(page).setInputFiles(file(broken));
    await uploadButton(page).click();
    await expect(page.getByRole("alert")).toContainText("Invalid XML format (line 3, column 42)");
    const problem = page.getByRole("figure");
    await expect(problem).toContainText("Line 3 of your file");
    await expect(problem.locator("code")).toHaveText('<answer question="4 marks-available="1" marks-awarded="1">AC</answer>');
    await expect(problem.locator("mark")).toHaveText("1");
    await expect(page.getByRole("alert")).not.toContainText("<answer");
    await checkAccessibility(page);

    // Nothing useful to show when the file just stops, so the message stands alone.
    await picker(page).setInputFiles(file("<mcq-test-results>\n"));
    await expect(problem).toHaveCount(0);
    await uploadButton(page).click();
    await expect(page.getByRole("alert")).toContainText("Invalid XML format");
    await expect(problem).toHaveCount(0);
  });

  test("[UPL-3] [UPX-4] an empty file can't be sent", async ({ page }) => {
    await page.goto("/");
    await picker(page).setInputFiles(file(""));
    await expect(page.getByText("This file is empty")).toBeVisible();
    await expect(uploadButton(page)).toBeDisabled();
  });

  test("[UPX-2] files can be dropped, one at a time", async ({ page }) => {
    await page.goto("/");
    const drop = (count: number) =>
      page.locator(".drop").evaluate((zone, n) => {
        const data = new DataTransfer();
        for (let i = 0; i < n; i += 1) data.items.add(new File(["<mcq-test-results>"], `dropped-${i}.xml`));
        zone.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
      }, count);
    await drop(3);
    await expect(page.getByText(/You dropped 3 files. Add one at a time/)).toBeVisible();
    await expect(uploadButton(page)).toBeDisabled();
    await drop(1);
    await expect(page.getByText("dropped-0.xml")).toBeVisible();
    await expect(uploadButton(page)).toBeEnabled();
  });

  test("[UPX-5] [UPX-6] [UPX-7] a slow upload shows its stage and a silent timer, and can't be sent twice", async ({ page }) => {
    const said = await listen(page);
    let requests = 0;
    await page.route("**/import", async (route) => {
      requests += 1;
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await route.continue();
    });
    await page.goto("/");
    await picker(page).setInputFiles(file(scores(newId(), [5])));
    await uploadButton(page).click();
    await expect(page.getByRole("button", { name: "Uploading…" })).toBeDisabled();
    await expect(page.getByRole("progressbar", { name: "File sent" })).toBeVisible();
    await expect(page.locator(".timer")).toHaveText(/^1\.\ds$/);
    await page.locator("form").dispatchEvent("submit");
    await expect(page.getByRole("status")).toContainText("1 record imported");
    expect(requests).toBe(1);
    expect(new Set(await said()).size).toBe(1);
  });

  test("[UPL-6] [UPX-9] a file that's too big gets a clear reason, not a lost connection", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel(/file/i).setInputFiles(file("<mcq-test-results>" + " ".repeat(25 * 1024 * 1024)));
    await page.getByRole("button", { name: /upload/i }).click();
    await expect(page.getByRole("alert")).toContainText("The document is larger than 20 MB");
  });

  test("[UPX-12] shows that results are coming in, and leads to the Tally Room", async ({ page }) => {
    await send(scores(newId(), [5]));
    await page.goto("/");
    await page.getByRole("region", { name: /results? in$/ }).getByRole("link", { name: "Open the Tally Room" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Tally Room" })).toBeVisible();
  });

  test("[UPX-10] a dropped connection is reported honestly", async ({ page }) => {
    await page.route("**/import", (route) => route.abort());
    await page.goto("/");
    await picker(page).setInputFiles(file(scores(newId(), [5])));
    await uploadButton(page).click();
    await expect(page.getByRole("alert")).toContainText("We can't tell whether this file was saved. It's safe to send it again");
  });
});

test.describe("tests page", () => {
  test("[TST-1] [TST-2] [TST-3] [LSX-5] lists tests, finds one and links to it", async ({ page }) => {
    const id = newId("find");
    await send(scores(id, [1, 2, 3]));
    await page.goto("/tests");
    await expect(page.getByRole("heading", { level: 1, name: "Tests" })).toBeVisible();
    await page.getByLabel("Find a test").fill(id);
    const row = page.getByRole("row").filter({ has: page.getByRole("link", { name: id }) });
    await expect(row.getByRole("cell").nth(0)).toHaveText("3");
    await expect(row.getByRole("cell").nth(1)).toHaveText("10");
    await page.getByRole("link", { name: id }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(id);
  });

  test("[LSX-1] the list comes with the page and doesn't wait for anything else", async ({ page, request }) => {
    const id = `0-${newId("early")}`;
    await send(scores(id, [5]));
    expect(await (await request.get("/tests")).text()).toContain(id);
    await page.route("**/api/**", (route) => route.abort());
    await page.goto("/tests");
    await expect(page.getByRole("link", { name: id })).toBeVisible();
  });

  test("[CHK-7] [CHK-8] the list shows merged scans, and only the test's own page mentions scans to check", async ({ page }) => {
    const id = newId("check");
    await send(doc(paper({ test: id, obtained: 9, extra: answers(6, 10) }), paper({ test: id, obtained: 4 })));
    await page.goto("/tests");
    await page.getByLabel("Find a test").fill(id);
    await expect(page.getByRole("row").nth(1)).toContainText("2 scans, 1 merged");
    await expect(page.getByText("to check")).toHaveCount(0);
    await open(page, id);
    await expect(page.getByRole("link", { name: "1 scan to check" })).toBeVisible();
    await present(page);
    await expect(page.getByText("to check")).toHaveCount(0);
  });
});

test.describe("test page", () => {
  test("[DET-1] [DET-2] [DSH-1] shows all eight statistics, each named by its label", async ({ page }) => {
    const id = newId();
    await send(scores(id, [2, 4, 4, 4, 5, 5, 7, 9]));
    await open(page, id);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(id);
    const expected = { "Mean 50%": "50%", "Count 8": "8", "Minimum 20%": "20%", "Maximum 90%": "90%", "Lower quartile p25 40%": "40%", "Median p50 45%": "45%", "Upper quartile p75 55%": "55%", "Standard deviation 20%": "20%" };
    for (const [name, value] of Object.entries(expected)) {
      const stat = page.getByRole("group", { name, exact: true });
      await expect(stat).toHaveText(value);
      await expect(page.locator("dd").filter({ has: stat })).toHaveCount(1);
    }
  });

  test("[DET-3] [DET-4] [DET-5] [DSH-10] the histogram is named and every bar describes itself", async ({ page }) => {
    const id = newId();
    await send(scores(id, [0, 1, 7, 9, 10]));
    await open(page, id);
    const chart = page.getByRole("figure", { name: /histogram/i });
    const bars = chart.getByRole("img");
    await expect(bars).toHaveCount(10);
    await expect(bars.nth(0)).toHaveAccessibleName("0% to 10%: 1 student");
    await expect(bars.nth(2)).toHaveAccessibleName("20% to 30%: 0 students");
    await expect(bars.nth(9)).toHaveAccessibleName("90% to 100%: 2 students");
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(chart).toContainText("Average");
    await expect(chart).toContainText("Middle half of students");
    await expect(chart).toContainText("Typical spread around the average");
  });

  test("[DET-7] [DET-8] [DET-9] [DET-10] [DSH-4] [DSH-8] updates itself, speaks once, and is silent before that", async ({ page }) => {
    const id = newId();
    await send(scores(id, [5, 5, 5, 5, 5]));
    const said = await listen(page);
    await open(page, id);
    const refreshed = page.locator(".refreshed");
    await expect(refreshed).toContainText(/Last refreshed \d/);
    const before = await refreshed.textContent();
    await page.waitForTimeout(5000);
    expect(await refreshed.textContent()).not.toBe(before);
    expect(await said()).toEqual([]);

    const sent = Date.now();
    await send(doc(paper({ test: id, student: "90", obtained: 10 }), paper({ test: id, student: "91", obtained: 10 })));
    await expect(page.getByRole("group", { name: /count/i })).toContainText("7");
    expect(Date.now() - sent).toBeLessThan(10_000);
    await expect(page.getByRole("status")).toHaveText("2 new results. 7 students so far, mean 64.3%.");
    await expect(page.locator(".stat-mean .delta")).toHaveText("▲ up 14.3");
    await page.waitForTimeout(3000);
    expect(new Set(await said()).size).toBe(1);
  });

  test("[DET-4] bars stay visible in high-contrast mode", async ({ browser }) => {
    const id = newId();
    await send(scores(id, [5, 5, 5, 5, 5]));
    const page = await browser.newPage({ forcedColors: "active" });
    await open(page, id);
    const colours = await page.locator(".bar-fill").nth(5).evaluate((bar) => [getComputedStyle(bar).backgroundColor, getComputedStyle(document.body).backgroundColor]);
    expect(colours[0]).toBe("rgb(255, 201, 51)");
    expect(colours[0]).not.toBe(colours[1]);
    await page.close();
  });

  test("[DET-6] an unknown test says so, links back, and opens when results arrive", async ({ page }) => {
    const id = newId("later");
    const response = await open(page, id);
    expect(response!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Test not found" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /tests/i })).toHaveAttribute("href", "/tests");
    await send(scores(id, [5]));
    await expect(page.getByRole("heading", { level: 1, name: `Test ${id}` })).toBeVisible();
  });

  test("[DET-11] [DSH-7] nothing moves when reduced motion is on", async ({ browser }) => {
    const id = newId();
    await send(scores(id, [5, 6, 7, 8, 9]));
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await open(page, id);
    const moving = () => page.evaluate(() => document.getAnimations().length);
    expect(await moving()).toBe(0);
    await send(scores(id, [5, 6, 7, 8, 9, 10, 10]));
    await expect(page.getByRole("group", { name: /count/i })).toHaveText("7");
    expect(await moving()).toBe(0);
    await present(page);
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
    await page.close();
  });

  test("[DSH-2] [DSH-5] [DSH-6] Latest lists real deliveries as groups", async ({ page }) => {
    const id = newId();
    await send(scores(id, [5, 5, 5, 5, 5]));
    await send(scores(id, [7, 5, 5, 5, 5, 8, 8]));
    await open(page, id);
    await page.getByRole("button", { name: "Latest" }).click();
    const feed = page.getByRole("region", { name: "Just in" }).getByRole("listitem");
    await expect(feed).toHaveCount(2);
    await expect(feed.first()).toContainText("2 new results");
    await expect(feed.first()).toContainText("1 mark raised by rescans");
    await expect(page.locator("body")).not.toContainText("Austen");
  });

  test("[DSH-2] [DSH-9] [DSH-11] Explain describes each number and calls percentiles by their right name", async ({ page }) => {
    const id = newId();
    await send(scores(id, [2, 4, 4, 4, 5, 5, 7, 9]));
    await open(page, id);
    await page.getByRole("button", { name: "Explain" }).click();
    for (const [title, sentence] of [
      ["The average score", "each student gets 50%"],
      ["The student in the middle", "the one in the middle has 45%"],
      ["A quarter of the way up", "A quarter of students scored 40% or less"],
      ["Three quarters of the way up", "The middle half sit between 40% and 55%"],
      ["How spread out scores are", "about 20 points either side of the average"],
      ["The lowest score", "Nobody has scored below 20%"],
      ["The highest score", "The top score so far is 90%"],
      ["Students so far", "These numbers cover 8 students"],
    ] as const) {
      await page.getByRole("button", { name: title }).click();
      await expect(page.getByText(sentence)).toBeVisible();
    }
    await expect(page.locator("body")).not.toContainText(/confidence/i);
  });

  test("[DSH-9] Explain makes sense when scores reach 0% and 100%", async ({ page }) => {
    const id = newId();
    await send(scores(id, [0, 0, 0, 5, 10, 10, 10]));
    await open(page, id);
    await page.getByRole("button", { name: "Explain" }).click();
    for (const [title, sentence] of [
      ["The lowest score", "The lowest score so far is 0%"],
      ["The highest score", "At least one student got everything right"],
      ["A quarter of the way up", "At least a quarter of students scored 0%"],
      ["Three quarters of the way up", "At least a quarter of students got everything right"],
    ] as const) {
      await page.getByRole("button", { name: title }).click();
      await expect(page.getByText(sentence)).toBeVisible();
    }
  });

  test("[DSH-2] [DSH-6] Compare shows other tests, except ones small enough to identify someone", async ({ page }) => {
    const [id, other, tiny] = [newId(), newId("other"), newId("tiny")];
    await send(doc(...[id, other].flatMap((t) => [1, 2, 3, 4, 5].map((s) => paper({ test: t, student: String(s) }))), paper({ test: tiny })));
    await open(page, id);
    await page.getByRole("button", { name: "Compare" }).click();
    const list = page.getByRole("region", { name: /beside the most recently updated/ });
    await expect(list.getByRole("link").first()).toBeVisible();
    await expect(list).not.toContainText(tiny);
  });

  test("[DSH-3] [DSH-7] presenter mode moves with the keyboard and can be paused", async ({ page }) => {
    const id = newId();
    await send(scores(id, [5, 6, 7, 8, 9]));
    await open(page, id);
    await page.getByRole("button", { name: "Pause ticker" }).click();
    await expect(page.locator(".ticker-belt")).toHaveCSS("animation-play-state", "paused");
    await present(page);
    await expect(page.locator("html")).toHaveAttribute("data-presenting");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("button", { name: "Latest" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.keyboard.press("ArrowRight");
    // Explain shows its place as a row of bubbles, with the current one shaded and always in its own position.
    const shaded = () => page.locator(".explain-side li[data-chosen]").evaluate((li) =>
      [[...li.parentElement!.children].indexOf(li), getComputedStyle(li, "::after").borderTopWidth !== "0px" && getComputedStyle(li, "::after").content !== "none"]);
    expect(await shaded()).toEqual([0, true]);
    await page.getByRole("button", { name: "The highest score" }).click();
    expect(await shaded()).toEqual([6, true]);
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
    await page.getByRole("button", { name: "Exit" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-presenting");
  });

  test("[DSH-13] the big screen holds back the numbers until there are five results", async ({ page }) => {
    const id = newId();
    await send(scores(id, [7]));
    await open(page, id);
    await present(page);
    await expect(page.getByRole("heading", { name: "Waiting for more results" })).toBeVisible();
    // Nothing on the page gives away the mark, to the eye or the ear.
    await expect(page.locator("main")).not.toContainText("70%");
    await send(scores(id, [7, 1, 2, 3, 4]));
    await expect(page.getByRole("group", { name: /mean/i })).toContainText("34%");
    await expect(page.getByRole("heading", { name: "Waiting for more results" })).toHaveCount(0);
    // The first average was one student's mark, so Latest leaves it out too.
    await page.getByRole("button", { name: "Latest" }).click();
    await expect(page.getByRole("heading", { name: "Just in" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Just in" })).not.toContainText("70%");
  });

  test("[OPS-1] warns about small groups, and about a lost connection", async ({ page }) => {
    const id = newId();
    await send(scores(id, [5]));
    await open(page, id);
    await expect(page.getByText(/With only 1 result, these numbers could reveal/)).toBeVisible();
    await page.route("**/live", (route) => route.abort());
    await expect(page.getByText("Connection lost.")).toBeVisible();
    await expect(page.getByRole("group", { name: /mean/i })).toContainText("50%");
  });
});

test.describe("Tally Room", () => {
  const row = (test_id: string, version: string, mean: number) => ({
    test_id, version, marks_available: 10, last_minute: 3, scans: { scans: 5, merged: 0, differs: 0 }, histogram: { bins: [], total: 5 },
    aggregate: { mean, stddev: 10, min: 10, max: 90, p25: 40, p50: 50, p75: 60, count: 5 },
  });
  const board = (page: Page) => page.getByRole("region", { name: "Newest results first" });

  /** The board updates every ten seconds, and straight away when someone comes back to the tab. */
  const refresh = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  /** Serves made-up totals, so other tests importing at the same time don't change the board. */
  async function serve(page: Page) {
    const now = { results: 10, tests: 2, last_minute: 6, listed: 2, page: null, board: [row("alpha", "1", 50), row("beta", "1", 60)] };
    await page.route("**/api/tally*", (route) => route.fulfill({ json: now }));
    await page.goto("/tally-room", { waitUntil: "networkidle" });
    await refresh(page);
    await expect(board(page).getByRole("link", { name: "Test alpha" })).toBeVisible();
    return now;
  }

  test("[TAL-1] [TAL-2] [TAL-6] shows the totals and a row for each test, newest first", async ({ page }) => {
    await send(scores(newId(), [5, 5, 5, 5, 5]));
    const said = await listen(page);
    const now = await serve(page);
    await expect(page.getByRole("definition")).toHaveText(["10", "6", "2"]);
    await expect(board(page).getByRole("listitem").first()).toContainText("Average 50%, 5 students. The middle half scored 40% to 60%. 3 new in the last minute.");
    now.results = 400_010;
    now.board = [row("beta", "2", 62), row("alpha", "1", 50)];
    await refresh(page);
    await expect(board(page).getByRole("listitem").first()).toContainText("62%");
    await expect(page.getByRole("status")).toContainText("400,010 in so far.");
    expect((await said()).length).toBeLessThanOrEqual(2);
  });

  test("[ACC-6] a busy board speaks at most once every 30 seconds, and covers everything since", async ({ page }) => {
    await send(scores(newId(), [5, 5, 5, 5, 5]));
    await page.clock.install();
    const now = await serve(page);
    const spoken = page.getByRole("status");
    now.results = 400_000;
    await refresh(page);
    await expect(spoken).toContainText("400,000 in so far.");
    now.results = 400_005;
    await page.clock.runFor(11_000);
    now.results = 400_008;
    await page.clock.runFor(11_000);
    await expect(page.getByRole("definition").first()).toHaveText("400,008");
    await expect(spoken).toContainText("400,000 in so far.");
    await page.clock.runFor(11_000);
    await expect(spoken).toHaveText("8 new results. 400,008 in so far.");
  });

  test("[TAL-3] rows hold still while someone is choosing, but their numbers keep updating", async ({ page }) => {
    await send(scores(newId(), [5, 5, 5, 5, 5]));
    const now = await serve(page);
    const links = board(page).getByRole("listitem").getByRole("link");
    await links.first().hover();
    now.board = [row("beta", "2", 62), row("alpha", "1", 50)];
    await refresh(page);
    await expect(board(page)).toContainText("62%");
    await expect(links).toHaveText(["Test alpha", "Test beta"]);
    await page.mouse.move(0, 0);
    await expect(links).toHaveText(["Test beta", "Test alpha"]);
  });

  test("[TAL-7] the full list is paged, stays in order, and turns its own pages when presenting", async ({ page }) => {
    await send(scores(newId(), [5, 5, 5, 5, 5]));
    const tests = Array.from({ length: 20 }, (_, i) => row(String(101 + i), "1", 50));
    await page.route("**/api/tally*", (route) => {
      const number = Number(new URL(route.request().url()).searchParams.get("page")) || null;
      const board = number ? tests.slice((number - 1) * 8, number * 8) : tests.slice(-8).reverse();
      return route.fulfill({ json: { results: 100, tests: 22, listed: 20, last_minute: 0, page: number, board } });
    });
    await page.goto("/tally-room", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "All tests" }).click();
    const region = page.getByRole("region", { name: "All tests" });
    const links = region.getByRole("listitem").getByRole("link");
    await expect(links).toHaveText(tests.slice(0, 8).map((t) => `Test ${t.test_id}`));
    await expect(region).toContainText("1 to 8 of 20");
    await expect(region).toContainText("2 tests not shown, with fewer than five results");
    await page.getByRole("button", { name: "Previous" }).click();
    await expect(region).toContainText("17 to 20 of 20");
    await present(page);
    await expect(region).toContainText("1 to 8 of 20", { timeout: 15_000 });
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
    await page.getByRole("button", { name: "Newest" }).click();
    await expect(page.getByRole("region", { name: "Newest results first" }).getByRole("link").first()).toHaveText("Test 120");
  });

  test("[TAL-2] [TAL-5] presenter mode carries on between the Tally Room, the tests list and a test", async ({ page }) => {
    const id = newId("stage");
    await send(scores(id, [5, 6, 7, 8, 9]));
    await page.route("**/api/tally*", (route) => route.fulfill({ json: { results: 5, tests: 1, last_minute: 0, listed: 1, page: null, board: [row(id, "1", 70)] } }));
    await page.goto("/tally-room", { waitUntil: "networkidle" });
    await refresh(page);
    await present(page);
    await board(page).getByRole("link", { name: id }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(id);
    await expect(page.locator("html")).toHaveAttribute("data-presenting");
    const presenter = page.getByRole("group", { name: "Presenting" });
    // Pausing on one page keeps every page still, until someone presses Play.
    await presenter.getByRole("button", { name: "Pause" }).click();
    await presenter.getByRole("link", { name: "Tests" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Tests" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-presenting");
    await presenter.getByRole("link", { name: "Tally Room" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Tally Room" })).toBeVisible();
    await presenter.getByRole("link", { name: `Test ${id}` }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(id);
    await expect(presenter.getByRole("button", { name: "Play" })).toBeVisible();
    await expect(page.locator(".ticker-belt")).toHaveCSS("animation-play-state", "paused");
    await presenter.getByRole("button", { name: "Exit" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-presenting");
    await expect(page.getByRole("navigation")).toBeVisible();
  });

  test("[TAL-5] the menu icon presents the current page, or the Tally Room from a page that can't be presented", async ({ page }) => {
    const id = newId("icon");
    await send(scores(id, [5, 6, 7, 8, 9]));
    const icon = page.getByRole("navigation").getByRole("button", { name: "Switch to presentation mode" });
    for (const [path, heading] of [[`/tests/${id}`, `Test ${id}`], ["/tests", "Tests"], ["/review", "Tally Room"]] as const) {
      await page.goto(path);
      await icon.click();
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-presenting");
    }
  });
});

test.describe("review page", () => {
  test("[REV-1] [REV-2] [REV-3] [REV-4] [REV-5] [REV-7] staff can follow up a scan, with names hidden until asked for", async ({ page }) => {
    const id = newId("rev");
    await send(doc(
      paper({ test: id, student: "77001", obtained: 4, first: "Jo", last: "Marchbank" }),
      paper({ test: id, student: "77001", obtained: 9, first: "Amy", last: "Quillfeather", extra: answers(6, 10) }),
    ));
    await page.goto("/review");
    await page.getByLabel("Staff passcode").fill("nope");
    await page.getByRole("button", { name: "Open review" }).click();
    await expect(page.getByRole("alert")).toContainText("isn't right");
    await page.getByLabel("Staff passcode").fill("vicumbria-demo");
    await page.getByRole("button", { name: "Open review" }).click();
    await page.getByLabel("Test ID").fill(id);
    await page.getByLabel("Student number or surname").fill("quill");
    const card = page.getByRole("listitem").filter({ hasText: "Student 77001" });
    await expect(card.getByRole("row")).toHaveCount(3);
    await expect(card).toContainText("The summary says 9 out of 10, but the answers add up to 6 out of 10. We used the summary.");
    await expect(card).toContainText("Names differ");
    await expect(card.getByRole("row").filter({ hasText: "Used for the score" }).getByRole("cell")).toContainText(["9 out of 10", "6 out of 10", "Used"]);
    await expect(card.getByRole("row").filter({ hasText: "Not used, lower mark" })).toContainText("4 out of 10");
    await expect(page.locator("body")).not.toContainText("Quillfeather");
    await page.getByLabel("Show names").check();
    await expect(card).toContainText("Amy Quillfeather");
    await page.reload();
    await expect(page.getByLabel("Show names")).not.toBeChecked();
    await page.getByLabel("Only scans to check").check();
    await page.getByLabel("Test ID").fill(id);
    await expect(card).toBeVisible();
  });

  test("[CHK-7] [REV-8] 'scans to check' leads straight to those scans", async ({ page }) => {
    const id = newId("check");
    await send(doc(
      paper({ test: id, student: "81001", obtained: 9, extra: answers(6, 10) }),
      paper({ test: id, student: "81002", obtained: 6, extra: answers(6, 10) }),
    ));
    await open(page, id);
    await page.getByRole("link", { name: "1 scan to check" }).click();
    await page.getByLabel("Staff passcode").fill("vicumbria-demo");
    await page.getByRole("button", { name: "Open review" }).click();
    await expect(page.getByLabel("Test ID")).toHaveValue(id);
    await expect(page.getByRole("heading", { name: "Student 81001" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Student 81002" })).toHaveCount(0);
  });

  test("[REV-6] the menu is the same on every page, and leaves the big screen in presenter mode", async ({ page }) => {
    const id = newId();
    await send(doc(paper({ test: id, obtained: 9, extra: answers(6, 10) })));
    for (const path of ["/tally-room", "/tests", "/", `/tests/${id}`, "/review"]) {
      await page.goto(path);
      await expect(page.getByRole("navigation").getByRole("link")).toHaveText(["Tally Room", "Tests", "Upload", "Review"]);
    }
    await open(page, id);
    await present(page);
    await expect(page.getByRole("navigation")).toBeHidden();
  });
});

test("[OPS-4] counts page views and clicks, and sends nothing about the test or the person", async ({ page }) => {
  const id = newId("private");
  await send(scores(id, [5, 6, 7, 8, 9]));
  const sent: string[] = [];
  page.on("request", (request) => request.url().endsWith("/api/usage") && sent.push(request.postData() ?? ""));
  await open(page, id);
  await page.getByRole("button", { name: "Explain" }).click();
  await expect.poll(() => sent).toEqual(['{"event":"viewed","name":"test"}', '{"event":"clicked","name":"explain"}']);
  const metrics = await (await fetch(`${process.env.API_URL || "http://localhost:4568"}/metrics`)).text();
  expect(metrics).toMatch(/markr_usage_total\{event="clicked",name="explain"\} [1-9]/);
});

test.describe("automated accessibility checks", () => {
  for (const theme of ["dark", "light"]) {
    test(`[DET-2] [DET-3] [ACC-1] every page passes in the ${theme} theme`, async ({ page }) => {
      test.setTimeout(90_000);
      const id = newId();
      await send(doc(...[4, 5, 6, 7, 8, 9].map((o, i) => paper({ test: id, student: String(i), obtained: o, extra: answers(i ? o : 1, 10) }))));
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      await page.goto("/");
      await picker(page).setInputFiles(file("<exam/>"));
      await uploadButton(page).click();
      await expect(page.getByRole("alert")).toBeVisible();
      await checkAccessibility(page);
      await page.goto("/tests");
      await page.getByLabel("Find a test").fill(id);
      await checkAccessibility(page);
      await page.goto("/tally-room");
      await expect(page.getByRole("region", { name: "Newest results first" })).toBeVisible();
      await checkAccessibility(page);
      await page.getByRole("button", { name: "All tests" }).click();
      await expect(page.getByRole("region", { name: "All tests" })).toBeVisible();
      await checkAccessibility(page);
      await open(page, id);
      for (const view of ["Live", "Latest", "Explain", "Compare"]) {
        await page.getByRole("button", { name: view, exact: true }).click();
        await checkAccessibility(page);
      }
      await present(page);
      await checkAccessibility(page, { presenting: true });
      await page.getByRole("link", { name: "Tests" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Tests" })).toBeVisible();
      await checkAccessibility(page, { presenting: true });
      await page.goto("/review");
      await page.getByLabel("Staff passcode").fill("vicumbria-demo");
      await page.getByRole("button", { name: "Open review" }).click();
      await page.getByLabel("Test ID").fill(id);
      await expect(page.getByText("Doesn't match")).toBeVisible();
      await checkAccessibility(page);
    });
  }

  test("[ACC-2] the keyboard never loses its place when a control disappears", async ({ page }) => {
    const id = newId();
    await send(scores(id, [5, 6, 7, 8, 9]));
    const press = async (name: string | RegExp) => {
      await page.getByRole("button", { name, exact: true }).first().focus();
      await page.keyboard.press("Enter");
    };
    await page.goto("/");
    await picker(page).setInputFiles(file("<exam/>"));
    await press("Upload");
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(uploadButton(page)).toBeFocused();
    await press("Remove");
    await expect(picker(page)).toBeFocused();

    await page.goto("/review");
    const passcode = page.getByLabel("Staff passcode");
    await passcode.fill("wrong");
    await press("Open review");
    await expect(passcode).toBeFocused();
    await expect(passcode).toHaveAccessibleDescription(/isn't right/);
    await passcode.fill("vicumbria-demo");
    await press("Open review");
    await expect(page.getByLabel("Student number or surname")).toBeFocused();
    await press("Lock");
    await expect(passcode).toBeFocused();

    await open(page, id);
    await press("Switch to presentation mode");
    await expect(page.getByRole("group", { name: "Presenting" })).toBeFocused();
    await press("Exit");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("main").getByRole("button", { name: "Switch to presentation mode" })).toBeFocused();
  });

  test("[ACC-5] listening starts with the gist, then headings to jump between", async ({ page }) => {
    const id = newId();
    await send(scores(id, [5, 6, 7, 7, 9]));
    await open(page, id);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 }).locator("+ p")).toHaveText(
      "5 students so far, with an average of 68%. The middle half scored 60% to 70%. The most common range is 70% to 80%, with 2 students.",
    );
    await expect(main.getByRole("heading")).toHaveText([`Test ${id}`, "How the scores are spread", "More statistics"]);
    await page.getByRole("button", { name: "Explain" }).click();
    // Each explanation is read with its button, without having to choose it first.
    await expect(page.getByRole("button", { name: "The highest score" })).toHaveAccessibleDescription("The top score so far is 90%.");
  });

  test("[ACC-3] searching, file problems and a lost connection are all announced", async ({ page }) => {
    const id = newId("say");
    await send(scores(id, [5, 6, 7, 8, 9]));
    const said = await listen(page);
    await page.goto("/tests");
    await page.getByLabel("Find a test").fill(id);
    await expect.poll(said).toContainEqual(expect.stringMatching(/^1 of .* match\.$/));
    await page.goto("/");
    await picker(page).setInputFiles(file(""));
    await expect.poll(said).toContain("This file is empty. Choose a different one.");
    await open(page, id);
    await page.route("**/api/**", (route) => route.abort());
    await expect.poll(said).toContainEqual(expect.stringMatching(/^Connection lost\./));
  });

  test("[ACC-4] every page fits a 320-pixel screen, the same as zooming to 400%, without scrolling sideways", async ({ page }) => {
    const id = newId();
    await send(doc(paper({ test: id, obtained: 9, extra: answers(6, 10) })));
    await page.setViewportSize({ width: 320, height: 640 });
    const tooWide = () => page.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll("main *")]
        .filter((e) => e.scrollWidth > e.clientWidth && /auto|scroll/.test(getComputedStyle(e).overflowX))
        .length + Number(document.documentElement.scrollWidth > innerWidth));
    for (const path of ["/", "/tests", "/tally-room", `/tests/${id}`, "/review"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await tooWide(), path).toBe(0);
    }
    await page.getByLabel("Staff passcode").fill("vicumbria-demo");
    await page.getByRole("button", { name: "Open review" }).click();
    await page.getByLabel("Test ID").fill(id);
    await expect(page.getByText("Doesn't match")).toBeVisible();
    expect(await tooWide(), "review results").toBe(0);
  });
});
