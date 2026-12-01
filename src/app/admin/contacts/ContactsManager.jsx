"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FaArrowUpRightFromSquare, FaCopy } from "react-icons/fa6";
import styles from "./contacts.module.css";
const API = "/api/admin/contacts";
const EMPTY = { q: "", cityId: "", batchId: "", opened: "", status: "", sort: "newest" };
async function readJson(response) {
  const body = await response.json();
  if (!response.ok || !body.success) throw new Error(body.error || "Request failed.");
  return body.data;
}
const timestamp = (value) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" }).format(new Date(value)) : "Not opened";
const compactTimestamp = (value) => new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
export default function ContactsManager({ batches = [], cities = [], initialBatch = "" }) {
  const [filters, setFilters] = useState({ ...EMPTY, batchId: initialBatch }), [page, setPage] = useState(1), [refresh, setRefresh] = useState(0);
  const [data, setData] = useState({ rows: [], total: 0, page: 1, pageSize: 50 }), [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState([]), [allMatching, setAllMatching] = useState(false);
  const [error, setError] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState(null), [deletion, setDeletion] = useState(null), [acknowledged, setAcknowledged] = useState(false), [includeActivated, setIncludeActivated] = useState(false);
  const detailDialog = useRef(null), deleteDialog = useRef(null), actionBusy = useRef(false);
  const [timezone, setTimezone] = useState("your local time");
  useEffect(() => { setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone); }, []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const query = new URLSearchParams({ ...filters, page: String(page) });
      fetch(`${API}?${query}`, { signal: controller.signal, cache: "no-store" }).then(readJson).then(setData).catch((failure) => { if (!controller.signal.aborted) setError(failure.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters, page, refresh]);
  function changeFilter(key, value) {
    if (actionBusy.current) return;
    setFilters((current) => ({ ...current, [key]: value })); setPage(1); setSelected([]); setAllMatching(false); setError(""); setLoading(true);
  }
  const selection = allMatching ? { allMatching: true, filters } : { ids: selected };
  const selectedCount = allMatching ? data.total : selected.length;
  const pageSelected = Boolean(data.rows.length) && (allMatching || data.rows.every((row) => selected.includes(row.id)));
  function togglePage() {
    setAllMatching(false);
    setSelected((current) => pageSelected ? current.filter((id) => !data.rows.some((row) => row.id === id)) : [...new Set([...current, ...data.rows.map((row) => row.id)])]);
  }
  function toggleContact(id) {
    if (allMatching) { setAllMatching(false); setSelected(data.rows.filter((row) => row.id !== id).map((row) => row.id)); }
    else setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }
  async function run(work) {
    if (actionBusy.current) return;
    actionBusy.current = true; setBusy(true); setError("");
    try { await work(); } catch (failure) { setError(failure.message); } finally { actionBusy.current = false; setBusy(false); }
  }
  async function inspect(id, nextPage = 1) {
    await run(async () => {
      const result = await readJson(await fetch(`${API}/${id}?page=${nextPage}`, { cache: "no-store" }));
      setDetail((current) => nextPage === 1 ? result : { ...result, visits: [...current.visits, ...result.visits] });
      detailDialog.current.showModal();
    });
  }
  async function reviewDeletion() {
    await run(async () => {
      const result = await readJson(await fetch(`${API}/deletion-preview`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ selection }) }));
      setDeletion(result); setAcknowledged(false); deleteDialog.current.showModal();
    });
  }
  async function confirmDeletion() {
    await run(async () => {
      try {
        const impact = await readJson(await fetch(`${API}/bulk-delete`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: deletion.ids, proof: deletion.proof, confirmed: acknowledged }) }));
        setMessage(`Deleted ${impact.contactsRemoved} contacts and disabled ${impact.linksRevoked} links. ${impact.previewsRemoved} private previews removed.`);
        setSelected([]); setAllMatching(false); setDetail(null);
      } finally {
        deleteDialog.current.close(); setDeletion(null); setRefresh((current) => current + 1);
      }
    });
  }
  async function exportContacts(format) {
    await run(async () => {
      const response = await fetch(`${API}/export`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filters, ...(selectedCount ? { selection } : {}), campaignOnly: !includeActivated, format }) });
      if (!response.ok) await readJson(response);
      const url = URL.createObjectURL(await response.blob()), link = document.createElement("a");
      link.href = url; link.download = `tx-localist-contacts.${format}`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
  return <div className={styles.manager}>
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    {message ? <p role="status" className={styles.success}>{message}</p> : null}
    <section className={styles.filters} aria-label="Contact filters">
      <label>Search<input disabled={busy} type="search" placeholder="Email, business, or city" value={filters.q} onChange={(e) => changeFilter("q", e.target.value)} /></label>
      <label>City<select disabled={busy} value={filters.cityId} onChange={(e) => changeFilter("cityId", e.target.value)}><option value="">All cities</option>{cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Import batch<select disabled={busy} value={filters.batchId} onChange={(e) => changeFilter("batchId", e.target.value)}><option value="">All batches</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.fileName}</option>)}</select></label>
      <label>Visits<select disabled={busy} value={filters.opened} onChange={(e) => changeFilter("opened", e.target.value)}><option value="">All contacts</option><option value="opened">Opened</option><option value="unopened">Unopened</option></select></label>
      <label>Listing status<select disabled={busy} value={filters.status} onChange={(e) => changeFilter("status", e.target.value)}><option value="">All statuses</option><option value="unclaimed">Unclaimed</option><option value="pending">Awaiting subscription</option><option value="activated">Activated</option></select></label>
      <label>Sort<select disabled={busy} value={filters.sort} onChange={(e) => changeFilter("sort", e.target.value)}>{[["newest", "Newest contacts"], ["oldest", "Oldest contacts"], ["email", "Email"], ["business", "Business"], ["last-opened", "Last opened"], ["most-visits", "Most visits"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    </section>
    <div className={styles.toolbar}>
      <div className={styles.selectionTools}>
      <p aria-live="polite">{loading ? "Loading contacts…" : `${data.total} contacts · ${selectedCount} selected`}</p>
      <div className={styles.actions}>
        <button className={styles.button} disabled={busy || loading || !data.total || data.total > 10000} onClick={() => { setAllMatching(true); setSelected([]); }}>Select all {data.total} matching contacts</button>
        {selectedCount > 0 ? <button className={styles.button} disabled={busy} onClick={() => { setSelected([]); setAllMatching(false); }}>Clear selection</button> : null}
        <button className={styles.danger} disabled={!selectedCount || busy || loading} onClick={reviewDeletion}>Delete selected</button>
      </div>
      </div>
      <div className={styles.actions}>{["csv", "xlsx"].map((format) => <button key={format} className={styles.button} disabled={busy || loading} onClick={() => exportContacts(format)}>Export {selectedCount ? "selected" : "filtered"} {format === "csv" ? "CSV" : "Excel"}</button>)}<Link className={styles.button} href="/admin/other-businesses">Import businesses</Link></div>
    </div>
    <details className={styles.exportOptions}><summary>Export options{includeActivated ? " (all contacts included)" : ""}</summary><label><input disabled={busy} type="checkbox" checked={includeActivated} onChange={(e) => setIncludeActivated(e.target.checked)} /> Include activated listings and contacts without email</label></details>
    <div className={styles.tableWrap} role="region" aria-label="Contacts" tabIndex={0} aria-busy={loading}>
      <table className={styles.table}><thead><tr>
        <th scope="col"><input type="checkbox" aria-label="Select current page" checked={pageSelected} disabled={loading || busy} onChange={togglePage} /></th>
        {["Business / contact", "City / batch", "Recorded visits", "Listing status", "Link"].map((label) => <th scope="col" key={label}>{label}</th>)}
      </tr></thead><tbody>{data.rows.map((row) => <tr key={row.id}>
        <td><input type="checkbox" aria-label={`Select ${row.email || row.business}`} checked={allMatching || selected.includes(row.id)} disabled={loading || busy} onChange={() => toggleContact(row.id)} /></td>
        <td className={styles.contactCell}><strong className={styles.businessName}>{row.business}</strong><button className={styles.textButton} disabled={busy} onClick={() => inspect(row.id)}>{row.email || "No email supplied"}</button></td>
        <td className={styles.locationCell}>{row.city}<small className={styles.secondary} title={row.batch?.fileName}>{row.batch?.fileName || "No import batch"}</small></td>
        <td className={styles.visitCell}><span className={row.firstOpenedAt ? styles.opened : styles.unopened}>{row.firstOpenedAt ? "Opened" : "Unopened"}</span><span className={styles.visitCount}>{row.visitCount} {row.visitCount === 1 ? "visit" : "visits"}</span>{row.firstOpenedAt ? <div className={styles.visitTimes}><span title={timestamp(row.firstOpenedAt)}>First <time dateTime={row.firstOpenedAt}>{compactTimestamp(row.firstOpenedAt)}</time></span><span title={timestamp(row.lastOpenedAt)}>Latest <time dateTime={row.lastOpenedAt}>{compactTimestamp(row.lastOpenedAt)}</time></span></div> : null}</td>
        <td><span className={styles.listingStatus}>{row.status}</span></td>
        <td><div className={styles.linkActions}><a className={styles.iconButton} href={row.url} target="_blank" rel="noopener noreferrer" aria-label={`Open preview for ${row.business}`} title="Open preview"><FaArrowUpRightFromSquare aria-hidden="true" /></a><button type="button" className={styles.iconButton} disabled={busy} aria-label={`Copy link for ${row.email || row.business}`} title="Copy landing-page link" onClick={() => run(async () => { await navigator.clipboard.writeText(row.url); setMessage("Contact link copied."); })}><FaCopy aria-hidden="true" /></button></div></td>
      </tr>)}</tbody></table>
      {!loading && !data.rows.length ? <p className={styles.empty}>No contacts match these filters.</p> : null}
    </div>
    <div className={styles.bottomRow}><p className={styles.note}>Times: {timezone}. <span title="Recorded link visits can include forwarded links or automated activity. Staff previews are excluded.">Visits are recorded link activity, not verified recipients.</span></p><div className={styles.pagination}><button className={styles.button} disabled={busy || loading || data.page <= 1} onClick={() => setPage(data.page - 1)}>Previous</button><span>Page {data.page} of {Math.max(1, Math.ceil(data.total / data.pageSize))}</span><button className={styles.button} disabled={busy || loading || data.page * data.pageSize >= data.total} onClick={() => setPage(data.page + 1)}>Next</button></div></div>
    <dialog ref={detailDialog} className={styles.dialog} aria-labelledby="contact-detail-title">
      {detail ? <><div className={styles.dialogHeading}><h2 id="contact-detail-title">{detail.email || detail.business}</h2><button className={styles.button} onClick={() => detailDialog.current.close()}>Close details</button></div>
        <p>{detail.business} · {detail.status}</p>
        {detail.address && <p><strong>Preview address</strong> {detail.address}</p>}
        <a className={styles.detailUrl} href={detail.url} target="_blank" rel="noopener noreferrer">{detail.url}</a>
        <dl className={styles.detailSummary}><div><dt>Recorded visits</dt><dd>{detail.visitCount}</dd></div><div><dt>First visit</dt><dd>{timestamp(detail.firstOpenedAt)}</dd></div><div><dt>Latest visit</dt><dd>{timestamp(detail.lastOpenedAt)}</dd></div><div><dt>Timezone</dt><dd>{timezone}</dd></div></dl>
        <h3>Source details</h3><dl className={styles.source}>{Object.entries(detail.source).filter(([key]) => key.toLowerCase() !== "landing page url").map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{String(value || "—")}</dd></div>)}</dl>
        <h3>Recorded visit history</h3>{detail.visits.length ? <ol>{detail.visits.map((visit) => <li key={visit.id}>{timestamp(visit.openedAt)}</li>)}</ol> : <p>This link has not recorded any visits.</p>}
        {detail.hasMore ? <button className={styles.button} disabled={busy} onClick={() => inspect(detail.id, detail.historyPage + 1)}>Load earlier visits</button> : null}
      </> : null}
    </dialog>
    <dialog ref={deleteDialog} className={styles.dialog} aria-labelledby="contact-delete-title" onCancel={(event) => { if (busy) event.preventDefault(); }}>
      {deletion ? <><h2 id="contact-delete-title">Delete {deletion.impact.contactsRemoved} contacts?</h2>
        <ul><li>{deletion.impact.linksRevoked} emailed links will stop working immediately.</li><li>{deletion.impact.previewsRemoved} private business previews will be removed.</li><li>{deletion.impact.pendingActivationsCanceled} pending campaign activations will be canceled; account-owned drafts are kept.</li><li>{deletion.impact.subscribedListingsPreserved} activated listings will be preserved, along with their accounts and memberships.</li></ul>
        <p>Links for other contacts remain available. Deleted links cannot be restored.</p>
        <label className={styles.acknowledgment}><input type="checkbox" checked={acknowledged} disabled={busy} onChange={(event) => setAcknowledged(event.target.checked)} /> I understand these contacts and campaign links will be removed.</label>
        <div className={styles.actions}><button autoFocus className={styles.button} disabled={busy} onClick={() => deleteDialog.current.close()}>Cancel</button><button className={styles.danger} disabled={!acknowledged || busy} onClick={confirmDeletion}>{busy ? "Deleting…" : "Delete contacts and links"}</button></div>
      </> : null}
    </dialog>
  </div>;
}
