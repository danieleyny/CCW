import { z } from "zod"

export const SESSION_SCHEMA = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
  label: z.string().min(1).max(80),
})
export type TrainingSession = z.infer<typeof SESSION_SCHEMA>

export const PUBLIC_CLASS_SCHEMA = z.object({
  id: z.string().uuid(), slug: z.string(), title: z.string(), sessions: z.array(SESSION_SCHEMA),
  locationPublic: z.string(), hoursCopy: z.string(), priceCents: z.number().int().nonnegative(),
  capacity: z.number().int().positive().nullable(), seatsLeft: z.number().int().nullable(),
  status: z.enum(["open", "almost_full", "sold_out", "closed"]), nextAfter: z.string().nullable(),
  instructorName: z.string().nullable(),
})
export type PublicTrainingClass = z.infer<typeof PUBLIC_CLASS_SCHEMA>

const personName = z.string().trim().min(1).max(80).regex(/^[A-Za-zÀ-ÿ .'-]+$/, "Use letters, spaces, apostrophes, or hyphens.")
export const TRAINING_REGISTRATION_SCHEMA = z.object({
  classId: z.string().uuid(), firstName: personName, lastName: personName,
  email: z.string().trim().email().max(254).toLowerCase(),
  mobilePhone: z.string().trim().max(30).regex(/^[+()\d .-]+$/).refine(v => v.replace(/\D/g, "").length >= 7),
  note: z.string().trim().max(500).optional().default(""),
  smsOptIn: z.boolean().optional().default(false),
}).strict()
export type TrainingRegistrationInput = z.infer<typeof TRAINING_REGISTRATION_SCHEMA>
