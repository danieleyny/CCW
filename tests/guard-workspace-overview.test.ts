import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { GuardWorkspaceOverview } from "@/components/portal/armed-guard/guard-workspace-overview"

describe("guard workspace progress", () => {
  it("directs a new applicant to intake without claiming a checklist exists", () => {
    const html = renderToStaticMarkup(createElement(GuardWorkspaceOverview, { firstName: "Taylor", intake: "incomplete", checklist: "review", waived: false, completed: 0, total: 0 }))
    expect(html).toContain("Continue my intake")
    expect(html).toContain("Payment confirmed")
    expect(html).not.toContain("Your checklist is ready")
  })
  it("shows verified checklist progress when the checklist is ready", () => {
    const html = renderToStaticMarkup(createElement(GuardWorkspaceOverview, { firstName: "Taylor", intake: "complete", checklist: "ready", waived: true, completed: 2, total: 6 }))
    expect(html).toContain("View my checklist")
    expect(html).toContain("2 of 6 checklist items complete")
    expect(html).toContain("Service fee waived")
  })
  it("does not claim completion when status could not be loaded", () => {
    const html = renderToStaticMarkup(createElement(GuardWorkspaceOverview, { firstName: "", intake: "unavailable", checklist: "unavailable", waived: false, completed: 0, total: 0 }))
    expect(html).toContain("Message my team")
    expect(html).toContain("Status unavailable")
    expect(html).not.toContain("Your checklist is ready")
  })
})
