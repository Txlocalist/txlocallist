"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteBusinessApplicationAction } from "@/app/actions/applications";
import styles from "./applications.module.css";

export default function DeleteApplicationButton({ id, name }) {
  const dialog = useRef(null);
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    setPending(true); setError("");
    try {
      const result = await deleteBusinessApplicationAction({ id, confirmed: true });
      if (!result.success) { setError(result.error); return; }
      dialog.current.close(); router.refresh();
    } catch { setError("The application could not be deleted. Please try again."); }
    finally { setPending(false); }
  }
  return <>
    <button type="button" className={styles.deleteButton} onClick={() => { setError(""); dialog.current.showModal(); }}>Delete Application</button>
    <dialog ref={dialog} aria-labelledby={`delete-application-${id}`} className={styles.dialog} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <h2 id={`delete-application-${id}`}>Delete application from {name}?</h2>
      <p>This permanently removes the application and its stored resume. This cannot be undone.</p>
      {error && <p role="alert">{error}</p>}
      <div className={styles.actions}>
        <button type="button" disabled={pending} onClick={() => dialog.current.close()}>Cancel</button>
        <button type="button" className={styles.deleteButton} disabled={pending} onClick={remove}>{pending ? "Deleting…" : "Delete Application"}</button>
      </div>
    </dialog>
  </>;
}
