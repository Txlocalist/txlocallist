"use client";
import { useActionState } from "react";
import { claimProspectAction } from "@/app/actions/prospects";
import styles from "../preview.module.css";
export default function ClaimForm({ token, hasClaim = false }) {
  const [state, action, pending] = useActionState(claimProspectAction, { error: "" });
  return <form action={action} className={styles.claimForm}>
    <input type="hidden" name="token" value={token} />
    <label><input type="checkbox" name="confirmed" value="yes" required disabled={pending} /> I represent this business and am authorized to manage its listing.</label>
    {state.error ? <p role="alert">{state.error}</p> : null}
    <button className={styles.cta} type="submit" disabled={pending}>{pending ? "Preparing your listing…" : hasClaim ? "Resume activation" : "Continue to subscription"}</button>
  </form>;
}
