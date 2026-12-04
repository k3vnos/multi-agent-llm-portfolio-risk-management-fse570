import { expect, test, type Page } from "@playwright/test";

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  // the checks below use the locked run's numbers: start in Demo unless a test switched the mode itself
  await page.addInitScript(() => { if (!localStorage.getItem("source")) localStorage.setItem("source", "demo"); });
});
test.afterEach(() => { expect(errors, errors.join("\n")).toEqual([]); });

async function open(page: Page, hash: string, ready: string) {
  await page.goto(`/?t=${Date.now()}${hash}`);
  await expect(page.getByText(ready).first()).toBeVisible({ timeout: 20_000 });
}

test("the briefing is the start page and answers the three questions with the saved numbers", async ({ page, request }) => {
  await page.goto(`/?t=${Date.now()}`);
  await expect(page.getByTestId("three-questions")).toBeVisible({ timeout: 20_000 });
  for (const q of ["1 · What is happening?", "2 · Why alert or no alert?", "3 · What evidence supports it?"])
    await expect(page.getByText(q)).toBeVisible();
  const meta = await (await request.get("/replay/meta")).json();
  const s = await (await request.get(`/replay/snapshot/${meta.end}`)).json();
  await expect(page.getByTestId("why-alert")).toContainText(s.model.score.toFixed(2));
  await expect(page.getByTestId("why-alert")).toContainText(s.model.threshold.toFixed(2));
  await expect(page.getByTestId("replay-label")).toHaveText("Demo · locked research run, past data");
  await expect(page.getByTestId("chart-explanation")).toContainText("trading days");
});

test("COVID date: alert explained with score above the alert line", async ({ page }) => {
  await open(page, "#/home?date=2020-02-24", "What the data showed that day");
  await expect(page.getByTestId("why-alert")).toHaveText("Its score was 0.83, above its alert line of 0.32 — so it raised an alert.");
  await expect(page.getByTestId("evidence-rows")).toContainText("8 headlines");
});

test("briefing chart: hindsight only on request, clearly marked, and clicking the chart moves the date", async ({ page }) => {
  await open(page, "#/home?date=2020-02-24", "What the data showed that day");
  await expect(page.getByTestId("hindsight-note")).toHaveCount(0);
  await page.getByRole("button", { name: "Show what happened next" }).click();
  await expect(page.getByTestId("hindsight-note")).toContainText("None of this was known");
  await page.getByRole("button", { name: "Hide what happened next" }).click();
  await expect(page.getByTestId("hindsight-note")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /2008/ })).toHaveCount(0);
  const box = (await page.getByTestId("stress-chart").boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height / 2);
  await expect(page).not.toHaveURL(/date=2020-02-24/);
});

test("there is one mode: five pages, no mode toggle, and the date follows every page", async ({ page }) => {
  await open(page, "#/home?date=2020-02-24", "What the data showed that day");
  await expect(page.getByRole("button", { name: "Advanced" })).toHaveCount(0);
  for (const [name, hash] of [["Relationships", "relations"], ["My portfolio", "portfolio"], ["AI agents", "explain"], ["What we found", "findings"], ["Briefing", "home"]]) {
    await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#/${hash}\\?date=2020-02-24`));
  }
});

test("relationships: biggest changes or all current links, inspect a change", async ({ page }) => {
  await open(page, "#/relations?date=2020-02-24", "How to read this");
  await expect(page.getByTestId("dependence-note")).toHaveText("Arrows show estimated dependence, not proven cause.");
  await expect(page.getByTestId("top-changes").locator("li")).toHaveCount(5);
  const arrowsTop = await page.locator("[data-edge]").count();
  expect(arrowsTop).toBe(5);
  await page.getByRole("button", { name: "All current links" }).click();
  expect(await page.locator("[data-edge]").count()).toBeGreaterThan(5);
  await page.getByRole("button", { name: "Biggest changes" }).click();
  await page.getByTestId("top-changes").locator("button").first().click();
  await expect(page.getByTestId("simple-inspector")).toContainText("Estimated strength");
});

