import { getBlobImageUrl } from "@/lib/blob";
import { LikeCount } from "@/components/LikeCount";
import { SaveButton } from "@/components/SaveButton";
import ListingReturnButton from "@/components/ListingReturn/ListingReturnButton";
import ShareButton from "@/app/business/[slug]/ShareButton";
import PhotoGallery from "@/app/business/[slug]/PhotoGallery";
import BusinessDetails from "@/app/business/[slug]/BusinessDetails";
import BusinessContactActions from "@/app/business/[slug]/BusinessContactActions";
import HiringBadge from "@/app/business/[slug]/HiringBadge";
import BusinessOffers from "@/components/BusinessOffers/BusinessOffers";
import OfferBadge from "@/components/BusinessOffers/OfferBadge";
import { FaBookmark, FaHeart, FaLock, FaShareNodes } from "react-icons/fa6";
import styles from "@/app/business/[slug]/page.module.css";

export default function BusinessListing({ business, features, hoursRows = [], hiringRoles = [], offerToday, user = null, favoritesCount = 0, isSaved = false, likesCount = 0, isLiked = false, preview = false, previewCover = null, children }) {
  const slug = business.slug || "";
  const showContact = preview || features.SHOW_CONTACT;
  const showWebsite = preview || features.SHOW_WEBSITE;
  const showSocials = preview || features.SHOW_SOCIALS;
  const isPaid = !preview && !!(business.plan?.slug && business.plan.slug !== "free");
  const [heroPhoto] = business.photos;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${business.address}, ${business.city.name}, TX`)}`;
  const pageUrl = `https://txlocalist.com/business/${slug}`;
  const hiringApplyHref = `/business/${slug}/apply`;
  return (
      <main className={styles.pageWrapper}>
        {children}
        <div className={preview ? styles.previewContent : undefined}>

        {!preview && <div className={styles.returnRow}>
          <ListingReturnButton fallbackHref="/results" fallbackLabel="Back to Businesses" />
        </div>}

        {/* ── HERO ── */}
        <section className={styles.heroSection}>

          <div className={styles.heroImageWrap}>
            {heroPhoto ? (
              <img
                src={getBlobImageUrl(heroPhoto.url)}
                alt={heroPhoto.alt || business.name}
                className={styles.heroImg}
              />
            ) : preview ? (
              <picture className={styles.previewCover}>
                {previewCover && <source media="(max-width: 767px)" srcSet={`/preview-covers/${previewCover}-mobile.webp`} />}
                <img src={previewCover ? `/preview-covers/${previewCover}-desktop.webp` : "/preview-covers/tx-localist.webp"}
                  alt="" fetchPriority="high" />
              </picture>
            ) : (
              <div className={styles.heroPlaceholderBg} />
            )}

            <div className={styles.heroOverlay}>
              <div className={styles.heroTop}>
                <div className={styles.heroBadges}>
                  <span className={styles.badgeCity}>{business.city.name}, Texas</span>
                  {isPaid && (
                    <span className={styles.badgeTier}>{business.plan.slug.toUpperCase()}</span>
                  )}
                </div>
                <div className={styles.heroOfferBadges}>
                  {business.isHiring ? <HiringBadge /> : null}
                  <OfferBadge slug={slug} offers={business.offers} today={offerToday} />
                </div>
              </div>

              {/* Bottom row: title + actions */}
              <div className={styles.heroBottom}>
                <h1 className={styles.heroTitle}>{business.name}</h1>
                <div className={preview ? styles.previewActionsWrap : styles.liveActionsWrap}>
                <div className={styles.heroActions}>
                  {preview ? <>{[["Share", FaShareNodes], ["Like", FaHeart], ["Save", FaBookmark]].map(([label, Icon]) => <button key={label} type="button" disabled aria-label={label} title={`${label} is available when this listing is live`} className={styles.heroShareBtn}><Icon aria-hidden="true" /></button>)}</> : <><ShareButton
                    title={business.name}
                    url={pageUrl}
                    iconOnly
                    className={styles.heroShareBtn}
                  />
                  <LikeCount
                    count={likesCount}
                    size="hero"
                    targetType="business"
                    targetId={business.id}
                    targetName={business.name}
                    initialLiked={isLiked}
                    isLoggedIn={Boolean(user)}
                  />
                  <SaveButton
                    businessId={business.id}
                    businessName={business.name}
                    initialSaved={isSaved}
                    initialCount={favoritesCount}
                    isLoggedIn={!!user}
                    size="hero"
                  /></>}
                </div>
                {preview ? <p className={styles.previewActionsNote}><FaLock aria-hidden="true" /> Available when live</p> : null}
                </div>
              </div>
            </div>
          </div>

          {showContact ? (
            <BusinessContactActions
              preview={preview}
              phone={business.phone}
              website={showWebsite ? business.website : null}
              businessName={business.name}
            />
          ) : null}
        </section>

        <BusinessDetails
          preview={preview}
          business={business}
          showContact={showContact}
          showSocials={showSocials}
          hoursRows={hoursRows}
          hiringRoles={hiringRoles}
          hiringApplyHref={hiringApplyHref}
          mapsUrl={mapsUrl}
        />

        {/* ── JOBS ── */}
        {features.JOB_POSTINGS > 0 && business.jobs.length > 0 && (
          <section id="open-positions" className={styles.jobsSection}>
            <p className={styles.eyebrow}>Now Hiring</p>
            <h2 className={styles.jobsSectionTitle}>
              Open Positions ({business.jobs.length})
            </h2>
            <div className={styles.jobGrid}>
              {business.jobs.map((job) => (
                <div key={job.id} className={styles.jobCard}>
                  <div className={styles.jobCardTop}>
                    <h3 className={styles.jobTitle}>{job.title}</h3>
                    {job.salaryMin && job.salaryMax && (
                      <span className={styles.jobSalary}>
                        ${(job.salaryMin / 100).toLocaleString()} – ${(job.salaryMax / 100).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <span className={styles.jobType}>
                    {job.employmentType.replace("_", " ")}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* PHOTO GALLERY */}
        <BusinessOffers offers={business.offers} today={offerToday} listingPreview={preview} />

        {(business.photos.length > 0 || preview) && (
          <section className={styles.gallerySection} aria-label="Business photos">
            <PhotoGallery photos={business.photos} businessName={business.name} listingPreview={preview} />
          </section>
        )}

      </div>
      </main>

  );
}
