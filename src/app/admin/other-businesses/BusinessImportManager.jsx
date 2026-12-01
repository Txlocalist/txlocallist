"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FaArrowRight, FaCheck, FaFileArrowUp } from "react-icons/fa6";
import styles from "./other-businesses.module.css";

const API = "/api/admin/other-businesses";
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
const numbers = new Intl.NumberFormat("en-US");
const batchDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "America/Chicago" });

function contactsUrl(batchId) {
  return "/admin/contacts?batchId=" + encodeURIComponent(batchId);
}

export default function BusinessImportManager({ initialState, taxonomy }) {
  const router = useRouter();
  const input = useRef(null);
  const heading = useRef(null);
  const busy = useRef(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [lastBatch, setLastBatch] = useState(null);
  const [complete, setComplete] = useState(false);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  const batches = initialState.batches ?? [];
  const recentBatches = lastBatch && !batches.some((batch) => batch.id === lastBatch.id)
    ? [lastBatch, ...batches]
    : batches;

  useEffect(() => {
    if (preview || complete) heading.current?.focus();
  }, [preview, complete]);

  function chooseFile(files) {
    if (busy.current || !files?.length) return;
    const next = files[0];
    let problem = "";
    if (files.length !== 1) problem = "Choose one spreadsheet per batch.";
    else if (!/\.(csv|xlsx)$/i.test(next.name)) problem = "Choose a CSV or Excel (.xlsx) spreadsheet.";
    else if (!next.size) problem = "The file is empty. Choose a spreadsheet with business rows.";
    else if (next.size > MAX_UPLOAD_BYTES) problem = "Choose a spreadsheet that is 3 MiB or smaller.";
    setError(problem);
    setFile(problem ? null : next);
    setPreview(null);
    setComplete(false);
  }

  async function upload(publish) {
    if (!file || busy.current || (publish && !preview?.canPublish)) return;
    busy.current = true;
    setPending(publish ? "import" : "review");
    setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      if (publish) {
        for (const key of ["fileHash", "revision", "taxonomyDigest"]) form.set(key, String(preview[key]));
      }
      const response = await fetch(API + (publish ? "/publish" : "/preview"), {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(65000),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.error || "The request could not be completed.");

      if (publish) {
        const { batchId, batches: importedBatches } = payload.data;
        setLastBatch(importedBatches.find((batch) => batch.id === batchId) ?? {
          id: batchId, fileName: file.name, createdAt: new Date().toISOString(), summary: preview.summary,
        });
        setComplete(true);
        setPreview(null);
        setFile(null);
        router.refresh();
      } else {
        setPreview(payload.data);
      }
    } catch (failure) {
      setPreview(null);
      setError(publish
        ? failure.message + " Check Recent batches and review the file again before importing."
        : failure.message);
      if (publish) router.refresh();
    } finally {
      busy.current = false;
      setPending("");
    }
  }

  return (
    <div className={styles.manager}>
      <header className={styles.header}>
        <div>
          <h1>Import Businesses</h1>
          <p>Upload a scraper file to create private listing links for outreach.</p>
        </div>
        <Link href="/admin/contacts" className={styles.button}>Manage Contacts <FaArrowRight aria-hidden="true" /></Link>
      </header>

      <section className={styles.workflow} aria-labelledby="import-stage" aria-busy={Boolean(pending)}>
        <input
          ref={input}
          hidden
          type="file"
          aria-label="CSV or Excel file"
          accept=".csv,.xlsx"
          disabled={Boolean(pending)}
          onChange={(event) => {
            chooseFile(event.target.files);
            event.target.value = "";
          }}
        />

        {complete ? (
          <div className={styles.finale}>
            <span className={styles.successIcon}><FaCheck aria-hidden="true" /></span>
            <div>
              <h2 id="import-stage" ref={heading} tabIndex={-1}>Batch imported</h2>
              <p className={styles.fileName}>{lastBatch.fileName}</p>
              <p>Export your campaign CSV or Excel file from Manage Contacts. Your batch will already be selected in the filter.</p>
            </div>
            <div className={styles.actions}>
              <Link className={`${styles.button} ${styles.primary}`} href={contactsUrl(lastBatch.id)}>Open batch in Manage Contacts <FaArrowRight aria-hidden="true" /></Link>
              <button type="button" className={styles.button} onClick={() => input.current.click()}>Import another file</button>
            </div>
          </div>
        ) : preview ? (
          <>
            <div className={styles.stageHeader}>
              <div>
                <h2 id="import-stage" ref={heading} tabIndex={-1}>Review batch</h2>
                <p className={styles.fileName}>{file.name}</p>
              </div>
              <button type="button" className={styles.button} disabled={Boolean(pending)} onClick={() => input.current.click()}>Change file</button>
            </div>
            <BatchReview preview={preview} />
            <div className={styles.workflowActions}>
              <button type="button" className={`${styles.button} ${styles.primary}`} disabled={!preview.canPublish || Boolean(pending)} onClick={() => upload(true)}>
                {pending === "import" ? "Importing…" : "Import batch"}
              </button>
              {preview.canPublish && <p>Existing contacts keep their private links and visit history.</p>}
            </div>
          </>
        ) : (
          <>
            <div>
              <h2 id="import-stage">Upload scraper file</h2>
              <p>Include a business name and an existing Texas city. Add an email for campaign exports and a street address when available.</p>
            </div>
            <div
              className={styles.dropzone}
              data-dragging={dragging && !pending}
              onDragOver={(event) => {
                event.preventDefault();
                if (!busy.current && event.dataTransfer.types.includes("Files")) setDragging(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                chooseFile(event.dataTransfer.files);
              }}
            >
              <span className={styles.fileIcon}><FaFileArrowUp aria-hidden="true" /></span>
              <div className={styles.fileInfo}>
                <strong className={styles.fileName}>{file?.name ?? "Drop your spreadsheet here"}</strong>
                <span>CSV or Excel (.xlsx) · Up to 10,000 rows and 3 MiB</span>
              </div>
              <button type="button" className={styles.button} disabled={Boolean(pending)} onClick={() => input.current.click()}>
                {file ? "Change file" : "Choose file"}
              </button>
            </div>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.workflowActions}>
              <button type="button" className={`${styles.button} ${styles.primary}`} disabled={!file || Boolean(pending)} onClick={() => upload(false)}>
                {pending === "review" ? "Checking file…" : "Review file"}
              </button>
            </div>
          </>
        )}
      </section>

      <details className={styles.help}>
        <summary>File format &amp; templates</summary>
        <div className={styles.helpContent}>
          <p>Use one business location and one email per row. Repeat the business on a new row for each additional contact.</p>
          <p>Your scraper columns can include <strong>Businesses, Cities, Email, Phones, Websites, and Address.</strong> Excel files use a worksheet named <strong>Businesses</strong>.</p>
          <p>Use Address, Street Address, or Full Address for the location shown on the preview. To fill an existing preview, keep its original source URL or add the address to a Manage Contacts export and reimport it with its Landing Page URL.</p>
          <div className={styles.actions}>
            <a className={styles.button} href={API + "/template?format=csv"}>CSV template</a>
            <a className={styles.button} href={API + "/template?format=xlsx"}>Excel template</a>
          </div>
          <details className={styles.taxonomy}>
            <summary>Available cities and optional categories</summary>
            <div className={styles.taxonomyColumns}>
              <div><h3>Texas cities</h3><Link href="/admin/cities">Manage cities</Link><ul>{taxonomy.cities.map((city) => <li key={city.id}>{city.name}</li>)}</ul></div>
              <div><h3>Business categories</h3><Link href="/admin/categories/business">Manage categories</Link><ul>{taxonomy.categories.map((category) => <li key={category.id}>{category.name}</li>)}</ul></div>
            </div>
          </details>
        </div>
      </details>

      <section className={styles.history} aria-labelledby="recent-batches">
        <h2 id="recent-batches">Recent batches</h2>
        {recentBatches.length ? (
          <ul className={styles.batchList}>{recentBatches.map((batch) => (
            <li key={batch.id}>
              <Link className={styles.batchLink} href={contactsUrl(batch.id)}>
                <span>
                  <strong className={styles.fileName}>{batch.fileName}</strong>
                  <small><time dateTime={batch.createdAt}>{batchDate.format(new Date(batch.createdAt))}</time> · {numbers.format(batch.summary?.rows ?? 0)} rows</small>
                </span>
                <span className={styles.batchAction}>View contacts <FaArrowRight aria-hidden="true" /></span>
              </Link>
            </li>
          ))}</ul>
        ) : <p>Imported files will appear here.</p>}
      </section>
    </div>
  );
}

function BatchReview({ preview }) {
  const summary = preview.summary;
  return (
    <>
      {preview.canPublish ? (
        <>
          <p className={styles.reviewTotal}>{numbers.format(summary.rows)} rows · {numbers.format(summary.total)} businesses</p>
          <dl className={styles.counts}>
            {[
              ["New businesses", summary.added],
              ["Updated businesses", summary.changed],
              ["New contacts", summary.contactsAdded],
              ["Existing contacts", summary.contactsExisting],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{numbers.format(value)}</dd></div>)}
          </dl>
          {summary.missingAddress > 0 && <p>{numbers.format(summary.missingAddress)} {summary.missingAddress === 1 ? "business has" : "businesses have"} only a city for the preview location.</p>}
        </>
      ) : (
        <div className={styles.issuePanel} role="alert">
          {preview.issueCount ? (
            <>
              <h3>Fix {numbers.format(preview.issueCount)} {preview.issueCount === 1 ? "issue" : "issues"} before importing</h3>
              <p>Correct your spreadsheet, then choose the updated file.</p>
              <ul>{preview.issues.map((issue, index) => (
                <li key={index}><strong>Row {issue.row}, {issue.field}:</strong> {issue.message}</li>
              ))}</ul>
              {preview.issueCount > preview.issues.length && <p>Showing the first {preview.issues.length} issues.</p>}
            </>
          ) : <p>No business rows to import. Choose a file with at least one business.</p>}
        </div>
      )}
      {preview.rows.length > 0 && (
        <details className={styles.previewRows}>
          <summary>Preview rows ({preview.rows.length}{preview.rows.length < summary.rows ? " shown" : ""})</summary>
          <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Import preview">
            <table className={styles.table}>
              <thead><tr>{["Row", "Business", "City", "Email", "Address"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{preview.rows.map((row) => (
                <tr key={row.row}><td>{row.row}</td><td>{row.name}</td><td>{row.city}</td><td>{row.email || "—"}</td><td>{row.address || "—"}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}
