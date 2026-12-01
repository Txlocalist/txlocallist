import {
  FaArrowRight,
  FaFacebookF,
  FaInstagram,
  FaLinkedinIn,
  FaLocationDot,
  FaTiktok,
  FaXTwitter,
  FaYoutube,
} from "react-icons/fa6";
import { FaLink } from "react-icons/fa";
import Link from "next/link";
import { getBusinessHappeningsHref } from "@/lib/business-happenings";
import { UNLISTED_HOURS_LABEL } from "@/lib/business-hours";
import styles from "./page.module.css";
import { getBusinessOperationTypes, hasPhysicalBusinessLocation } from "@/lib/business-operations";

const SOCIAL_ICONS = {
  instagram: FaInstagram,
  facebook: FaFacebookF,
  twitter: FaXTwitter,
  x: FaXTwitter,
  tiktok: FaTiktok,
  youtube: FaYoutube,
  linkedin: FaLinkedinIn,
};

const LISTING_OPERATION_LABELS = {
  PHYSICAL: "Storefront",
  ONLINE: "Online shop",
  MARKETS: "Markets & festivals",
  APPOINTMENT: "By appointment",
};
const communityList = new Intl.ListFormat("en-US");

function getSocialLabel(platform) {
  if (platform?.toLowerCase() === "x") return "X (formerly Twitter)";
  const value = platform?.trim() || "social profile";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default function BusinessDetails({
  business,
  showContact,
  showSocials,
  hoursRows,
  hiringRoles,
  hiringApplyHref,
  mapsUrl,
  preview = false,
}) {
  const happeningsHref = getBusinessHappeningsHref(business.id);
  return (
    <section className={styles.bentoSection} aria-label="Business details">
      <div className={styles.bentoGrid}>
        {/* About card */}
        <div className={styles.aboutCard}>
          <h2 className={styles.aboutTitle}>About {business.name}</h2>
          {(business.description || preview) && <p className={styles.aboutDesc}>{business.description || "Tell locals what you make or do, who you serve and what makes your business worth a visit."}</p>}
          {happeningsHref && <DetailLink preview={preview} href={happeningsHref} className={styles.happeningsButton}>NOW Happening <FaArrowRight aria-hidden="true" /></DetailLink>}

          {(business.categories.length > 0 || business.tags.length > 0) && (
            <div className={styles.chipRow}>
              {business.categories.map((bc) => (
                <DetailLink preview={preview}
                  key={bc.category.id}
                  href={`/categories/${bc.category.slug}`}
                  className={styles.chip}
                >
                  {bc.category.name}
                </DetailLink>
              ))}
              {business.tags.map((bt) => (
                <DetailLink preview={preview}
                  key={bt.tag.id}
                  href={`/results?q=${encodeURIComponent(bt.tag.name)}`}
                  className={styles.chipTag}
                >
                  #{bt.tag.name}
                </DetailLink>
              ))}
            </div>
          )}

          {!showContact && (
            <div className={styles.upgradeNudge}>
              <span
                className="material-icons"
                style={{
                  fontSize: "1.5rem",
                  color: "var(--retro-yellow)",
                  flexShrink: 0,
                }}
              >
                lock
              </span>
              <div>
                <p className={styles.upgradeNudgeTitle}>
                  Contact info hidden
                </p>
                <p className={styles.upgradeNudgeDesc}>
                  This business hasn&apos;t upgraded yet. Know the owner?
                </p>
              </div>
              <DetailLink preview={preview} href="/about#pricing" className={styles.upgradeNudgeBtn}>
                View Plans →
              </DetailLink>
            </div>
          )}
        </div>

        <LocationHours business={business} showContact={showContact} showSocials={showSocials} hoursRows={hoursRows} mapsUrl={mapsUrl} preview={preview} />

        {preview && !business.isHiring && <section className={`${styles.hiringSectionAnchor} ${styles.hiringCard}`}>
          <div><p className={styles.eyebrow}>Hiring on your profile</p>
            <h2 className={styles.hiringTitle}>Build your local crew</h2>
            <p className={styles.hiringDescription}>When you have an opening, list the role here so neighbors can apply from your profile.</p>
          </div>
        </section>}
        {business.isHiring && (
          <section
            id="join-the-crew"
            className={styles.hiringSectionAnchor}
            aria-labelledby="hiring-title"
          >
            <div className={styles.hiringCard}>
              <div>
                <p className={styles.eyebrow}>Now Hiring</p>
                <h2 id="hiring-title" className={styles.hiringTitle}>
                  Your next job, right here.
                </h2>
                <p className={styles.hiringDescription}>
                  {business.name} is looking for local talent. Introduce
                  yourself and take the next step.
                </p>
                {hiringRoles.length > 0 && (
                  <div className={styles.hiringRolesRow}>
                    {hiringRoles.map((role) => (
                      <span key={role} className={styles.hiringRoleChip}>
                        {role}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <DetailLink preview={preview} href={hiringApplyHref} className={styles.hiringApplyBtn}>
                Join the crew <FaArrowRight aria-hidden="true" />
              </DetailLink>
            </div>
          </section>
        )}
      </div>
    </section>
  );
}

function LocationHours({ business, showContact, showSocials, hoursRows, mapsUrl, preview }) {
  const types = getBusinessOperationTypes(business);
  const address = showContact && hasPhysicalBusinessLocation(business) ? business.address?.trim() : "";
  const city = `${business.city.name}, TX`;
  const waysToVisit = types
    .filter((type) => !address || type !== "PHYSICAL")
    .map((type) => LISTING_OPERATION_LABELS[type])
    .filter(Boolean);
  const communities = business.additionalCommunities ?? [];
  const hasSchedule = hoursRows.some((day) => day.value !== UNLISTED_HOURS_LABEL);
  const socialLinks = business.socialLinks ?? [];
  const directionsUrl = address && mapsUrl;
  const calendarUrl = showContact && types.includes("MARKETS") && business.calendarUrl;

  return (
    <section className={styles.locationCard} aria-labelledby="listing-location-title">
      <div className={styles.locationInfo}>
        <h2 id="listing-location-title" className={styles.locationTitle}>Location &amp; hours</h2>
        <div className={styles.addressBlock}>
          <FaLocationDot aria-hidden="true" />
          <p className={styles.addressText}>
            {address ? <><strong>{address}</strong><br />{city}</> : <strong>Based in {city}</strong>}
          </p>
        </div>
        {waysToVisit.length > 0 && <p className={styles.operationTypes}>{waysToVisit.join(" · ")}</p>}
        {preview && !types.length && (
          <p className={styles.locationNote}>Tell customers how to find you, book with you or shop online.</p>
        )}
        {showContact && types.includes("APPOINTMENT") && business.appointmentContact && (
          <p className={styles.locationNote}>{business.appointmentContact}</p>
        )}
        {communities.length > 0 && <p className={styles.locationNote}>Also serves {communityList.format(communities)}</p>}
        {(directionsUrl || calendarUrl) && <div className={styles.locationActions}>
          {directionsUrl && (
            <DetailAnchor preview={preview} href={directionsUrl} target="_blank" rel="noopener noreferrer" className={styles.locationLink}>
              Get directions <FaArrowRight aria-hidden="true" />
            </DetailAnchor>
          )}
          {calendarUrl && (
            <DetailAnchor preview={preview} href={calendarUrl} target="_blank" rel="noopener noreferrer" className={styles.locationLink}>
              View market calendar <FaArrowRight aria-hidden="true" />
            </DetailAnchor>
          )}
        </div>}
      </div>
      <div className={styles.hoursPanel}>
        <h3 className={styles.hoursTitle}>Service hours</h3>
        {hasSchedule ? (
          <dl className={styles.hoursList}>
            {hoursRows.map((day) => (
              <div key={day.dayOfWeek} className={styles.hoursRow}>
                <dt className={styles.hoursDay}>{day.label}</dt>
                <dd className={styles.hoursVal}>{day.value}</dd>
              </div>
            ))}
          </dl>
        ) : <p>{preview ? "Add your weekly hours so customers know when to reach you." : "Hours not listed"}</p>}
        {preview && !socialLinks.length && (
          <div className={styles.socialRow}>
            <span className={styles.socialIcon} aria-hidden="true"><FaInstagram /></span>
            <p className={styles.socialPrompt}>Connect your social profiles so locals can follow along.</p>
          </div>
        )}
        {showSocials && socialLinks.length > 0 && (
          <div className={styles.socialRow}>
            {socialLinks.map((link) => {
              const Icon = SOCIAL_ICONS[link.platform?.toLowerCase()] ?? FaLink;
              const label = getSocialLabel(link.platform);
              return (
                <DetailAnchor preview={preview}
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.socialIcon}
                  aria-label={`Visit ${business.name} on ${label}`}
                  title={label}
                >
                  <Icon aria-hidden="true" focusable="false" />
                </DetailAnchor>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function DetailLink({ preview, children, className, ...props }) {
  return preview ? <span className={className} aria-disabled="true">{children}</span> : <Link className={className} {...props}>{children}</Link>;
}
function DetailAnchor({ preview, children, className, ...props }) {
  return preview ? <span className={className} aria-disabled="true">{children}</span> : <a className={className} {...props}>{children}</a>;
}
