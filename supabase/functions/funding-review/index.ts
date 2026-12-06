import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,70) || "funder";
const isAllowedHost = (raw: string, domains: string[]) => {
  try { const u=new URL(raw); return u.protocol==="https:" && !u.username && !u.password && !u.port && domains.some(d=>u.hostname===d||u.hostname.endsWith("."+d)); }
  catch { return false; }
};

Deno.serve(async (req: Request) => {
  if (req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if (req.method!=="POST") return reply({error:"POST required"},405);
  const auth=req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return reply({error:"Sign-in required"},401);
  const url=Deno.env.get("SUPABASE_URL"), anon=Deno.env.get("SUPABASE_ANON_KEY"), service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service) return reply({error:"Server configuration incomplete"},500);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:authData,error:authError}=await userClient.auth.getUser(auth.slice(7));
  if(authError||!authData.user) return reply({error:"Invalid or expired session"},401);
  const userId=authData.user.id;
  const {data:membership,error:membershipError}=await admin.from("platform_memberships").select("role,status").eq("user_id",userId).eq("status","active").maybeSingle();
  if(membershipError||!membership) return reply({error:"Platform review role has not been assigned to this account"},403);

  let body:any;
  try { body=await req.json(); } catch { return reply({error:"Invalid JSON body"},400); }
  const action=body?.action;
  if(!["reject","verify","publish"].includes(action)) return reply({error:"Unsupported review action"},400);
  const role=membership.role;
  if(action==="publish" && !["platform_admin","grant_publisher"].includes(role)) return reply({error:"Grant publisher permission required"},403);
  if(["verify","reject"].includes(action) && !["platform_admin","grant_reviewer"].includes(role)) return reply({error:"Grant reviewer permission required"},403);

  if(action==="reject"){
    const reason=String(body.reason??"").trim();
    if(reason.length<8) return reply({error:"Provide a short, evidence-based rejection reason"},400);
    const {error}=await admin.from("funding_ingestion_items").update({review_status:"rejected",review_notes:reason,reviewed_at:new Date().toISOString(),reviewed_by:userId}).eq("id",body.itemId).eq("review_status","pending_review");
    if(error) return reply({error:error.message},400);
    return reply({message:"Funding lead rejected and retained in the audit trail."});
  }

  if(action==="verify"){
    const itemId=String(body.itemId??"");
    const d=body.details??{};
    if(d.confirmOfficialSource!==true) return reply({error:"Confirm that you personally checked the official funder call."},400);
    const evidenceNote=String(d.evidenceNote??"").trim();
    if(evidenceNote.length<20) return reply({error:"Record at least 20 characters of verification evidence."},400);
    const {data:item,error:itemError}=await admin.from("funding_ingestion_items").select("*,funding_sources(name,organisation_name,allowed_domains,directory_url)").eq("id",itemId).eq("review_status","pending_review").single();
    if(itemError||!item) return reply({error:"Pending source item not found"},404);
    const source=item.funding_sources;
    if(!source||!isAllowedHost(item.canonical_url,source.allowed_domains??[])) return reply({error:"Opportunity URL is not within the source's HTTPS allowlist"},400);
    const agency=String(d.funderName??item.raw_payload?.agencyName??source.organisation_name??source.name).trim().slice(0,200);
    const funderSlug=slugify(agency);
    const {data:funder,error:funderError}=await admin.from("funders").upsert({name:agency,slug:funderSlug,website_url:source.directory_url,active:true},{onConflict:"slug"}).select("id").single();
    if(funderError||!funder) return reply({error:"Could not register the funder"},400);
    const deadline=d.deadlineAt?new Date(d.deadlineAt).toISOString():null;
    const {data:opportunity,error:oppError}=await admin.from("funding_opportunities").upsert({
      source_id:item.source_id,external_id:item.external_id,funder_id:funder.id,title:item.title,summary:item.summary,
      official_url:item.canonical_url,status:deadline&&new Date(deadline)<new Date()?"closed":"draft",
      verification_status:"verified",publication_status:"private",deadline_at:deadline,deadline_timezone:d.deadlineTimezone??"Africa/Nairobi",
      amount_min:d.amountMin===null||d.amountMin===""?null:Number(d.amountMin),
      amount_max:d.amountMax===null||d.amountMax===""?null:Number(d.amountMax),
      currency:d.currency?String(d.currency).toUpperCase():null,
      eligible_countries:Array.isArray(d.eligibleCountries)?d.eligibleCountries:[],
      sectors:Array.isArray(d.sectors)?d.sectors:[],
      applicant_types:Array.isArray(d.applicantTypes)?d.applicantTypes:[],
      last_verified_at:new Date().toISOString(),verified_by:userId,verification_notes:evidenceNote,
    },{onConflict:"source_id,external_id"}).select("id").single();
    if(oppError||!opportunity) return reply({error:oppError?.message??"Could not create verified opportunity"},400);
    const {error:verificationError}=await admin.from("source_verifications").insert({opportunity_id:opportunity.id,source_id:item.source_id,checked_url:item.canonical_url,verification_status:"verified",checked_by:userId,evidence_note:evidenceNote});
    if(verificationError) return reply({error:verificationError.message},400);
    const reqs=Array.isArray(d.requirements)?d.requirements:[];
    if(reqs.length){
      const rows=reqs.filter((x:any)=>x?.criterionKey&&x?.label).map((x:any)=>({opportunity_id:opportunity.id,criterion_key:String(x.criterionKey),label:String(x.label),description:x.description?String(x.description):null,criterion_type:x.criterionType??"boolean",required:x.required!==false,accepted_values:Array.isArray(x.acceptedValues)?x.acceptedValues:[],minimum_value:x.minimumValue===null||x.minimumValue===""?null:Number(x.minimumValue),maximum_value:x.maximumValue===null||x.maximumValue===""?null:Number(x.maximumValue)}));
      if(rows.length){const {error:reqError}=await admin.from("funding_requirements").upsert(rows,{onConflict:"opportunity_id,criterion_key"});if(reqError)return reply({error:reqError.message},400);}
    }
    await admin.from("funding_ingestion_items").update({review_status:"accepted",review_notes:evidenceNote,reviewed_at:new Date().toISOString(),reviewed_by:userId}).eq("id",item.id);
    return reply({message:"Source checked and opportunity verified. It remains private until a publisher approves it.",opportunityId:opportunity.id});
  }

  const opportunityId=String(body.opportunityId??"");
  const {data:opportunity,error:loadError}=await admin.from("funding_opportunities").select("id,deadline_at,verification_status,publication_status").eq("id",opportunityId).single();
  if(loadError||!opportunity) return reply({error:"Opportunity not found"},404);
  if(opportunity.verification_status!=="verified") return reply({error:"Only source-verified opportunities can be published"},409);
  const status=opportunity.deadline_at&&new Date(opportunity.deadline_at)<new Date()?"closed":opportunity.deadline_at&&new Date(opportunity.deadline_at).getTime()-Date.now()<7*86400000?"closing_soon":"open";
  const {error:publishError}=await admin.from("funding_opportunities").update({publication_status:"published",status}).eq("id",opportunityId);
  if(publishError) return reply({error:publishError.message},400);
  return reply({message:"Verified opportunity published to the applicant directory."});
});