test("AI agents: rule-based briefing first, reliability card, no AI-written draft", async ({ page }) => {
  await open(page, "#/explain?date=2020-01-10", "Putting it together");
  await expect(page.getByTestId("agent-summaries")).toContainText("Graph agent");
  await expect(page.locator("body")).not.toContainText(/73%|24 evaluated|unverified draft/i);
  await expect(page.getByTestId("agent-reliability")).toContainText("80.5%");
  await expect(page.getByTestId("agent-reliability")).toContainText("57 distinct, 58 including one duplicate");
  await expect(page.getByTestId("agent-reliability")).toContainText("11 June 2020");
  await page.getByRole("button", { name: /Show the detailed evidence/ }).click();
  await expect(page.getByTestId("details-evidence")).toContainText("available 2020-01-10");
  await open(page, "#/explain?date=2023-03-08", "Putting it together");
  await expect(page.getByTestId("agent-summaries")).toContainText("missing data, not 'no news'");
});

test("what we found: six methods with the run's numbers, full results behind one expander", async ({ page, request }) => {
  await open(page, "#/findings", "Limitations");
  await expect(page.getByText("Our new signal did not beat the VIX.")).toBeVisible();
  await expect(page.getByTestId("finding-plain")).toContainText("the answer was no");
  const r = await (await request.get("/replay/research")).json();
  const six = ["vix", "bayes_logit:controls", "dcc_var", "bayes_logit:combined", "inst_composite", "bayes_logit:instability"];
  await expect(page.getByTestId("finding-table").locator("tbody tr")).toHaveCount(6);
  for (const m of six) {
    const row = r.primary.data.methods.find((x: { method: string }) => x.method === m);
    await expect(page.getByTestId("finding-bars").locator(`[data-method="${m}"]`)).toContainText(row.roc_auc.toFixed(2));
    await expect(page.getByTestId("finding-table").locator(`[data-method="${m}"]`)).toContainText(`${row.n_detected} of ${row.n_onsets}`);
  }
  await expect(page.getByTestId("track-record")).toHaveCount(0);
  await page.getByRole("button", { name: /Full results/ }).click();
  await expect(page.getByTestId("track-record").locator("tbody tr")).toHaveCount(14);
  await expect(page.getByTestId("differences")).toBeVisible();
  await expect(page.getByTestId("exploratory")).toBeVisible();
  await expect(page.getByTestId("audit")).not.toContainText("fail");
  const rep = r.reproducibility.status === "bit-identical" ? "bit-identical" : "reproducible from the same data snapshot";
  await expect(page.getByTestId("reproducibility")).toContainText(rep);
});

test("guided demo walks one script across the five pages", async ({ page }) => {
  await page.goto(`/?t=${Date.now()}`);
  await expect(page.getByTestId("three-questions")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "▶ Guided demo" }).click();
  const pages = ["home", "home", "relations", "portfolio", "explain", "findings"];
  for (let i = 0; i < pages.length; i++) {
    await expect(page.getByTestId("tour")).toContainText(`step ${i + 1} of 6`);
    await expect(page).toHaveURL(new RegExp(`#/${pages[i]}`));
    if (i < pages.length - 1) await page.getByTestId("tour").getByRole("button", { name: "Next", exact: true }).click();
  }
  await expect(page.getByTestId("tour")).toContainText("did not beat the VIX");
  await page.getByTestId("tour").getByRole("button", { name: "Finish" }).click();
  await expect(page.getByTestId("tour")).toHaveCount(0);
});

test("Live/Demo switch: Live shows the newest refreshed run, Demo the locked run, findings stay locked", async ({ page, request }) => {
  const live = await (await request.get("/replay/meta?source=live")).json();
  await open(page, "#/home", "What the data showed that day");
  await expect(page.getByTestId("source-note")).toContainText("Locked research run");
  for (const name of ["COVID-19 crash · Feb 2020", "Regional-bank stress · Mar 2023", "Tariff shock · Mar 2025"])
    await expect(page.getByRole("button", { name })).toBeVisible();
  await page.getByRole("button", { name: "● Live" }).click();
  if (live.live_available) {
    await expect(page.getByTestId("replay-label")).toHaveText("Live · latest market close", { timeout: 20_000 });
    await expect(page.getByTestId("source-note")).toContainText("Data to the close of");
    await expect(page.getByTestId("refresh-button").or(page.getByTestId("refresh-state"))).toBeVisible();
  } else {
    await expect(page.getByTestId("source-note")).toContainText("No live data yet", { timeout: 20_000 });
  }
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "What we found", exact: true }).click();
  await expect(page.getByTestId("finding-plain")).toContainText("21 stress onsets");
  await expect(page.getByTestId("findings-source")).toContainText("same in Live and Demo");
  await page.getByRole("button", { name: "Demo", exact: true }).click();
  await expect(page.getByTestId("source-note")).toContainText("Locked research run", { timeout: 20_000 });
});
