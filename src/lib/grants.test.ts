import { describe, expect, it } from "vitest";
import { assessEligibility, calculateBudget, type CallRequirements, type OrganisationProfile } from "./grants";
const profile: OrganisationProfile = { entityType: "Private company", country: "Kenya", registered: true, yearsOperating: 4, auditedAccounts: true, taxCompliant: true, bankReady: true, sectors: ["AI & Technology"] };
const requirements: CallRequirements = { verified: true, allowedEntityTypes: ["Private company"], allowedCountries: ["Kenya"], minYearsOperating: 2, requiresRegistration: true, requiresAuditedAccounts: true, requiresTaxCompliance: true, requiresBankAccount: true, sectors: ["AI & Technology"] };
describe("eligibility assessment", () => {
 it("marks all satisfied, verified requirements eligible", () => { expect(assessEligibility(profile, requirements).classification).toBe("eligible"); });
 it("treats missing evidence as potentially eligible, not eligible", () => { const result = assessEligibility({ ...profile, taxCompliant: null }, requirements); expect(result.classification).toBe("potentially_eligible"); });
 it("does not declare eligibility when call requirements are unverified", () => { expect(assessEligibility(profile, { ...requirements, verified: false }).classification).toBe("needs_verification"); });
 it("marks a failed mandatory requirement ineligible", () => { expect(assessEligibility({ ...profile, registered: false }, requirements).classification).toBe("ineligible"); });
});
describe("budget calculation", () => {
 it("calculates direct costs and contingency", () => { const result = calculateBudget([{ quantity: 2, unitCost: 100, frequency: 3, kind: "direct", taxPct: 0 }], 10); expect(result.direct).toBe(600); expect(result.contingency).toBe(60); expect(result.total).toBe(660); });
 it("warns when an indirect cost cap is exceeded", () => { const result = calculateBudget([{ quantity: 1, unitCost: 100, frequency: 1, kind: "direct", taxPct: 0 }, { quantity: 1, unitCost: 60, frequency: 1, kind: "indirect", taxPct: 0 }], 0, 20); expect(result.warnings).toContain("Indirect costs exceed the funder cap"); });
});
