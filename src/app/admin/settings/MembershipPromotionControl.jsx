"use client";

import { useActionState, useState } from "react";
import { saveMembershipPromotionAction } from "@/app/actions/membership-promotions";
import styles from "./membership-promotion.module.css";

export function NewMembershipPromotion({ monthlyPriceCents }) {
  const [version, setVersion] = useState(0);
  return <MembershipPromotionControl key={version} code="" trialDays={30} enabled={false} monthlyPriceCents={monthlyPriceCents} isNew onCreateAnother={() => setVersion(value => value + 1)} />;
}

export default function MembershipPromotionControl({ enabled, monthlyPriceCents, code = "LOCAL90", trialDays = 90, isNew = false, onCreateAnother }) {
  const [state, action, pending] = useActionState(saveMembershipPromotionAction, {});
  const savedCode = state.code ?? code;
  const savedDays = state.trialDays ?? trialDays;
  const [draftCode, setDraftCode] = useState(code);
  const [draftDays, setDraftDays] = useState(String(trialDays));
  const creating = isNew && !state.code;
  const [selection, setSelection] = useState(null);
  const [copyMessage, setCopyMessage] = useState("");
  const liveEnabled = state.enabled ?? enabled;
  const selectedEnabled = selection ?? liveEnabled;
  const hasChanges = creating || selectedEnabled !== liveEnabled || draftCode.trim().toUpperCase() !== savedCode || Number(draftDays) !== savedDays;
  const price = Number.isFinite(monthlyPriceCents)
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(monthlyPriceCents / 100)
    : null;

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(savedCode);
      setCopyMessage(`Code copied. You can share ${savedCode} privately.`);
    } catch {
      setCopyMessage(`Select ${savedCode} above and copy it to share.`);
    }
  }

  if (isNew && state.code) return <div className={styles.panel}>
    <h2 className={styles.title}>Coupon created</h2>
    <p role="status">{state.message}</p>
    <p>{state.code} offers {state.trialDays} free days. You can edit it in the coupon list above.</p>
    {onCreateAnother && <button type="button" className={styles.copyButton} onClick={onCreateAnother}>Create another coupon</button>}
  </div>;

  return (
    <div className={styles.panel}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Membership</p>
          <h2 className={styles.title}>{creating ? "Create a coupon" : "Coupon settings"}</h2>
          <p className={styles.subtitle}>A private welcome offer for new members.</p>
        </div>
        <span className={`${styles.badge} ${liveEnabled ? styles.active : styles.inactive}`}>
          <span className={styles.statusDot} aria-hidden="true" />
          {creating ? "New coupon" : liveEnabled ? "Active" : "Disabled"}
        </span>
      </header>

      {!creating && <div className={styles.coupon}>
        <div>
          <span className={styles.codeLabel}>Share this code</span>
          <code className={styles.code}>{savedCode}</code>
        </div>
        <button type="button" className={styles.copyButton} onClick={copyCode}>
          <span className="material-icons" aria-hidden="true">content_copy</span>
          Copy code
        </button>
      </div>}
      {copyMessage && <p className={styles.copyFeedback} aria-live="polite">{copyMessage}</p>}

      <dl className={styles.terms}>
        <div><dt>{creating ? "Trial offer" : "Saved free trial"}</dt><dd>{creating ? "Choose days below" : `${savedDays} days`}</dd></div>
        <div><dt>After the trial</dt><dd>{price ? <>{price}<span> / month</span></> : "Current monthly price"}</dd></div>
        <div><dt>Who can use it</dt><dd>New subscribers<span>Once per account</span></dd></div>
      </dl>

      <div className={styles.instructions}>
        <span className="material-icons" aria-hidden="true">info_outline</span>
        <p>Members enter the code in the <strong>Offer code</strong> field on their Billing page. A card is required at signup. Monthly billing starts after the free trial unless they cancel. Each account can use one trial offer.</p>
      </div>

      <form action={action} className={styles.form}>
        <input type="hidden" name="originalCode" value={savedCode} />
        <div className={styles.editFields}>
          <label>Coupon code<input name="code" value={draftCode} onChange={event => setDraftCode(event.target.value)} maxLength={40} minLength={3} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,39}" required disabled={pending} placeholder="e.g. WELCOME30" autoComplete="off" /></label>
          <label>Free days<input name="trialDays" type="number" min={1} max={730} step={1} required value={draftDays} onChange={event => setDraftDays(event.target.value)} disabled={pending} /></label>
        </div>
        {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
        <label className={styles.setting}>
          <span>
            <span className={styles.settingTitle}>{savedCode ? `Enable ${savedCode}` : "Enable coupon"}</span>
            <span className={styles.settingHelp}>Allow new members to redeem this coupon.</span>
          </span>
          <span className={styles.switch}>
            <input key={String(liveEnabled)} type="checkbox" name="enabled" value="yes" checked={selectedEnabled} disabled={pending}
              onChange={(event) => setSelection(event.target.checked)} />
            <span className={styles.track} aria-hidden="true" />
          </span>
        </label>
        <p className={styles.help}>Changes apply to new checkouts only. Existing trials and previously started checkouts keep their original free days. Renaming retires the old code for new uses. The code stays available until you disable it.</p>
        <footer className={styles.footer}>
          <p role="status" className={hasChanges ? styles.unsaved : styles.feedback}>
            {pending ? "Saving your changes…" : hasChanges ? "You have unsaved changes." : state.message || "Settings are up to date."}
          </p>
          <button type="submit" className={styles.saveButton} disabled={pending || !hasChanges}>
            {pending ? "Saving…" : creating ? "Create coupon" : "Save coupon settings"}
          </button>
        </footer>
      </form>
    </div>
  );
}
