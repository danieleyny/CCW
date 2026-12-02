"use client"

import { useEffect, useRef, useState } from "react"
import {
  ARTICLE_TITLE_MAX_LENGTH,
  ARTICLE_TITLE_MIN_LENGTH,
  ARTICLE_TITLE_RECOMMENDED_LENGTH,
  fitArticleTitle,
} from "@/lib/blog/validation"
import { cn } from "@/lib/utils"

export function ArticleTitleInput({ defaultValue = "" }: { defaultValue?: string }) {
  const [title, setTitle] = useState(defaultValue)
  const inputRef = useRef<HTMLInputElement>(null)
  const hardLimitExceeded = title.length > ARTICLE_TITLE_MAX_LENGTH
  const recommendedLimitExceeded = title.length > ARTICLE_TITLE_RECOMMENDED_LENGTH

  useEffect(() => {
    inputRef.current?.setCustomValidity(
      hardLimitExceeded ? `Keep the article title to ${ARTICLE_TITLE_MAX_LENGTH} characters or fewer.` : ""
    )
  }, [hardLimitExceeded])

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="article-working-title" className="text-sm font-semibold text-[var(--text-hi)]">Working title</label>
        <span
          className={cn(
            "text-xs font-normal",
            hardLimitExceeded ? "text-red-600" : recommendedLimitExceeded ? "text-[#8A5B00]" : "text-[#18794E]"
          )}
          aria-live="polite"
        >
          {title.length}/{ARTICLE_TITLE_MAX_LENGTH}
        </span>
      </div>
      <input
        ref={inputRef}
        id="article-working-title"
        name="title"
        required
        minLength={ARTICLE_TITLE_MIN_LENGTH}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        aria-invalid={hardLimitExceeded}
        aria-describedby="article-working-title-help"
        className={cn(
          "mt-2 min-h-12 w-full rounded-xl border bg-white px-4 text-base",
          hardLimitExceeded ? "border-red-300" : "border-[var(--hairline)]"
        )}
        placeholder="NYC gun license proof of residence"
      />
      <div id="article-working-title-help" className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs leading-5 text-[var(--text-low)]">
        <span>
          {hardLimitExceeded
            ? `Nothing was cut off. Shorten by ${title.length - ARTICLE_TITLE_MAX_LENGTH} characters before generating.`
            : recommendedLimitExceeded
              ? `${ARTICLE_TITLE_RECOMMENDED_LENGTH} or fewer is recommended for search display; this title is still allowed.`
              : `${ARTICLE_TITLE_RECOMMENDED_LENGTH} characters or fewer is ideal for search display.`}
        </span>
        {recommendedLimitExceeded ? (
          <button
            type="button"
            onClick={() => setTitle(fitArticleTitle(title))}
            className="min-h-9 rounded-lg border border-[var(--hairline)] bg-white px-3 font-semibold text-[var(--text-hi)] hover:bg-[var(--surface-2)]"
          >
            Fit to {ARTICLE_TITLE_RECOMMENDED_LENGTH}
          </button>
        ) : null}
      </div>
    </div>
  )
}
