import Link from "next/link";

import {
  MEMBERSHIP_PRICE_CENTS,
  formatWholeDollarPrice,
} from "@/lib/pricing";

import styles from "@/app/pricing/pricing.module.css";

const membershipPrice = formatWholeDollarPrice(MEMBERSHIP_PRICE_CENTS);

const plans = [
  {
    name: "Localist User",
    price: "$0",
    cadence: "forever",
    description: "Explore the Texas local list, like businesses and happenings, and save your favorites.",
    features: ["Search businesses and happenings", "Like and save favorites", "Create a free account"],
    cta: "Explore Local",
    href: "/results",
  },
  {
    name: "Advertise Your Business",
    price: membershipPrice,
    cadence: "per month",
    description: "Build a complete business profile and get discovered by people nearby.",
    features: ["Publish your business listing", "Add contact details, photos, and links", "Manage your profile month to month"],
    cta: "List Your Business",
    href: "/post-your-business",
    featured: true,
  },
];

export default function PricingCards({ about = false }) {
  return (
    <div className={styles.plans}>
      {plans.map((plan) => (
        <article
          key={plan.name}
          className={`${styles.plan} ${plan.featured ? styles.planFeatured : ""}`}
        >
          {plan.featured ? <span className={styles.badge}>For Local Businesses</span> : null}
          <h2>{plan.name}</h2>
          {(!about || plan.featured) && <p className={styles.price}>
            {plan.price} <span>{plan.cadence}</span>
          </p>}
          <p className={styles.description}>{about && !plan.featured ? "Search the directory without signing in. To like businesses and save your favorites, create a free personal account. It’s quick and easy." : plan.description}</p>
          <ul>
            {plan.features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
          <Link href={about && plan.featured ? "/signup?intent=owner" : plan.href} className={styles.cta}>
            {about && plan.featured ? "Get Started" : plan.cta}
          </Link>
        </article>
      ))}
    </div>
  );
}
