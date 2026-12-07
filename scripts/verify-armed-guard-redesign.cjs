/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require("@playwright/test")
const AxeBuilder = require("@axe-core/playwright").default
const { mkdirSync } = require("node:fs")
const assert = require("node:assert/strict")
const path = require("node:path")

async function run() {
  const output = process.env.ARMED_GUARD_SCREENSHOT_DIR || path.join(process.cwd(), "output", "armed-guard-preview")
  const baseUrl = process.env.ARMED_GUARD_TEST_URL || "http://localhost:3133"
  mkdirSync(output, { recursive: true })
  const browser = await chromium.launch({ channel: "chrome", headless: true })
  try {
    for (const width of [1440, 390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" })
      const page = await context.newPage()
      await page.goto(`${baseUrl}/armed-guard-interest`, { waitUntil: "networkidle" })
      assert.equal(await page.locator("h1").count(), 1)
      assert.match(await page.locator('meta[name="robots"]').getAttribute("content"), /noindex/)
      assert.equal(await page.getByRole("heading", { name: "Start your armed guard application." }).count(), 1)
      assert.equal(await page.getByRole("navigation", { name: "Primary navigation" }).count(), 0)
      assert.equal(await page.locator("#signup input[name=email]").count(), 1)
      assert.equal(await page.locator("#signup input[name=password]").count(), 1)
      assert.equal(await page.locator("#signup input[name=confirmPassword]").count(), 1)
      assert.equal(await page.locator("canvas[aria-hidden=true]").count(), 1)
      assert.equal(await page.locator("main details[open]").count(), 0)
      assert.equal(await page.locator("canvas").evaluate((el) => getComputedStyle(el).pointerEvents), "none")
      assert.equal(await page.locator("h1 span").evaluate((el) => getComputedStyle(el).animationName), "none")
      const dims = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: window.innerWidth }))
      assert.ok(dims.content <= dims.viewport, `horizontal overflow at ${width}: ${JSON.stringify(dims)}`)
      if (width !== 320) await page.screenshot({ path: `${output}/armed-guard-${width}.png`, fullPage: true, style: "nextjs-portal { display: none !important; }" })
      const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()
      console.log(`${width}px accessibility violations: ${JSON.stringify(accessibility.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })) })))}`)
      assert.equal(accessibility.violations.length, 0, `accessibility violations at ${width}px`)
      if (width === 390) {
        await page.getByRole("textbox", { name: "Your email address" }).fill("visitor@example.test")
        assert.equal(await page.getByRole("textbox", { name: "Your email address" }).inputValue(), "visitor@example.test")
        await page.getByText("What to gather", { exact: true }).click()
        assert.equal(await page.getByText("Current guard registration and training records").isVisible(), true)
        await page.getByRole("button", { name: "Create account", exact: true }).click()
        assert.equal(await page.evaluate(() => document.activeElement?.id), "guard-return-email")
      }
      await context.close()
    }
    const motionContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" })
    await motionContext.addInitScript(() => {
      window.guardDustFrames = 0
      const clear = CanvasRenderingContext2D.prototype.clearRect
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (this.canvas.getAttribute("aria-hidden") === "true") window.guardDustFrames++
        return clear.apply(this, args)
      }
    })
    const motionPage = await motionContext.newPage()
    await motionPage.goto(`${baseUrl}/armed-guard-interest`, { waitUntil: "networkidle" })
    await motionPage.waitForFunction(() => window.guardDustFrames > 2)
    await motionPage.getByText("The path: every step, who issues it", { exact: true }).click()
    await motionPage.locator("footer").scrollIntoViewIfNeeded()
    await motionPage.waitForTimeout(250)
    assert.ok(await motionPage.locator("canvas").evaluate(el => el.getBoundingClientRect().bottom <= 0), "hero must be outside the viewport for the pause test")
    const paused = await motionPage.evaluate(() => window.guardDustFrames)
    await motionPage.waitForTimeout(300)
    assert.equal(await motionPage.evaluate(() => window.guardDustFrames), paused, "particles must pause off-screen")
    await motionPage.evaluate(() => window.scrollTo(0, 0))
    await motionPage.waitForFunction((count) => window.guardDustFrames > count, paused)
    await motionPage.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: true }); document.dispatchEvent(new Event("visibilitychange")) })
    const hidden = await motionPage.evaluate(() => window.guardDustFrames)
    await motionPage.waitForTimeout(300)
    assert.equal(await motionPage.evaluate(() => window.guardDustFrames), hidden, "particles must pause in a hidden tab")
    await motionContext.close()
    console.log("PASS: gold dust animates and pauses off-screen and in hidden tabs")
  } finally { await browser.close() }
}
run().catch((error) => { console.error(error); process.exitCode = 1 })
