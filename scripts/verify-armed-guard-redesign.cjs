/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require("@playwright/test")
const AxeBuilder = require("@axe-core/playwright").default
const { mkdirSync } = require("node:fs")
const assert = require("node:assert/strict")
const path = require("node:path")

async function run() {
  const output = process.env.ARMED_GUARD_SCREENSHOT_DIR || path.join(process.cwd(), "output", "armed-guard-preview")
  mkdirSync(output, { recursive: true })
  const browser = await chromium.launch({ channel: "chrome", headless: true })
  try {
    for (const width of [1440, 390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" })
      const page = await context.newPage()
      await page.goto("http://localhost:3133/armed-guard-interest", { waitUntil: "networkidle" })
      assert.equal(await page.locator("h1").count(), 1)
      assert.match(await page.locator('meta[name="robots"]').getAttribute("content"), /noindex/)
      const dims = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: window.innerWidth }))
      assert.ok(dims.content <= dims.viewport, `horizontal overflow at ${width}: ${JSON.stringify(dims)}`)
      if (width !== 320) await page.screenshot({ path: `${output}/armed-guard-${width}.png`, fullPage: true, style: "nextjs-portal { display: none !important; }" })
      const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()
      console.log(`${width}px accessibility violations: ${JSON.stringify(accessibility.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })) })))}`)
      assert.equal(accessibility.violations.length, 0, `accessibility violations at ${width}px`)
      if (width === 390) {
        const checks = page.getByRole("checkbox")
        assert.equal(await checks.count(), 4)
        const result = page.locator('[aria-live="polite"]').filter({ hasText: "Tick what applies" })
        await result.waitFor()
        const posts = []
        page.on("request", (request) => { if (request.method() === "POST") posts.push(request.url()) })
        await checks.nth(1).click()
        assert.equal(await page.getByText("Start with your guard registration").count(), 1)
        await checks.nth(1).click()
        await checks.nth(0).click()
        assert.equal(await page.getByText("Ask your employer first").count(), 1)
        await checks.nth(1).click()
        assert.equal(await page.getByText("One thing first").count(), 1)
        await checks.nth(3).click()
        assert.equal(await page.getByText("Let's confirm your category").count(), 1)
        await checks.nth(2).click()
        assert.equal(await page.getByText("You can start the conversation").count(), 1)
        assert.equal(posts.length, 0, "readiness answers must not be sent")
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.getByRole("button", { name: "Create account", exact: true }).click()
        assert.equal(await page.evaluate(() => document.activeElement?.id), "guard-return-email")
      }
      await context.close()
    }
  } finally { await browser.close() }
}
run().catch((error) => { console.error(error); process.exitCode = 1 })
