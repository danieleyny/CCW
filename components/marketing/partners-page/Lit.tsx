"use client"

import { useEffect, useRef, type ReactNode } from "react"

/** Marks its box with data-in once the reader reaches it. The lamps do the rest in CSS. */
export function Lit({ className, children }: { className: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current!
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        el.dataset.in = ""
        watch.disconnect()
      },
      { rootMargin: "0px 0px -25% 0px" },
    )
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return (
    <div ref={box} className={className}>
      {children}
    </div>
  )
}
