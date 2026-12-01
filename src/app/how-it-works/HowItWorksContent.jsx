import Image from "next/image";
import Link from "next/link";

import heroImage from "@/app/assets/hero-how-it-works.webp";
import gasStationImage from "@/app/assets/how-it-works (3).webp";
import longhornImage from "@/app/assets/Longhorn-white.webp";
import keepLocalImage from "@/app/assets/Keep-local.webp";

import styles from "./how-it-works.module.css";

const LOCAL_STEPS = [
  {
    icon: "search",
    title: "Search",
    copy: "Enter a business name, service, or category. Choose a location to narrow your results.",
  },
  {
    icon: "storefront",
    title: "Explore",
    copy: "Browse available business profiles and review their services, location, and contact information.",
  },
  {
    icon: "bookmark_border",
    title: "Create a USER login, or not.",
    copy: "Either way, it’s free! If you create a login, you can save a favorite business and show them some Texas Love, or save an upcoming event for easy access.",
  },
];

const OWNER_STEPS = [
  { title: "Then, Create Your Business Account", copy: "Register for a Texas Localist business account." },
  { title: "Build Your Listing", copy: "Add your business name, category, service area, description, and contact details." },
  { title: "Submit for Review", copy: "Our team reviews submissions according to our listing guidelines before publication." },
  { title: "Keep Your Information Updated", copy: "" },
  { title: "Add your events to the Happenings calendar", copy: "" },
];

function LocalSteps() {
  return (
    <ol className={styles.localSteps}>
      {LOCAL_STEPS.map((step, index) => (
        <li key={step.copy} className={styles.localStep}>
          <span className={styles.stepNumber} aria-hidden="true">
            {index + 1}
          </span>
          <span className={`material-icons ${styles.localIcon}`} aria-hidden="true">
            {step.icon}
          </span>
          <div className={styles.localStepCopy}><h3>{step.title}</h3><p>{step.copy}</p></div>
        </li>
      ))}
    </ol>
  );
}

function OwnerSteps() {
  return (
    <ol className={styles.ownerSteps}>
      {OWNER_STEPS.map((step, index) => (
        <li key={step.title} className={styles.ownerStep}>
          <span className={styles.ownerNumber} aria-hidden="true">
            {String(index + 1).padStart(2, "0")}.
          </span>
          <p><strong>{step.title}</strong>{step.copy && <><br />{step.copy}</>}</p>
        </li>
      ))}
    </ol>
  );
}

export default function HowItWorksContent() {
  return (
    <main className={styles.page}>
      <div className={styles.pageInner}>
        <section className={styles.hero} aria-labelledby="how-it-works-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              <span className={`material-icons ${styles.eyebrowStar}`} aria-hidden="true">
                star
              </span>
              TX Localist // How It Works
              <span className={`material-icons ${styles.eyebrowStar}`} aria-hidden="true">
                star
              </span>
            </p>

            <h1 id="how-it-works-title" className={styles.title}>
              <span>Search local.</span>
              <span>Save the good stuff.</span>
              <span>Show up when</span>
              <span>it matters.</span>
            </h1>

            <span className={styles.brushRule} aria-hidden="true" />

            <p className={styles.lede}>
              TX Localist is built for two groups at once: locals trying to find great Texas
              businesses, and owners who want a cleaner, more useful way to be discovered.
            </p>
          </div>

          <div className={styles.heroMedia}>
            <Image
              src={heroImage}
              alt="A vintage postcard collage of downtown Gruene, Texas"
              priority
              sizes="(max-width: 767px) calc(100vw - 40px), (max-width: 1100px) 52vw, 650px"
              className={styles.heroImage}
            />
          </div>
        </section>

        <section
          className={styles.localsSection}
          aria-labelledby="locals-title"
        >
          <div className={styles.localsHeading}>
            <span className={`material-icons ${styles.headingStar}`} aria-hidden="true">
              star
            </span>
            <h2 id="locals-title">Locals Looking?</h2>
            <span className={styles.smallBrushRule} aria-hidden="true" />
          </div>
          <LocalSteps />
        </section>

        <section className={styles.ownersSection} aria-labelledby="owners-title">
          <div className={styles.ownerTitlePanel}>
            <h2 id="owners-title">For business owners</h2>
            <Image
              src={longhornImage}
              alt=""
              aria-hidden="true"
              className={styles.ownerLonghorn}
            />
          </div>

          <div className={styles.ownerProcess}>
            <p className={styles.ownerIntro}>You must create a USER login first.</p>
            <OwnerSteps />
          </div>

          <div className={styles.ownerMedia}>
            <Image
              src={gasStationImage}
              alt="A vintage Lone Star gas pump beside a Welcome to Texas mural"
              fill
              sizes="(max-width: 767px) calc(100vw - 40px), (max-width: 1100px) 46vw, 520px"
              className={styles.ownerImage}
            />
          </div>
        </section>

        <section className={styles.ctaSection} aria-labelledby="cta-title">
          <div className={styles.ctaMark} aria-hidden="true">
            <Image src={keepLocalImage} alt="" className={styles.ctaMarkImage} />
          </div>

          <div className={styles.ctaCopy}>
            <h2 id="cta-title">Start exploring Texas businesses</h2>
            <p>
              Browse the directory, filter by what you need, and save places you want to come
              back to later.
            </p>
          </div>

          <Link href="/results" className={styles.ctaButton}>
            <span>Explore Listings</span>
            <span className={`material-icons ${styles.buttonIcon}`} aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </section>
      </div>
    </main>
  );
}
