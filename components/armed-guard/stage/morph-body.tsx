"use client"

import { useLayoutEffect, useRef, type ReactNode } from "react"
import { MORPH_KEY, parseMorphSnapshot } from "./morph-snapshot"

const EASE = "cubic-bezier(.22,1,.36,1)"
export function MorphBody({ stateKey, children }: { stateKey: "signup" | "pay" | "processing" | "done" | "review"; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const oldContent = useRef<Node | null>(null)
  const lastHeight = useRef(0)
  const lastKey = useRef(stateKey)
  useLayoutEffect(() => {
    const shell = outer.current, content = inner.current, overlay = ghost.current
    if (!shell || !content || !overlay) return
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches
    const fullChange = lastKey.current !== stateKey
    let snapshot = null
    if (stateKey === "pay") {
      try { snapshot = parseMorphSnapshot(sessionStorage.getItem(MORPH_KEY)); sessionStorage.removeItem(MORPH_KEY) } catch { /* storage may be disabled */ }
    }
    if (snapshot) {
      window.scrollTo({ top: snapshot.scrollY, behavior: "instant" })
      const targetScroll = snapshot.scrollY
      requestAnimationFrame(() => {
        if (innerWidth < 760) document.querySelector("#signup")?.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" })
        else window.scrollTo({ top: targetScroll, behavior: "instant" })
      })
    }
    if (!reduced && stateKey !== "signup") {
      shell.getAnimations().forEach(animation => animation.cancel())
      const height = content.getBoundingClientRect().height
      const startHeight = snapshot?.bodyH ?? lastHeight.current
      if (startHeight && Math.abs(startHeight - height) > 1) shell.animate([{ height: `${startHeight}px`, overflow: "hidden" }, { height: `${height}px`, overflow: "hidden" }], { duration: 640, easing: EASE })
      if (fullChange && oldContent.current) {
        const fading = oldContent.current
        overlay.replaceChildren(fading)
        const fade = overlay.animate([{ opacity: 1, filter: "blur(0)", transform: "none" }, { opacity: 0, filter: "blur(5px)", transform: "translateY(-10px)" }], { duration: 300, easing: "ease-in" })
        const clear = () => { if (overlay.firstChild === fading) overlay.replaceChildren() }
        void fade.finished.then(clear, clear)
        oldContent.current = null
      }
      const rows = content.children.length === 1 ? content.firstElementChild?.children ?? content.children : content.children
      Array.from(rows).forEach((child, index) => child.animate(
        [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
        { duration: 510, delay: 115 + 38 * index, easing: EASE, fill: "backwards" },
      ))
      if (snapshot || fullChange) {
        const stage = shell.closest("[data-guard-stage]")
        stage?.querySelector("h1")?.animate([{ opacity: 0, filter: "blur(8px)", transform: "translateY(8px)" }, { opacity: 1, filter: "blur(0)", transform: "none" }], { duration: 560, easing: EASE })
        stage?.querySelector('[aria-current="step"] b')?.animate([{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], { duration: 500, easing: "cubic-bezier(.34,1.56,.64,1)" })
        stage?.querySelector('i[data-complete="true"]')?.animate([{ transform: "scaleX(0)", transformOrigin: "left" }, { transform: "scaleX(1)", transformOrigin: "left" }], { duration: 700, easing: "cubic-bezier(.65,0,.35,1)" })
      }
      const button = content.querySelector<HTMLElement>("[data-morph-cta]")
      if (button && snapshot) {
        const top = button.getBoundingClientRect().top - content.getBoundingClientRect().top
        button.animate([{ transform: `translateY(${snapshot.ctaTop - top}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 670, easing: EASE })
      }
    }
    lastKey.current = stateKey
    lastHeight.current = content.getBoundingClientRect().height
    const observer = new ResizeObserver(entries => {
      const next = entries[0]?.contentRect.height ?? 0
      const previous = lastHeight.current
      lastHeight.current = next
      if (!reduced && previous && next && Math.abs(previous - next) > 1 && lastKey.current === stateKey) {
        shell.getAnimations().forEach(animation => animation.cancel())
        shell.animate([{ height: `${previous}px`, overflow: "hidden" }, { height: `${next}px`, overflow: "hidden" }], { duration: 460, easing: EASE })
      }
    })
    observer.observe(content)
    return () => {
      if (!reduced) oldContent.current = content.cloneNode(true)
      observer.disconnect(); shell.getAnimations({ subtree: true }).forEach(animation => animation.cancel())
    }
  }, [stateKey])
  return <div ref={outer} data-morph-body style={{ position: "relative" }}><div ref={inner}>{children}</div><div ref={ghost} aria-hidden="true" inert style={{ position: "absolute", inset: "0 0 auto", pointerEvents: "none" }} /></div>
}
