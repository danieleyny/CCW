export const MORPH_KEY = "gln-ag-morph"
export type MorphSnapshot = { at: number; fromStep: 1; bodyH: number; ctaTop: number; cardTop: number; scrollY: number }

export function parseMorphSnapshot(raw: string | null, now = Date.now()): MorphSnapshot | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<MorphSnapshot>
    if (value.fromStep !== 1 || typeof value.at !== "number" || now - value.at < 0 || now - value.at >= 15000 ||
        ![value.bodyH, value.ctaTop, value.cardTop, value.scrollY].every(v => typeof v === "number" && Number.isFinite(v) && v >= 0)) return null
    return value as MorphSnapshot
  } catch { return null }
}

export function saveMorphSnapshot(form: HTMLFormElement) {
  const body = form.closest<HTMLElement>("[data-morph-body]")
  const stage = form.closest<HTMLElement>("[data-guard-stage]")
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')
  if (!body || !stage || !button) return
  const rect = body.getBoundingClientRect()
  const snapshot: MorphSnapshot = { at: Date.now(), fromStep: 1, bodyH: rect.height, ctaTop: Math.max(0, button.getBoundingClientRect().top - rect.top), cardTop: Math.max(0, stage.querySelector("#signup")?.getBoundingClientRect().top ?? 0), scrollY: window.scrollY }
  try { sessionStorage.setItem(MORPH_KEY, JSON.stringify(snapshot)) } catch { /* storage can be disabled */ }
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) stage.dataset.leaving = "true"
}
