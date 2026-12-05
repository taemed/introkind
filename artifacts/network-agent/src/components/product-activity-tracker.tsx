import { useCallback, useEffect, useRef } from "react";
import { useAuth } from "@clerk/react";
import { useLocation } from "wouter";
import { recordAppVisit } from "@workspace/api-client-react";

/** No interval, background polling, page contents, contact details or browser-provided identity. */
export function ProductActivityTracker() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const [location] = useLocation();
  const last = useRef({ userId: "", day: "", at: 0, inFlight: false });
  const record = useCallback(() => {
    if (!isLoaded || !isSignedIn || !userId || document.visibilityState !== "visible" || !document.hasFocus()) return;
    const at = Date.now(), day = new Date(at).toISOString().slice(0, 10);
    const previous = last.current;
    if (previous.userId === userId && (previous.inFlight || (previous.day === day && at - previous.at < 60000))) return;
    const visit = { userId, day, at, inFlight: true };
    last.current = visit;
    // Best effort telemetry must never interrupt onboarding or an approved action.
    void recordAppVisit({}).then(() => { visit.inFlight = false; }, () => {
      visit.inFlight = false;
      visit.at = 0;
    });
  }, [isLoaded, isSignedIn, userId]);

  useEffect(() => {
    const interaction = (event: Event) => { if (event.isTrusted) record(); };
    window.addEventListener("focus", record);
    document.addEventListener("visibilitychange", record);
    document.addEventListener("pointerdown", interaction, { passive: true });
    document.addEventListener("keydown", interaction);
    return () => {
      window.removeEventListener("focus", record);
      document.removeEventListener("visibilitychange", record);
      document.removeEventListener("pointerdown", interaction);
      document.removeEventListener("keydown", interaction);
    };
  }, [record]);
  useEffect(() => { record(); }, [record, location]);
  return null;
}
