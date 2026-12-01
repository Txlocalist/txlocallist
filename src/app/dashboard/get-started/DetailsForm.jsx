"use client";

import { useActionState } from "react";
import { saveSetupDetails } from "./actions";
import styles from "./setup.module.css";

export default function DetailsForm({ listing, cities }) {
  const [state, action, pending] = useActionState(saveSetupDetails, {});
  return <form action={action} className={styles.form}>
    <label>Business name<input name="name" defaultValue={listing?.name} required minLength={3} maxLength={150} /></label>
    <label>About your business<textarea name="description" defaultValue={listing?.description} required minLength={20} maxLength={4000} rows={4} /></label>
    <label>City<select name="cityId" aria-label="City" required defaultValue={listing?.cityId || ""}><option value="">Choose a Texas city</option>{cities.map(city => <option key={city.id} value={city.id}>{city.name}</option>)}</select></label>
    <label>Street address (optional)<input name="address" defaultValue={listing?.address} maxLength={250} /></label>
    <label>Phone (optional)<input type="tel" name="phone" defaultValue={listing?.phone} maxLength={40} /></label>
    <label>Website (optional)<input type="url" name="website" defaultValue={listing?.website} maxLength={2048} /></label>
    {state?.error && <p role="alert">{state.error}</p>}
    <button disabled={pending}>{pending ? "Saving…" : "Save and continue"}</button>
  </form>;
}
