import { describe, expect, it } from "vitest";
import { assessCall, scoreOpportunity, type ApplicantProfile, type Requirement } from "./matching";
const profile: ApplicantProfile = { country_code:"KE", entity_type:"Private company", registration_number:"C.123", years_operating:4, sectors:["AI & Technology"], tax_compliant:true, audited_accounts_available:null, bank_account_ready:true };
const reqs: Requirement[] = [
 {criterion_key:"country",label:"Country",criterion_type:"country",required:true,accepted_values:["KE"],minimum_value:null,maximum_value:null},
 {criterion_key:"sector",label:"Sector",criterion_type:"sector",required:true,accepted_values:["AI & Technology"],minimum_value:null,maximum_value:null},
 {criterion_key:"years_operating",label:"Years operating",criterion_type:"number",required:true,accepted_values:[],minimum_value:2,maximum_value:null},
 {criterion_key:"audited_accounts_available",label:"Audited accounts",criterion_type:"boolean",required:true,accepted_values:[],minimum_value:null,maximum_value:null}
];
describe("funding eligibility",()=>{
 it("does not call a call eligible when evidence is missing",()=>{expect(assessCall(profile,reqs,true).classification).toBe("potentially_eligible");});
 it("returns needs_verification when source is not verified",()=>{expect(assessCall(profile,reqs,false).classification).toBe("needs_verification");});
 it("marks failed mandatory conditions ineligible",()=>{expect(assessCall({...profile,country_code:"UG"},reqs,true).classification).toBe("ineligible");});
 it("requires structured criteria",()=>{expect(assessCall(profile,[],true).classification).toBe("needs_verification");});
});
describe("opportunity prioritisation",()=>{
 it("scores profile and geography fit transparently",()=>{const result=scoreOpportunity(profile,{sectors:["AI & Technology"],eligible_countries:["KE"],applicant_types:["Private company"],deadline_at:null});expect(result.score).toBe(100);});
 it("does not score an empty profile",()=>{expect(scoreOpportunity({...profile,country_code:null,entity_type:null,sectors:[]},{sectors:[],eligible_countries:[],applicant_types:[],deadline_at:null}).score).toBeNull();});
});
