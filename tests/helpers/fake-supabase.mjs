/**
 * A tiny in-memory stand-in for Supabase, enough to walk the signed-in portal in
 * a browser test. Run it, then start the site with
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
 * PUT /__tables replaces the data; GET /__tables reads it back.
 */
import { createServer } from "node:http"

let tables = {}
const USER = { id: "user-1", aud: "authenticated", role: "authenticated", email: "test@example.test", created_at: "2026-12-01T00:00:00Z", app_metadata: {}, user_metadata: {} }

const matches = (row, [key, value]) => {
  const [op, ...rest] = value.split(".")
  const want = rest.join(".")
  const have = row[key]
  if (op === "eq") return String(have) === want
  if (op === "is") return String(have ?? null) === want
  if (op === "in") return want.slice(1, -1).split(",").map((x) => x.replaceAll('"', "")).includes(String(have))
  if (op === "not") return !matches(row, [key, want])
  return true
}

createServer(async (req, res) => {
  let body = ""
  for await (const chunk of req) body += chunk
  const url = new URL(req.url, "http://x")
  const send = (status, data) => {
    res.writeHead(status, { "content-type": "application/json", "content-range": "0-0/0", "access-control-allow-origin": "*" })
    res.end(JSON.stringify(data))
  }
  if (url.pathname === "/__tables") {
    if (req.method === "PUT") tables = JSON.parse(body)
    return send(200, tables)
  }
  if (url.pathname === "/auth/v1/user") return req.headers.authorization?.startsWith("Bearer ey") ? send(200, USER) : send(401, { message: "signed out" })
  // Any password opens an account or signs in, except this one.
  if (["/auth/v1/signup", "/auth/v1/token"].includes(url.pathname)) {
    if (JSON.parse(body).password === "the-wrong-key") return send(400, { error_code: "invalid_credentials", msg: "Invalid login credentials" })
    const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url")
    const access_token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: USER.id, exp: 4102444800, role: "authenticated" })}.c2ln`
    return send(200, { access_token, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user: USER })
  }
  if (url.pathname.startsWith("/rest/v1/rpc/")) return send(200, "claimed")
  if (!url.pathname.startsWith("/rest/v1/")) return send(404, {})

  const name = url.pathname.slice(9)
  const rows = (tables[name] ??= [])
  const filters = [...url.searchParams].filter(([key]) => !["select", "order", "limit", "offset", "on_conflict", "columns"].includes(key))
  const one = req.headers.accept?.includes("pgrst.object")
  let found = rows.filter((row) => filters.every((filter) => matches(row, filter)))
  if (req.method === "POST") {
    found = [JSON.parse(body)].flat().map((row) => ({ id: `${name}-${rows.length + 1}`, ...row }))
    rows.push(...found)
  }
  if (req.method === "PATCH") found.forEach((row) => Object.assign(row, JSON.parse(body)))
  if (name === "cases") found = found.map((row) => ({ ...row, clients: tables.clients?.find((c) => c.id === row.client_id) }))
  if (one) return found.length ? send(200, found[0]) : send(406, { code: "PGRST116", details: "The result contains 0 rows", message: "no rows" })
  send(200, found)
}).listen(54321, "127.0.0.1", () => console.log("fake supabase on 54321"))
