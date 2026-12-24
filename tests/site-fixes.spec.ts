/**
 * Small fixes found walking the live site as a new customer.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/site-fixes.spec.ts
 */
import { expect, test } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

test("someone who qualifies sees the form before anything else", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/eligibility")
  for (let i = 0; i < 6; i++) {
    await page.locator("main button:visible").filter({ hasText: /^\s*A/ }).first().click()
    await page.waitForTimeout(1_300)
  }
  await expect(page.getByRole("heading", { name: "You likely qualify" })).toBeVisible()
  const form = await page.locator("#lead-name").evaluate((node) => node.getBoundingClientRect().top + scrollY)
  expect(form).toBeLessThan(900)
  // Their answers are still one tap away, and can still be changed.
  await page.locator("summary", { hasText: "Your answers" }).click()
  await page.getByRole("button", { name: "Change" }).first().click()
  await expect(page.getByRole("heading", { name: /21 years/ })).toBeVisible()
})

test("the menu leads to the classes, and Partners matches how classes are paid", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto("/partners")
  await expect(page.locator(".desktop-nav").getByRole("link", { name: "Carry classes" })).toHaveAttribute("href", "/instructors")
  await expect(page.locator("main")).not.toContainText("handles registration and payment")
  await expect(page.locator("main").getByRole("link", { name: "Find my class" })).toHaveAttribute("href", "/yad")
})

test("labels can be read", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/faq")
  const clear = await page.locator(".related-card").first().evaluate((card) => {
    const chip = card.querySelector(".related-chip")!.getBoundingClientRect()
    return chip.left - card.getBoundingClientRect().left
  })
  expect(clear).toBeGreaterThan(100)
  await page.goto("/cost")
  const tag = await page.locator(".guide-hero .eyebrow").evaluate((node) => getComputedStyle(node).color)
  expect(tag).toBe("rgb(240, 203, 124)")
  await page.goto("/")
  const gap = await page.evaluate(() => {
    const title = document.querySelector("#closing-title")!.getBoundingClientRect()
    return document.querySelector("[data-closing-lede]")!.getBoundingClientRect().top - title.bottom
  })
  expect(gap).toBeGreaterThan(12)
})
