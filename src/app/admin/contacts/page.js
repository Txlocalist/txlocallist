import { requireAdmin } from "@/lib/auth/session";
import { getContactBatches, getProspectTaxonomy } from "@/lib/business-prospects";
import { AdminShell } from "../AdminShell";
import ContactsManager from "./ContactsManager";
import styles from "./contacts.module.css";
export const dynamic = "force-dynamic";
export default async function ContactsPage({ searchParams }) {
  await requireAdmin();
  const [batches, taxonomy] = await Promise.all([getContactBatches(), getProspectTaxonomy()]);
  return <AdminShell activeTab="contacts"><header className={styles.header}><h1>Manage Contacts</h1><p>Campaign links, visits, and listing status.</p></header><ContactsManager initialBatch={(await searchParams)?.batchId || ""} batches={batches} cities={taxonomy.cities} /></AdminShell>;
}
