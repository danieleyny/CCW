/** Exercises email ownership against local Supabase only; never sends real email. */
import { randomUUID } from "node:crypto"
import { afterAll, describe, expect, it } from "vitest"
import { adminClient, anonClient, supabaseReachable, SUPABASE_URL } from "./helpers/supabase"

const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(SUPABASE_URL)
const reachable = local && await supabaseReachable()
const admin = adminClient()
let createdUserId: string | null = null

describe.skipIf(!reachable)("guard email ownership in local Supabase", () => {
  afterAll(async () => {
    if (createdUserId) await admin.auth.admin.deleteUser(createdUserId)
  })

  it("creates an account and establishes a session only after the one-time email token is redeemed", async () => {
    const email = `guard-${randomUUID()}@example.test`
    const generated = await admin.auth.admin.generateLink({ type: "magiclink", email })
    expect(generated.error).toBeNull()
    expect(generated.data.user?.id).toBeTruthy()
    createdUserId = generated.data.user!.id
    const token = generated.data.properties?.hashed_token
    const tokenType = generated.data.properties?.verification_type
    expect(token).toBeTruthy()
    expect(["signup", "magiclink"]).toContain(tokenType)
    const client = anonClient()
    const verified = await client.auth.verifyOtp({ token_hash: token!, type: tokenType as "signup" | "magiclink" })
    expect(verified.error).toBeNull()
    expect(verified.data.user?.id).toBe(createdUserId)
    expect(verified.data.session).toBeTruthy()
    const claims = await client.auth.getClaims()
    expect(claims.error).toBeNull()
    expect(claims.data?.claims.amr).toEqual(expect.arrayContaining([expect.objectContaining({ method: "otp" })]))
    const password = `Local-test-${randomUUID()}!`
    expect((await client.auth.updateUser({ password })).error).toBeNull()
    await client.auth.signOut()
    const passwordLogin = await anonClient().auth.signInWithPassword({ email, password })
    expect(passwordLogin.error).toBeNull()
    expect(passwordLogin.data.user?.id).toBe(createdUserId)
    const replay = await anonClient().auth.verifyOtp({ token_hash: token!, type: tokenType as "signup" | "magiclink" })
    expect(replay.error).toBeTruthy()
  })
})
