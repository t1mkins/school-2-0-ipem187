// IPEM 187 · deploy this single file as invite-staff.
// No keys in the source. Never return Auth responses, credentials or invite links.
const headers = {
  "Access-Control-Allow-Origin": "*", // Portable HTML has an opaque origin. No cookies.
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-region",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: string, http = 200) => Response.json({ status }, { status: http, headers });
const sending = new Set<string>();

function projectKey(legacy: string, bundle: string) {
  const key = Deno.env.get(legacy);
  if (key) return key;
  try {
    const value = JSON.parse(Deno.env.get(bundle) || "{}").default;
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply("method", 405);
  const authorization = req.headers.get("authorization") || "";
  if (!/^Bearer \S+$/i.test(authorization)) return reply("unauthorized", 401);
  if (
    req.headers.get("content-type")?.split(";")[0].trim() !== "application/json" ||
    Number(req.headers.get("content-length")) > 1024
  ) return reply("invalid", 400);
  const input = await req.json().catch(() => null);
  if (
    !input || Object.keys(input).length !== 2 || typeof input.email !== "string" ||
    !["editor", "admin"].includes(input.role)
  ) return reply("invalid", 400);
  const email = input.email.trim().toLowerCase();
  if (
    email.length > 254 || !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email) ||
    /\p{Cc}/u.test(email)
  ) return reply("invalid", 400);

  const url = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "");
  const apiKey = projectKey("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
  if (!url || !apiKey) return reply("config", 503);
  const caller = { apikey: apiKey, Authorization: authorization };
  const request = (path: string, auth: Record<string, string>, body?: object) =>
    fetch(url + path, {
      method: body ? "POST" : "GET",
      headers: { ...auth, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  // Verify the bearer with this project's Auth server, never by decoding claims locally.
  const session = await request("/auth/v1/user", caller);
  if (!session.ok) return session.status >= 500 ? reply("unavailable", 503) : reply("unauthorized", 401);
  const user = await session.json();
  if (!user?.id || !user.email_confirmed_at) return reply("forbidden", 403);
  const role = await request("/rest/v1/rpc/my_staff_role", caller, {});
  if (!role.ok) return reply("unavailable", 503);
  if (await role.json() !== "admin") return reply("forbidden", 403);
  if (email === user.email?.toLowerCase() || sending.has(email)) return reply("exists", 409);

  // Avoid simultaneous double taps on this worker. Recheck the project directory
  // for invitations made via the dashboard or a previous request.
  sending.add(email);
  let outcome = "unavailable";
  try {
    const query = new URLSearchParams({ select: "email", email: "eq." + email, limit: "1" });
    const check = await request("/rest/v1/rpc/list_staff_accounts?" + query, caller, {});
    if (check.status === 403) return reply("forbidden", 403);
    if (!check.ok) return reply("unavailable", 503);
    const matches = await check.json();
    if (!Array.isArray(matches)) return reply("unavailable", 503);
    if (matches.length) return reply("exists", 409);

    // This is the only privileged request. Never accept a project URL, metadata,
    // callback URL, target UUID or credentials from the submitted JSON.
    const key = projectKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
    if (!key) return reply("config", 503);
    const service: Record<string, string> = { apikey: key };
    if (!key.startsWith("sb_secret_")) service.Authorization = "Bearer " + key;
    outcome = "unknown";
    const invite = await request("/auth/v1/invite", service, { email });
    if (!invite.ok) {
      const error = await invite.json().catch(() => null);
      const code = error?.error_code || error?.code;
      if (invite.status === 429 || code === "over_email_send_rate_limit") return reply("limited", 429);
      if (code === "email_address_not_authorized") return reply("smtp", 422);
      if (code === "email_address_invalid" || code === "validation_failed") return reply("invalid", 400);
      if (["email_exists", "user_already_exists"].includes(code)) return reply("exists", 409);
      if ([401, 403].includes(invite.status)) return reply("config", 503);
      return reply("unknown", 502);
    }

    // Sending mail and assigning a role are separate operations. Never resend
    // automatically or overwrite a role if the second operation fails.
    outcome = "role_pending";
    const data = await invite.json();
    const invited = data?.user ?? data;
    if (
      !invited?.id || invited.id === user.id || invited.email?.toLowerCase() !== email ||
      !invited.invited_at || invited.email_confirmed_at
    ) return reply("role_pending", 202);
    const assigned = await request("/rest/v1/rpc/change_staff_role", caller, {
      account_id: invited.id,
      expected_email: invited.email,
      expected_role: null,
      new_role: input.role,
    });
    return assigned.ok ? reply("sent") : reply("role_pending", 202);
  } catch {
    return reply(outcome, outcome === "role_pending" ? 202 : 502);
  } finally {
    sending.delete(email);
  }
}

Deno.serve((req) => handle(req).catch(() => reply("unavailable", 503)));
