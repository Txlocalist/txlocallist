import { requireAdmin } from "@/lib/auth/session";
import { getProspectImportState, getProspectTaxonomy } from "@/lib/business-prospects";
import { AdminShell } from "../AdminShell";
import BusinessImportManager from "./BusinessImportManager";
export const dynamic = "force-dynamic";

export default async function OtherBusinessesPage() {
  await requireAdmin();
  const [state, taxonomy] = await Promise.all([getProspectImportState(), getProspectTaxonomy()]);
  return (
    <AdminShell activeTab="other-businesses">
      <BusinessImportManager initialState={state} taxonomy={taxonomy} />
    </AdminShell>
  );
}
