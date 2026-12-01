import { createCheckoutSessionAction } from "@/app/actions/billing";
import styles from "../dashboard.module.css";
import billingStyles from "./billing.module.css";

export default function MembershipCheckoutForm({ plan, disabled, label, setupId }) {
  return <form action={createCheckoutSessionAction} className={billingStyles.checkoutForm}>
    <input type="hidden" name="planId" value={plan.id} />
    {setupId && <input type="hidden" name="setupId" value={setupId} />}
    <label>Offer code (optional)<input type="text" name="offerCode" maxLength={40} autoComplete="off" /></label>
    <p>Valid trial offers require a card. Your trial lasts the stated number of days, then renews at ${(plan.priceCents / 100).toFixed(2)}/month unless canceled in Billing.</p>
    <button type="submit" className={styles.subscriptionAction} disabled={disabled}>{label}</button>
  </form>;
}
