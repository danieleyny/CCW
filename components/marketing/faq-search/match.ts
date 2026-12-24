export interface Faq {
  q: string
  a: string
  /** Other words people use for this question. */
  also?: string
}

/** Little words that match everything and tell us nothing. */
const SKIP = new Set("a an the i me my we you your is are am be do does did can will to of for in on at and or it if how what when who with get need have has much many long".split(" "))

/** What someone typed, as the words worth looking for. */
export function wordsIn(text: string) {
  const all = text.toLowerCase().replace(/[^a-z0-9$ ]+/g, " ").split(/\s+/).filter(Boolean)
  const kept = all.filter((word) => !SKIP.has(word))
  return kept.length ? kept : all
}

/** Finds a word at the start of another, so "ref" finds "references". Plurals count as the same word. */
const has = (text: string, word: string) => {
  const stem = word.length > 4 ? word.replace(/(ies|es|s)$/, "") : word
  return text.toLowerCase().split(/[^a-z0-9$]+/).some((other) => other.startsWith(stem))
}

/**
 * The questions that fit, as positions in the list. A match in the question
 * itself, or in the other words for it, always beats one buried in an answer.
 */
export function search(faqs: Faq[], text: string): number[] {
  const words = wordsIn(text)
  if (!words.length) return faqs.map((_, i) => i)
  const by = (read: (faq: Faq) => string) => faqs.flatMap((faq, i) => (words.every((word) => has(read(faq), word)) ? [i] : []))
  const close = by((faq) => `${faq.q} ${faq.also ?? ""}`)
  return close.length ? close : by((faq) => `${faq.q} ${faq.also ?? ""} ${faq.a}`)
}

/** Splits a question so the words that matched can be marked. */
export function mark(question: string, text: string): { text: string; hit: boolean }[] {
  const words = text.trim() ? wordsIn(text) : []
  return question.split(/([A-Za-z0-9$]+)/).filter(Boolean).map((part) => ({ text: part, hit: words.some((word) => has(part, word)) }))
}
