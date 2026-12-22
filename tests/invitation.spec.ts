import { test, expect } from "@playwright/test"
for (const mode of ["no-js", "no-gl", "reduced", "motion"]) {
  test("invitation " + mode, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: mode !== "no-js",
      reducedMotion: mode === "reduced" ? "reduce" : "no-preference",
    })
    if (mode === "no-gl")
      await context.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null
      })
    const page = await context.newPage()
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    await page.goto("/pricing")
    const card = page.getByTestId("pricing-plan")
    const price = Number(await card.getAttribute("data-cents"))
    expect(price).toBeGreaterThan(0)
    await expect(card).toContainText(
      "$" + (price / 100).toLocaleString("en-US"),
    )
    const cta = page.getByRole("link", { name: "Continue to payment" })
    await expect(cta).toHaveAttribute(
      "href",
      "/portal/enroll?package=full_concierge",
    )
    for (const [width, height] of [
      [390, 844],
      [1366, 1024],
      [360, 640],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(mode === "motion" && width === 390 ? 4800 : 300)
      await expect(cta).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width)
      const button = await cta.boundingBox()
      expect(button!.y + button!.height).toBeLessThanOrEqual(height)
    }
    if (mode !== "no-js") {
      const trigger = page.getByRole("button", { name: /included/i })
      await trigger.click()
      await expect(page.getByRole("dialog")).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(trigger).toBeFocused()
    }
    expect(errors).toEqual([])
    await cta.click()
    await page.waitForURL(/auth\/login/)
    expect(new URL(page.url()).searchParams.get("redirect")).toBe(
      "/portal/enroll?package=full_concierge",
    )
    if (mode !== "no-js") {
      await page
        .getByRole("link", { name: "Create an account" })
        .first()
        .click()
      await expect(page.locator('input[name="redirect"]')).toHaveValue(
        "/portal/enroll?package=full_concierge",
      )
    }
    await context.close()
  })
}
