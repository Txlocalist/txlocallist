import Link from "next/link";
import { FaArrowRight, FaLock } from "react-icons/fa6";
import styles from "./preview.module.css";

export default function PreviewNotice({ href, mine = false, claimed = false }) {
  return <div className={styles.noticeWrap}>
    <section className={styles.banner} aria-labelledby="preview-welcome">
      <div className={styles.noticeCopy}>
        <p className={styles.previewStatus}><FaLock aria-hidden="true" /> Private listing preview <span>Not live</span></p>
        <h2 id="preview-welcome">Welcome to TX Localist!</h2>
        <p className={styles.noticeDescription}>This is your business listing preview. Previews are not visible to public site users. Claim your localist listing and go live today.</p>
      </div>
      <div className={styles.noticeAction}>
        {claimed ? <p className={styles.claimedMessage}>This business has already been claimed. <Link href={href}>Sign in to manage your claim</Link></p> : <Link href={href} className={styles.cta}>{mine ? "Resume activation" : "Claim Business Profile"}<FaArrowRight aria-hidden="true" /></Link>}
      </div>
    </section>
  </div>;
}
