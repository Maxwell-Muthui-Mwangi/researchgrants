import { createContext, useContext } from "react";
export type ActiveOrganisation = { id: string; name: string; slug: string; role: "owner"|"admin"|"member"|"viewer" };
export type OrgContextValue = { userId: string; email: string; organisation: ActiveOrganisation; signOut: () => Promise<void> };
export const OrgContext = createContext<OrgContextValue | null>(null);
export function useOrgContext() {
  const value = useContext(OrgContext);
  if (!value) throw new Error("useOrgContext must be used inside AuthGate");
  return value;
}
