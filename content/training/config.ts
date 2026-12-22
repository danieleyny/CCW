/** Public training copy. Keep the historic values until the owner reconciles them. */
export const HOURS_COPY = {
  whatYouGet: "16 + 2 hrs",
  phases: "18-hour course",
  planning: "18 h",
  classroom: "15 classroom hours",
} as const // CONFIRM: reconcile the public descriptions with the instructor's final course format.

export const TRAINING_PRICE_RANGE = "$500–650" // CONFIRM: retain the existing public range until the owner confirms the class-price relationship.
export const TRAINING_CLASS_PRICE_CENTS = 60_000

/** Training launch controls; every owner decision is deliberately centralized. */
export const TRAINING_CONFIG = {
  HOURS_COPY: HOURS_COPY.classroom,
  TRAINING_PRICE_RANGE,
  SHOW_INSTRUCTOR_NAME: false, // CONFIRM: instructor name is hidden unless explicitly approved.
  SHOW_SEATS_LIMITED: true, // CONFIRM: only keep true when a capacity is actually maintained.
  ID_RETENTION_DAYS: 30, // CONFIRM: retention period approved for instructor-required IDs.
} as const

export const TRAINING_PAYMENT_COPY = "You pay the training provider directly. We never charge for or mark up training."
export const REQUEST_RECEIVED = "Request received. We'll connect you with the training provider by email. You'll pay them directly."
