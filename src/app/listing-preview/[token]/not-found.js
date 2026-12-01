import Link from "next/link";
export default function PreviewUnavailable() {
  return <main style={{ maxWidth: 700, margin: "60px auto", padding: 24 }}><h1>This preview is unavailable</h1><p>This link may have been removed. Contact TX Localist if you need help.</p><Link href="/">Visit TX Localist</Link></main>;
}
