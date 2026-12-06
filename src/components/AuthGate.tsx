import { FormEvent, ReactNode, useEffect, useState } from "react";
import { ArrowRight, Building2, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { supabase } from "../lib/supabase";
import { ActiveOrganisation, OrgContext } from "../lib/OrgContext";

type MembershipRow = { organisation_id: string; role: ActiveOrganisation["role"]; organisations: { id: string; name: string; slug: string } | null };

export default function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<any>(null);
  const [organisations, setOrganisations] = useState<ActiveOrganisation[]>([]);
  const [active, setActive] = useState<ActiveOrganisation | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"signin"|"signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organisationName, setOrganisationName] = useState("Ballershopke");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadMemberships(userId: string) {
    const { data, error } = await supabase.from("org_memberships")
      .select("organisation_id,role,organisations(id,name,slug)")
      .eq("user_id", userId).eq("status", "active");
    if (error) { setError(error.message); return; }
    const rows = (data ?? []) as unknown as MembershipRow[];
    const items = rows.filter(r => r.organisations).map(r => ({
      id: r.organisations!.id, name: r.organisations!.name, slug: r.organisations!.slug, role: r.role,
    }));
    setOrganisations(items);
    setActive(current => current && items.some(o => o.id === current.id) ? current : items[0] ?? null);
    if (items.length) {
      await supabase.from("funding_alert_preferences").upsert(items.map(o => ({ organisation_id: o.id, user_id: userId, enabled: true, lead_days: [30,14,7,3,1], timezone: "Africa/Nairobi" })), { onConflict: "organisation_id,user_id", ignoreDuplicates: true });
    }
  }

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) void loadMemberships(data.session.user.id).finally(() => { if (mounted) setLoading(false); });
      else setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (next?.user) void loadMemberships(next.user.id);
      else { setOrganisations([]); setActive(null); }
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, []);

  async function submitAuth(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (!data.session) setNotice("Account created. Check your email to confirm your address, then sign in.");
        else setNotice("Account created successfully.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Authentication failed."); }
    finally { setBusy(false); }
  }

  async function createOrganisation(event: FormEvent) {
    event.preventDefault(); if (!session?.user) return;
    setBusy(true); setError("");
    try {
      const name = organisationName.trim();
      const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48) + "-" + crypto.randomUUID().slice(0,6);
      const { data: org, error: orgError } = await supabase.from("organisations")
        .insert({ name, slug, country_code: "KE", created_by: session.user.id })
        .select("id,name,slug").single();
      if (orgError) throw orgError;
      const { error: memberError } = await supabase.from("org_memberships")
        .insert({ organisation_id: org.id, user_id: session.user.id, role: "owner", status: "active" });
      if (memberError) throw memberError;
      const { error: profileError } = await supabase.from("organisation_profiles")
        .insert({ organisation_id: org.id, country_code: "KE", updated_by: session.user.id });
      if (profileError) throw profileError;
      const next: ActiveOrganisation = { ...org, role: "owner" };
      setOrganisations(prev => [...prev, next]); setActive(next);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create organisation."); }
    finally { setBusy(false); }
  }

  async function signOut() { await supabase.auth.signOut(); setSession(null); setActive(null); }

  if (loading) return <div className="auth-screen"><div className="auth-card"><div className="auth-logo">B</div><h2>Preparing your secure workspace</h2><p>Connecting to Ballershopke Grants Intelligence…</p></div></div>;

  if (!session?.user) return <div className="auth-screen"><div className="auth-card">
    <div className="auth-brand"><div className="auth-logo">B</div><div><b>ballershopke</b><small>GRANTS INTELLIGENCE</small></div></div>
    <div className="auth-eyebrow"><ShieldCheck size={14}/> PRIVATE FUNDING WORKSPACE</div>
    <h1>{mode === "signin" ? "Welcome back." : "Create your account."}</h1>
    <p className="auth-copy">Securely manage funding opportunities, projects and applications.</p>
    <form onSubmit={submitAuth}>
      <label>Email address<div className="auth-input"><Mail size={16}/><input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@organisation.org"/></div></label>
      <label>Password<div className="auth-input"><LockKeyhole size={16}/><input type="password" required minLength={8} autoComplete={mode==="signin"?"current-password":"new-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></div></label>
      {error && <div className="auth-error">{error}</div>}{notice && <div className="auth-notice">{notice}</div>}
      <button className="auth-submit" disabled={busy}>{busy?"Please wait…":mode==="signin"?"Sign in":"Create account"} <ArrowRight size={16}/></button>
    </form>
    <div className="auth-switch">{mode==="signin"?"New to BGI?":"Already have an account?"} <button onClick={()=>{setMode(mode==="signin"?"signup":"signin");setError("");setNotice("");}}>{mode==="signin"?"Create an account":"Sign in"}</button></div>
    <div className="auth-foot"><ShieldCheck size={14}/> Organisation data is protected by database-level access policies.</div>
  </div></div>;

  if (!active) return <div className="auth-screen"><div className="auth-card">
    <div className="auth-logo"><Building2 size={22}/></div><div className="auth-eyebrow">ORGANISATION SETUP</div><h1>Create your workspace.</h1>
    <p className="auth-copy">Your organisation is the private boundary for profiles, applications, budgets and alerts.</p>
    <form onSubmit={createOrganisation}><label>Organisation name<div className="auth-input"><Building2 size={16}/><input required minLength={2} value={organisationName} onChange={e=>setOrganisationName(e.target.value)}/></div></label>
    {error&&<div className="auth-error">{error}</div>}<button className="auth-submit" disabled={busy}>{busy?"Creating…":"Create organisation"} <ArrowRight size={16}/></button></form>
    <button className="auth-text-button" onClick={signOut}>Sign out</button>
  </div></div>;

  const value = { userId: session.user.id, email: session.user.email ?? "", organisation: active, signOut };
  return <OrgContext.Provider value={value}><div className="app-auth-bar"><span><Building2 size={14}/> {active.name} <small>· {active.role}</small></span><select aria-label="Switch organisation" value={active.id} onChange={e=>setActive(organisations.find(o=>o.id===e.target.value) ?? active)}>{organisations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select><button onClick={signOut}>Sign out</button></div>{children}</OrgContext.Provider>;
}
