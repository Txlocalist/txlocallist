export { requireImportAdmin, importJson, importErrorResponse, spreadsheetResponse, downloadFormat } from "../other-businesses/_shared";
export async function readContactJson(request) {
  if (!request.headers.get("content-type")?.includes("application/json")) throw Object.assign(new Error("Send a JSON request."), { status: 400 });
  if (Number(request.headers.get("content-length")) > 1048576) throw Object.assign(new Error("The selection is too large."), { status: 413 });
  const reader = request.body?.getReader();
  if (!reader) throw Object.assign(new Error("Request data is required."), { status: 400 });
  const chunks = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > 1048576) { await reader.cancel(); throw Object.assign(new Error("The selection is too large."), { status: 413 }); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    return data;
  } catch { throw Object.assign(new Error("Invalid request data."), { status: 400 }); }
}
