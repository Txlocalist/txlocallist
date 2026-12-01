import Image from "next/image";
import Link from "next/link";

import aboutBadgeImage from "@/app/assets/about-badge.webp";
import { Footer, Navbar } from "@/components";
import PricingCards from "@/components/PricingCards/PricingCards";

import styles from "./about.module.css";

export const metadata = {
  title: "About | TX Localist",
  description: "Learn what TX Localist is building for Texas businesses and locals.",
};

export default function AboutPage() {
  return (
    <div className={styles.pageShell}>
      <Navbar activeHref="/about" />

      <main className={styles.page}>
        <section className={styles.hero} aria-labelledby="about-title">
          <div className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>TX Localist // About</p>
              <h1 id="about-title" className={styles.title}>
                Built for people who still care about place.
              </h1>
              <span className={styles.heroFlourish} aria-hidden="true">
                <span>★</span>
              </span>
              <p className={styles.lede}>
                TX Localist is a Texas-first directory designed to help people discover real local
                businesses without the clutter, ad noise, and algorithm games that bury good spots.
              </p>
            </div>

            <div className={styles.heroMedia} aria-hidden="true">
              <Image
                src="/cowboy.webp"
                alt="A cowboy's boots walking beside a horse across the Texas countryside"
                fill
                priority
                sizes="(max-width: 760px) calc(100vw - 40px), 520px"
                className={styles.heroImage}
              />
              <Image
                src={aboutBadgeImage}
                alt=""
                width={168}
                height={168}
                className={styles.heroSeal}
              />
            </div>
          </div>
        </section>

        <div className={styles.sectionRule} aria-hidden="true">
          <span>★</span>
        </div>

        <section className={styles.originSection} aria-labelledby="why-title">
          <div className={styles.originInner}>
            <div className={styles.originLabel}>
              <span className={`material-icons ${styles.originIcon}`} aria-hidden="true">
                star
              </span>
              <span>Why we made it</span>
            </div>

            <div className={styles.originCopy}>
              <h2 id="why-title">Why we made it</h2>
              <p>
                Too many directories feel packed with spam, stale information, and paid placements
                that drown out the places people actually want to support. We wanted something
                simpler: fast search, local context, and listings that feel human.
              </p>
              <p>
                TX Localist focuses on discovery for Texans first. That means easier browsing by
                city, cleaner business pages, and tools that help owners show what makes their space
                worth visiting.
              </p>
            </div>
          </div>
        </section>

        <div className={styles.sectionRule} aria-hidden="true">
          <span>★</span>
        </div>

        <section className={styles.pricingSection} aria-labelledby="about-pricing-title">
          <div className={styles.pricingHeader}>
            <p>Simple, honest pricing</p>
            <h2 id="about-pricing-title">Keep it Real. Keep it Local. Keep it Texas.</h2>
          </div>
          <PricingCards about />
        </section>

        <section className={styles.nextSection} aria-labelledby="next-title">
          <div className={styles.nextCopy}>
            <h2 id="next-title">What’s Next?</h2>
            <ol>
              <li>Create your business profile.</li>
              <li>Submit it for approval.</li>
              <li>Check your approval status in your dashboard. If your listing needs changes, <Link href="/contact">contact TX Localist</Link> for details.</li>
              <li>Once approved, add events to the community calendar and special offers to your business profile.</li>
            </ol>
          </div>
        </section>
      </main>

      <Footer compact />
    </div>
  );
}
