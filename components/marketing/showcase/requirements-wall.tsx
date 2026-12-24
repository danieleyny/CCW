"use client"

import { useEffect, useRef, useState } from "react"
import { FileText } from "lucide-react"
import { REQUIREMENT_GROUPS } from "./requirements-data"
import { SectionEyebrow } from "@/components/shared/section-eyebrow"

/**
 * B2 — the emotional centerpiece. The 24 documents a NYC carry application
 * actually requires, grouped by phase and carrying their citations. On scroll
 * into view each card settles into place (a staggered, restrained "snap"); under
 * `prefers-reduced-motion` they simply render in their ordered state. This is
 * the "look how much we track — and it's all handled" moment, live from the
 * same structure the app runs on.
 */

export function RequirementsWall() {
  const ref = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setInView(true)
          io.disconnect()
        }
      },
      { threshold: 0.15 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  let idx = 0
  return (
    <section
      ref={ref}
      data-inview={inView}
      className="req-wall border-y border-hairline bg-surface-2/40 py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionEyebrow>Twenty-four documents, in order</SectionEyebrow>
        <h2 className="mt-3 max-w-3xl font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Every piece the License Division asks for — tracked to its citation, in the order they want it.
        </h2>
        <p className="mt-3 max-w-2xl text-text-mid">
          Nothing here is a surprise, and nothing gets lost. Miss one and the application bounces; this is
          the list, grouped the way the case actually moves.
        </p>

        <div className="mt-10 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {REQUIREMENT_GROUPS.map((g) => (
            <div key={g.phase}>
              <div className="engraved mb-3 text-brass-bright">{g.phase}</div>
              <ul className="space-y-2">
                {g.items.map((it) => {
                  const delay = (idx++ % 12) * 45
                  return (
                    <li
                      key={it.label}
                      className="req-card flex items-start gap-2.5 rounded-lg border border-hairline bg-surface-1 p-3"
                      style={{ transitionDelay: `${delay}ms` }}
                    >
                      <FileText className="mt-0.5 size-4 shrink-0 text-brass" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium leading-snug">{it.label}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-text-low">{it.cite}</div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
