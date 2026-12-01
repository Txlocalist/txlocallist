import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import { stringify } from "csv-stringify/sync";
import { parseBusinessSpreadsheet, MAX_IMPORT_ROWS } from "@/lib/business-import-file";

export const PROSPECT_HEADERS = ["Email", "Businesses", "Cities", "Phones", "Websites", "Address", "Source URLs", "Email Source URLs", "Intended Group", "Contact role", "Evidence", "Use notes"];
const ALIASES = {
  name: "name", business: "name", businesses: "name", "business name": "name",
  city: "city", cities: "city", email: "email", "email address": "email",
  phone: "phone", phones: "phone", website: "website", websites: "website",
  category: "category", description: "description", state: "state",
  "source urls": "sources", "source url": "sources", "landing page url": "landingPageUrl",
};
function prospectField(label) {
  const key = label.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\s-]+/g, " ").toLowerCase();
  return Object.hasOwn(ALIASES, key) ? ALIASES[key] : null;
}
export function isProspectAddressHeader(label) {
  const key = label.toLowerCase().replace(/[\s_-]/g, "");
  return /^(?:street|business|full|formatted|physical)?address(?:es)?$/.test(key);
}
export const normalizeProspectText = (value) => String(value ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
export const prospectIdentity = (row) => createHash("sha256").update(JSON.stringify([row.name, row.city ?? row.cityName, row.address].map(normalizeProspectText))).digest("hex");
export function prospectError(message, status = 400) { return Object.assign(new Error(message), { status }); }

export function normalizeSourceUrl(value) {
  if (!value) return null;
  let url;
  try { url = new URL(value); } catch { throw prospectError("Use complete http:// or https:// URLs."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw prospectError("Use complete http:// or https:// URLs without credentials.");
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
  url.searchParams.sort();
  return url.href.replace(/\/$/, "");
}

export async function parseProspectSpreadsheet(file) {
  const rows = [], issues = [];
  let headers, columns, addressHeaders, issueCount = 0, total = 0;
  const issue = (row, field, message) => { issueCount++; if (issues.length < 100) issues.push({ row, field, message }); };
  function text(value, row, field) {
    if (value == null) return "";
    if (typeof value !== "string" && !(typeof value === "number" && Number.isFinite(value))) {
      issue(row, field, "Use plain text cells; formulas, dates, and cell objects are not supported."); return "";
    }
    const output = String(value).trim();
    if (output.length > 10000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(output)) issue(row, field, "Use plain text of 10,000 characters or fewer.");
    return output;
  }
  return parseBusinessSpreadsheet(file, {
    maxRecordSize: 65536,
    read(values, rowNumber) {
      if (values.every((v) => v == null || typeof v === "string" && !v.trim())) return;
      if (!headers) {
        headers = values.map((v) => text(v, rowNumber, "Headers"));
        columns = new Map();
        addressHeaders = headers.filter(isProspectAddressHeader);
        if (headers.length > 32) issue(rowNumber, "Headers", "Use no more than 32 columns.");
        const seen = new Set();
        headers.forEach((label, index) => {
          const key = label.toLowerCase();
          if (!key || ["__proto__", "constructor", "prototype"].includes(key) || seen.has(key)) issue(rowNumber, "Headers", "Headers must be nonempty and unique.");
          seen.add(key);
          const field = prospectField(label);
          if (field && columns.has(field)) issue(rowNumber, "Headers", `Use only one column for ${field}.`);
          if (field) columns.set(field, index);
        });
        for (const key of ["name", "city"]) if (!columns.has(key)) issue(rowNumber, "Headers", `A ${key} column is required.`);
        return;
      }
      if (++total > MAX_IMPORT_ROWS) throw prospectError("Upload no more than 10,000 contact rows at a time.");
      const before = issueCount;
      const raw = Object.fromEntries(headers.map((label, index) => [label, text(values[index], rowNumber, label)]));
      if (values.slice(headers.length).some((v) => v != null && String(v).trim())) issue(rowNumber, "Columns", "Remove values without column headers.");
      const get = (field) => columns.has(field) ? raw[headers[columns.get(field)]] : "";
      const output = Object.fromEntries(["name", "city", "email", "phone", "website", "category", "description", "landingPageUrl"].map((field) => [field, get(field)]));
      const addresses = addressHeaders.map((header) => raw[header]).filter(Boolean);
      output.address = addresses[0] || "";
      if (addresses.some((value) => normalizeProspectText(value) !== normalizeProspectText(output.address))) {
        issue(rowNumber, "Address", "Choose one listing address for this row. The address columns contain different values.");
      }
      output.city = output.city.replace(/,?\s+(TX|Texas)$/i, "").trim();
      for (const field of ["name", "city"]) {
        if (!output[field]) issue(rowNumber, field, "This field is required.");
        if (/[;\r\n]/.test(output[field])) issue(rowNumber, field, "Use one business/location per row. Split grouped businesses and cities into separate rows.");
      }
      for (const [field, max] of Object.entries({ name: 200, city: 100, email: 254, address: 500, phone: 100, website: 2000, category: 100, description: 10000 })) {
        if (output[field].length > max) issue(rowNumber, field, `Use ${max} characters or fewer.`);
      }
      if (get("state") && !/^(TX|Texas)$/i.test(get("state"))) issue(rowNumber, "State", "Only Texas businesses are supported.");
      if (output.email && !/^[^\s@;,]+@[^\s@;,]+\.[^\s@;,]+$/.test(output.email)) issue(rowNumber, "Email", "Enter one valid email address per contact row.");
      if (/[;\r\n]/.test(output.phone)) issue(rowNumber, "Phones", "Use one business phone per row.");
      try {
        if (output.website) normalizeSourceUrl(output.website);
        const sources = get("sources").split(/;|\r?\n/).map((v) => v.trim()).filter(Boolean);
        output.sourceKey = sources.length ? normalizeSourceUrl(sources[0]) : null;
        for (const source of sources) normalizeSourceUrl(source);
      } catch (error) { issue(rowNumber, "URLs", error.message); }
      if (before === issueCount) rows.push({ ...output, emailKey: output.email.toLowerCase(), row: rowNumber, raw, identityKey: prospectIdentity(output) });
    },
    finish() {
      if (!headers) throw prospectError("The file is empty.");
      if (!total) issue(1, "Rows", "Add at least one business contact.");
      return { rows, headers, issues, issueCount };
    },
  });
}

const escapeCsvText = (value) => /^(?:\s*[=+\-@]|['\t\r\n])/.test(value) ? `'${value}` : value;
export async function createProspectSpreadsheet({ format, rows = [], headers = PROSPECT_HEADERS, template = false }) {
  const columns = [...new Set(headers.filter((header) => prospectField(header) !== "landingPageUrl"))];
  if (!template) columns.push("Landing Page URL");
  const values = rows.map((row) => columns.map((key) => String(row[key] ?? "")));
  if (format === "csv") return Buffer.from(stringify([columns, ...values].map((row) => row.map(escapeCsvText)), { bom: true, quoted: true, record_delimiter: "\r\n" }), "utf8");
  if (format !== "xlsx") throw prospectError("Choose CSV or Excel.");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Businesses", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = columns.map((header) => ({ header, width: header === "Landing Page URL" ? 65 : 32, style: { numFmt: "@" } }));
  sheet.addRows(values);
  sheet.getRow(1).font = { bold: true };
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  const instructions = book.addWorksheet("Instructions");
  instructions.columns = [{ width: 110 }];
  ["TX Localist private business previews", "One business/location and one contact per row. Repeat the business for additional contacts.", "Business name and an existing Texas city are required. Address, email, phone, website, description, and category are optional.", "New batches add/update prospects. Omitted businesses are preserved. Existing contacts keep their links.", "Only the Businesses worksheet is imported. Correct all preview issues before importing.", "10,000 contact rows and 3 MiB maximum. Use plain text, never formulas.", "Source columns are retained for campaign exports. Outreach notes and emails are never displayed on the preview."].forEach((line) => instructions.addRow([line]));
  return Buffer.from(await book.xlsx.writeBuffer());
}
