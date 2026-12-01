"use client";
import { useEffect, useRef } from "react";
export default function VisitTracker({ token, liveUrl = null, staff = false }) {
  const eventId = useRef(null);
  useEffect(() => {
    let sent = false;
    function record() {
      if (document.visibilityState !== "visible" || sent) return;
      sent = true;
      if (!staff) {
        eventId.current ||= crypto.randomUUID();
        // A visible page sends one idempotent event. Raw GETs/prefetch do not count.
        fetch(`/api/listing-preview/${token}/visit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventId: eventId.current }), keepalive: true }).catch(() => {});
      }
      if (liveUrl) window.location.replace(liveUrl);
    }
    record();
    document.addEventListener("visibilitychange", record);
    return () => document.removeEventListener("visibilitychange", record);
  }, [token, liveUrl, staff]);
  return null;
}
