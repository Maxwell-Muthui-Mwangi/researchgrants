export type CriterionStatus = "met" | "not_met" | "unknown";
export type Requirement = { criterion_key: string; label: string; description?: string|null; criterion_type: string; required: boolean; accepted_values: unknown; minimum_value: number|null; maximum_value: number|null };
export type ApplicantProfile = { country_code: string|null; entity_type: string|null; registration_number: string|null; years_operating: number|null; sectors: string[]|null; tax_compliant: boolean|null; audited_accounts_available: boolean|null; bank_account_ready: boolean|null };
export type CriterionResult = { key: string; label: string; status: CriterionStatus; reason: string };
const list = (v: unknown): string[] => Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
const same = (a: string|null, values: string[]) => !!a && values.some(v => v.toLowerCase() === a.toLowerCase());
export function assessCall(profile: ApplicantProfile, requirements: Requirement[], sourceVerified: boolean) {
  const checks: CriterionResult[] = [];
  for (const r of requirements) {
    if (!r.required) continue;
    const key = r.criterion_key.toLowerCase();
    const accepted = list(r.accepted_values);
    let value: string|number|boolean|null = null;
    if (["country","country_code","applicant_country"].includes(key)) value = profile.country_code;
    else if (["sector","sectors","thematic_area"].includes(key)) value = profile.sectors?.join(", ") ?? null;
    else if (["entity_type","applicant_type","organisation_type","organization_type"].includes(key)) value = profile.entity_type;
    else if (["registration","registered","registration_required"].includes(key)) value = profile.registration_number ? true : null;
    else if (["years_operating","operating_years"].includes(key)) value = profile.years_operating;
    else if (["tax_compliant","tax_compliance"].includes(key)) value = profile.tax_compliant;
    else if (["audited_accounts","audited_accounts_available"].includes(key)) value = profile.audited_accounts_available;
    else if (["bank_account","bank_account_ready"].includes(key)) value = profile.bank_account_ready;

    let status: CriterionStatus = "unknown", reason = "Applicant evidence is missing or this criterion needs manual interpretation.";
    if (value === null) {
      status = "unknown";
    } else if (["country","country_code","applicant_country","entity_type","applicant_type","organisation_type","organization_type"].includes(key)) {
      status = accepted.length ? (same(String(value), accepted) ? "met" : "not_met") : "unknown";
      reason = status === "met" ? "Applicant value matches the accepted list." : status === "not_met" ? "Applicant value is outside the accepted list." : "Funder has not supplied accepted values.";
    } else if (["sector","sectors","thematic_area"].includes(key)) {
      const overlap = (profile.sectors ?? []).filter(s => accepted.some(v => v.toLowerCase() === s.toLowerCase()));
      status = accepted.length ? (overlap.length ? "met" : "not_met") : "unknown";
      reason = status === "met" ? `Matching sectors: ${overlap.join(", ")}` : status === "not_met" ? "No matching sector in the applicant profile." : "Funder has not supplied accepted sectors.";
    } else if (["years_operating","operating_years"].includes(key)) {
      const years = Number(value);
      status = (r.minimum_value === null || years >= r.minimum_value) && (r.maximum_value === null || years <= r.maximum_value) ? "met" : "not_met";
      reason = status === "met" ? "Years operating meets the recorded threshold." : "Years operating is outside the recorded threshold.";
    } else if (typeof value === "boolean") {
      status = value ? "met" : "not_met";
      reason = value ? "Requirement is recorded as satisfied." : "Requirement is recorded as not satisfied.";
    } else {
      status = "unknown";
    }
    checks.push({ key: r.criterion_key, label: r.label, status, reason });
  }
  const met = checks.filter(x=>x.status==="met").length;
  const failed = checks.filter(x=>x.status==="not_met");
  const unknown = checks.filter(x=>x.status==="unknown");
  const score = checks.length ? Math.round(met / checks.length * 100) : null;
  const classification = !sourceVerified || !checks.length ? "needs_verification" : failed.length ? "ineligible" : unknown.length ? "potentially_eligible" : "eligible";
  return { classification, score, checks, missingEvidence: unknown.map(x=>x.label), reasons: !sourceVerified ? ["Opportunity source is not verified."] : !checks.length ? ["No structured eligibility criteria have been reviewed."] : failed.length ? failed.map(x=>x.reason) : unknown.length ? unknown.map(x=>x.reason) : ["All recorded mandatory criteria are met."] };
}
export function scoreOpportunity(profile: ApplicantProfile, call: { sectors: string[]; eligible_countries: string[]; applicant_types: string[]; deadline_at: string|null }) {
  const hasProfile = !!(profile.country_code || profile.entity_type || profile.sectors?.length);
  if (!hasProfile) return { score: null as number|null, components: {}, rationale: "Complete the organisation profile before scoring." };
  const sector = call.sectors.length ? ((profile.sectors??[]).some(s=>call.sectors.some(v=>v.toLowerCase()===s.toLowerCase())) ? 35 : 0) : 18;
  const geography = call.eligible_countries.length ? (call.eligible_countries.some(c=>["GLOBAL","AFRICA","WORLDWIDE"].includes(c.toUpperCase())||c.toUpperCase()===profile.country_code?.toUpperCase()) ? 30 : 0) : 15;
  const applicant = call.applicant_types.length ? (call.applicant_types.some(v=>v.toLowerCase()===profile.entity_type?.toLowerCase()) ? 20 : 0) : 10;
  let runway = 8;
  if (call.deadline_at) {
    const days = (new Date(call.deadline_at).getTime()-Date.now())/86400000;
    runway = days < 0 ? 0 : days < 7 ? 2 : days < 14 ? 5 : 15;
  }
  const score = Math.min(100,sector+geography+applicant+runway);
  return { score, components: { sector_fit: sector, geographic_fit: geography, applicant_type_fit: applicant, preparation_runway: runway }, rationale: "Prioritisation estimate based on profile fit and preparation time. It is not an eligibility decision or a prediction of award success." };
}
