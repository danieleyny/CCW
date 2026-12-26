import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import { describePartnerLead, partnerIntroduction, type PartnerLeadSummary } from "@/lib/training/partner-lead"

export const PARTNER_LEAD_STATUSES = ["new", "introduced", "booked", "closed"] as const
export type PartnerLeadStatus = (typeof PARTNER_LEAD_STATUSES)[number]

export interface AdminPartnerLead extends PartnerLeadSummary {
  id: string
  name: string
  email: string
  mobile: string
  status: PartnerLeadStatus
  notes: string
  isTest: boolean
  /** How they found us, when we know. */
  foundThrough: string | null
  createdAt: string
  introduction: { subject: string; body: string }
}

type DB = SupabaseClient<Database>

function foundLabel(utm: unknown): string | null {
  const { found, utm_source, referrer } = (utm ?? {}) as { found?: { through?: string }; utm_source?: string; referrer?: string }
  return found?.through ?? utm_source ?? referrer ?? null
}

/** Null when the list can't be read, so the page can say so instead of showing "none". */
export async function loadPartnerLeads(db: DB): Promise<AdminPartnerLead[] | null> {
  const { data, error } = await db
    .from("training_partner_leads")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200)
  if (error) {
    console.error("[admin] partner requests unavailable", { code: error.code })
    return null
  }
  return data.map((row) => ({
    ...describePartnerLead(row),
    id: row.id,
    name: row.name,
    email: row.email,
    mobile: row.mobile,
    status: row.status as PartnerLeadStatus,
    notes: row.staff_notes,
    isTest: row.is_test,
    foundThrough: foundLabel(row.utm),
    createdAt: row.created_at,
    introduction: partnerIntroduction(row),
  }))
}

export async function newPartnerLeadCount(db: DB): Promise<number> {
  const { count, error } = await db
    .from("training_partner_leads")
    .select("id", { count: "exact", head: true })
    .eq("status", "new")
  if (error) throw error
  return count ?? 0
}
