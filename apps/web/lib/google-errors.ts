const messages = {
  cancelled: "Google sign-in wasn’t completed. Try again or continue with email.",
  unavailable: "Google sign-in is unavailable. Continue with email.",
  callback: "We couldn’t finish Google sign-in. Start again in this browser.",
  network: "We couldn’t connect. Try again or continue with email.",
};
export type GoogleError = keyof typeof messages;

export function googleMessage(category: unknown) {
  return typeof category === "string" && Object.hasOwn(messages, category)
    ? messages[category as GoogleError] : undefined;
}

export function googleError(code?: string | null, status?: number): GoogleError {
  switch (code) {
    case "access_denied":
    case "user_cancelled": return "cancelled";
    case "provider_disabled":
    case "provider_not_enabled":
    case "oauth_provider_not_supported":
    case "unsupported_provider":
    case "validation_failed": return "unavailable";
    case "server_error":
    case "temporarily_unavailable":
    case "request_timeout": return "network";
    default: return status === 0 || (status && status >= 500) ? "network" : "callback";
  }
}
