"use client";

import { BUSINESS_OPERATION_TYPES, getBusinessOperationTypes } from "@/lib/business-operations";
import styles from "./new/form.module.css";

export default function BusinessOperationFields({ values, onChange }) {
  const types = getBusinessOperationTypes(values);
  return <>
    <fieldset className={styles.operationOptions}>
      <legend className={styles.label}>How does your business operate? Check all that apply.</legend>
      {BUSINESS_OPERATION_TYPES.map((option) => <label key={option.value} className={styles.checkboxLabel}>
        <input type="checkbox" name="operationTypes" value={option.value} checked={types.includes(option.value)} onChange={(event) => onChange({ target: {
          name: "operationTypes", value: BUSINESS_OPERATION_TYPES.map((item) => item.value).filter((value) => value === option.value ? event.target.checked : types.includes(value)),
        } })} />
        <span>{option.label}</span>
      </label>)}
      <p className={styles.stepDescription}>A physical address is optional. Choose a primary city so local customers can find you.</p>
    </fieldset>
    {types.includes("MARKETS") && <div className={styles.formGroup}>
      <label htmlFor="calendarUrl" className={styles.label}>Festival and market calendar link (optional)</label>
      <input id="calendarUrl" name="calendarUrl" type="url" value={values.calendarUrl} onChange={onChange} placeholder="https://example.com/calendar" className={styles.input} />
      <p className={styles.stepDescription}>Customers can click “See my calendar” on your listing.</p>
    </div>}
    {types.includes("APPOINTMENT") && <div className={styles.formGroup}>
      <label htmlFor="appointmentContact" className={styles.label}>Contact for an appointment (optional)</label>
      <input id="appointmentContact" name="appointmentContact" value={values.appointmentContact} onChange={onChange} maxLength={300} placeholder="Call, email, or tell customers how to book" className={styles.input} />
    </div>}
    <div className={styles.formGroup}>
      <label htmlFor="additionalCommunities" className={styles.label}>Serves additional communities (optional)</label>
      <input id="additionalCommunities" name="additionalCommunities" value={values.additionalCommunities} onChange={onChange} placeholder="Round Rock, Georgetown, Cedar Park" aria-describedby="communities-help" className={styles.input} />
      <p id="communities-help" className={styles.stepDescription}>Separate community names with commas. Your listing can also appear in searches for these communities.</p>
    </div>
  </>;
}
