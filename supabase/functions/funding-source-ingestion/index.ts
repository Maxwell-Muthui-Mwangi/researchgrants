import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
function allowedHost(raw: string, allowed: string[]) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase();
    if (host.startsWith("[") || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/.test(host)) return false;
    return allowed.some((domain) => host === domain.toLowerCase() || host.endsWith("." + domain.toLowerCase()));
  } catch { return false; }
}
function nodeText(parent: Element, selector: string) {
  const node = parent.querySelector(selector);
  return node ? (node.getAttribute("href") || node.textContent || "").trim() : "";
}
async function ingestGrantsGov(admin: any, source: any, runId: string, startedAt: string) {
  const endpoint = "https://api.grants.gov/v1/api/search2";
  if (!allowedHost(endpoint, source.allowed_domains ?? [])) throw new Error("Grants.gov API host is not allowlisted");
  let seen = 0, added = 0, updated = 0, hitCount = 0;
  const maxPages = 20, rows = 100;
  for (let page = 0; page < maxPages; page++) {
    const startRecordNum = page * rows;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json", "User-Agent": "Ballershopke-BGI/1.0" },
      body: JSON.stringify({ rows, startRecordNum, oppStatuses: "forecasted|posted" }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Grants.gov API returned HTTP ${response.status}`);
    const payload = await response.json();
    if (payload.errorcode !== 0 || !payload.data) throw new Error("Grants.gov API returned an unsuccessful response");
    const items = payload.data.oppHits ?? [];
    hitCount = Number(payload.data.hitCount ?? hitCount);
    seen += items.length;
    for (const item of items) {
      const number = String(item.number ?? item.id ?? "");
      const title = String(item.title ?? "").trim().slice(0, 500);
      if (!number || !title) continue;
      const officialUrl = `https://www.grants.gov/search-results-detail/${encodeURIComponent(number)}`;
      if (!allowedHost(officialUrl, source.allowed_domains ?? [])) continue;
      const { data: saved, error } = await admin.from("funding_ingestion_items").upsert({
        source_id: source.id,
        external_id: number,
        title,
        summary: [item.agencyName, item.oppStatus, item.docType].filter(Boolean).join(" · "),
        canonical_url: officialUrl,
        published_at: item.openDate && !Number.isNaN(Date.parse(item.openDate)) ? new Date(item.openDate).toISOString() : null,
        raw_payload: item,
        last_seen_at: new Date().toISOString(),
      }, { onConflict: "source_id,external_id" }).select("first_seen_at").single();
      if (!error && saved) {
        if (Date.parse(saved.first_seen_at) >= Date.parse(startedAt)) added++;
        else updated++;
      }
    }
    if (!items.length || startRecordNum + items.length >= hitCount) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  await admin.from("ingestion_runs").update({ status: "succeeded", completed_at: new Date().toISOString(), items_seen: seen, items_added: added, items_updated: updated }).eq("id", runId);
  await admin.from("funding_sources").update({ last_ingested_at: new Date().toISOString(), last_checked_at: new Date().toISOString() }).eq("id", source.id);
  return { source: source.name, status: "succeeded", itemsSeen: seen, newItems: added, updatedItems: updated, totalAvailable: hitCount };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  const authHeader = req.headers.get("Authorization");
  const cronSecret = req.headers.get("x-bgi-cron-secret");
  const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply({ error: "Server configuration incomplete" }, 500);
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  let userId: string | null = null;
  let cronAuthorized = false;
  if (cronSecret) {
    const { data: validSecret, error: secretError } = await admin.rpc("is_valid_bgi_ingestion_secret", { p_secret: cronSecret });
    cronAuthorized = !secretError && validSecret === true;
  }

  if (!cronAuthorized) {
    if (!authHeader?.startsWith("Bearer ")) return reply({ error: "Sign-in or internal scheduler authentication required" }, 401);
    const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await userClient.auth.getUser(authHeader.slice(7));
    if (authError || !authData.user) return reply({ error: "Invalid or expired session" }, 401);
    userId = authData.user.id;
    const [{ data: platform }, { data: memberships }] = await Promise.all([
      admin.from("platform_memberships").select("role").eq("user_id", userId).eq("status", "active").maybeSingle(),
      admin.from("org_memberships").select("role").eq("user_id", userId).eq("status", "active"),
    ]);
    const allowed = ["platform_admin", "grant_reviewer"].includes(platform?.role ?? "") ||
      (memberships ?? []).some((m) => ["owner", "admin"].includes(m.role));
    if (!allowed) return reply({ error: "Organisation owner/admin or platform reviewer permission required" }, 403);
  }
  const { data: sources, error: sourceError } = await admin.from("funding_sources")
    .select("id,name,source_type,feed_url,allowed_domains")
    .eq("active", true).eq("ingestion_enabled", true).in("source_type", ["rss", "api"]);
  if (sourceError) return reply({ error: "Could not load source registry" }, 500);
  if (!sources?.length) return reply({ message: "No automated sources are enabled yet. Configure an official HTTPS feed or supported API.", sourcesProcessed: 0, itemsAdded: 0 });

  const results = [];
  for (const source of sources) {
    const { data: run, error: runError } = await admin.from("ingestion_runs")
      .insert({ source_id: source.id, initiated_by: userId, status: "running" }).select("id,started_at").single();
    if (runError || !run) { results.push({ source: source.name, status: "failed", reason: "Could not create run record" }); continue; }
    try {
      if (source.source_type === "api") {
        if (source.name !== "Grants.gov") throw new Error("No API adapter is registered for this source yet");
        results.push(await ingestGrantsGov(admin, source, run.id, run.started_at));
        continue;
      }
      if (!source.feed_url || !allowedHost(source.feed_url, source.allowed_domains ?? [])) throw new Error("Feed host is not HTTPS-allowlisted");
      const upstream = await fetch(source.feed_url, {
        headers: { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml", "User-Agent": "Ballershopke-BGI/1.0 (+official-source-index)" },
        redirect: "manual", signal: AbortSignal.timeout(12000),
      });
      if (!upstream.ok || upstream.status >= 300) throw new Error(`Feed returned HTTP ${upstream.status}; redirects are not followed`);
      const xml = await upstream.text();
      if (xml.length > 1_000_000) throw new Error("Feed exceeded 1 MB safety limit");
      const doc = new DOMParser().parseFromString(xml, "text/xml");
      if (!doc || doc.querySelector("parsererror")) throw new Error("Feed XML could not be parsed");
      const entries = Array.from(doc.querySelectorAll("item, entry")).slice(0, 100);
      let added = 0, updated = 0;
      for (const entry of entries) {
        const title = nodeText(entry, "title").slice(0, 500);
        const rawLink = nodeText(entry, "link");
        const link = rawLink ? new URL(rawLink, source.feed_url).toString() : "";
        const summary = nodeText(entry, "description, summary, content").slice(0, 5000);
        const externalId = (nodeText(entry, "guid, id") || link).slice(0, 1000);
        const publishedRaw = nodeText(entry, "pubDate, published, updated");
        const publishedAt = publishedRaw && !Number.isNaN(Date.parse(publishedRaw)) ? new Date(publishedRaw).toISOString() : null;
        if (!title || !externalId || !allowedHost(link, source.allowed_domains ?? [])) continue;
        const { data: saved, error } = await admin.from("funding_ingestion_items").upsert({
          source_id: source.id, external_id: externalId, title, summary, canonical_url: link,
          published_at: publishedAt, raw_payload: { feed_title: title, feed_date: publishedRaw },
          last_seen_at: new Date().toISOString(),
        }, { onConflict: "source_id,external_id" }).select("first_seen_at").single();
        if (!error && saved) {
          if (Date.parse(saved.first_seen_at) >= Date.parse(run.started_at)) added++;
          else updated++;
        }
      }
      await admin.from("ingestion_runs").update({ status: "succeeded", completed_at: new Date().toISOString(), items_seen: entries.length, items_added: added, items_updated: updated }).eq("id", run.id);
      await admin.from("funding_sources").update({ last_ingested_at: new Date().toISOString(), last_checked_at: new Date().toISOString() }).eq("id", source.id);
      results.push({ source: source.name, status: "succeeded", itemsSeen: entries.length, newItems: added, updatedItems: updated });
    } catch (e) {
      const reason = e instanceof Error ? e.message : "Unknown ingestion error";
      await admin.from("ingestion_runs").update({ status: "failed", completed_at: new Date().toISOString(), error_summary: reason.slice(0, 1000) }).eq("id", run.id);
      await admin.from("funding_sources").update({ last_checked_at: new Date().toISOString() }).eq("id", source.id);
      results.push({ source: source.name, status: "failed", reason });
    }
  }
  return reply({ message: "Ingestion completed. Discovered items remain pending human review; none are automatically verified or published.", sourcesProcessed: results.length, results });
});
