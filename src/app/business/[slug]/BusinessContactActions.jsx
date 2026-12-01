import {
  FaArrowRight,
  FaArrowUpRightFromSquare,
  FaGlobe,
  FaPhone,
} from "react-icons/fa6";
import styles from "./page.module.css";

function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default function BusinessContactActions({
  phone,
  website,
  businessName,
  preview = false,
}) {
  if (!preview && !phone && !website) return null;
  return (
    <nav
      className={styles.contactActions}
      aria-label={`Contact ${businessName}`}
    >
      {phone || preview ? (
        <ContactLink preview={preview}
          href={phone ? `tel:${phone.replace(/[^+\d,;*#]/g, "")}` : undefined}
          className={styles.contactAction}
        >
          <span className={styles.contactIcon}>
            <FaPhone aria-hidden="true" />
          </span>
          <span className={styles.contactCopy}>
            <strong>Give us a call</strong>
            <span>{phone || "Add your business phone"}</span>
          </span>
          <FaArrowRight className={styles.contactArrow} aria-hidden="true" />
        </ContactLink>
      ) : null}
      {website || preview ? (
        <ContactLink preview={preview}
          href={website}
          className={styles.contactAction}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className={styles.contactIcon}>
            <FaGlobe aria-hidden="true" />
          </span>
          <span className={styles.contactCopy}>
            <strong>Visit website</strong>
            <span>{website ? getDomain(website) : "Link your website or online shop"}</span>
          </span>
          <FaArrowUpRightFromSquare
            className={styles.contactArrow}
            aria-hidden="true"
          />
          <span className={styles.srOnly}> (opens in a new tab)</span>
        </ContactLink>
      ) : null}
    </nav>
  );
}

function ContactLink({ preview, children, className, ...props }) {
  return preview ? <div className={className} aria-disabled="true">{children}</div> : <a className={className} {...props}>{children}</a>;
}
