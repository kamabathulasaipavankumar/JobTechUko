const eventName = "jobtechuko:consent-required";

/** A notice can change while an authenticated page is still open. */
export function requestConsent(code: unknown, target: EventTarget = window): boolean {
  if (code !== "quota:consent_required" && code !== "consent_required") return false;
  target.dispatchEvent(new Event(eventName));
  return true;
}

export function listenForConsent(open: () => void, target: EventTarget = window) {
  target.addEventListener(eventName, open);
  return () => target.removeEventListener(eventName, open);
}
