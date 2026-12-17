// Takes the README screenshots from a running demo-mode server. Used by .github/workflows/screenshots.yml;
// to run it yourself: `npm run build && RUNWAY_DEMO=1 npm start` in one terminal, then `npm run screenshots`.
// Writes docs/screenshots/*.png. Demo mode only: refuses to shoot a page that isn't showing sample data.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const url = process.env.SCREENSHOT_URL ?? "http://127.0.0.1:3000/";
const out = "docs/screenshots";
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
try {
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, colorScheme: "dark" });
  await desktop.goto(url, { waitUntil: "networkidle" });
  if (!(await desktop.getByText("Demo: sample data").count())) throw new Error("The page isn't in demo mode; start it with RUNWAY_DEMO=1.");

  // Hero: the summary cards and the cash flow chart.
  await shoot(desktop, `${out}/hero.png`, [".top", ".stats", ".panel:has(.chart)"]);
  // Budgets, insights and categories.
  await shoot(desktop, `${out}/budgets.png`, ["section.panel:has(.insights)", ".grid2"]);
  await desktop.screenshot({ path: `${out}/overview.png`, fullPage: true });

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: "dark", isMobile: true });
  await phone.goto(url, { waitUntil: "networkidle" });
  await phone.screenshot({ path: `${out}/mobile.png` });
  console.log(`Saved screenshots to ${out}/`);
} finally {
  await browser.close();
}

/** Screenshots the box that holds every matched element, with a little margin. */
async function shoot(page, path, selectors) {
  const boxes = [];
  for (const s of selectors) {
    const box = await page.locator(s).first().boundingBox();
    if (!box) throw new Error(`Nothing on the page matches ${s}`);
    boxes.push(box);
  }
  const pad = 20;
  const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
  const y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
  const right = Math.max(...boxes.map((b) => b.x + b.width)) + pad;
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + pad;
  await page.setViewportSize({ width: 1280, height: Math.ceil(bottom) + 40 });
  await page.screenshot({ path, clip: { x, y, width: right - x, height: bottom - y } });
}
