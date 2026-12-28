const prefix = "jobtechuko:tailor:v1:";

export function clearTailoringSessionsExcept(userId?: string) {
  try {
    for (const key of Object.keys(window.sessionStorage)) {
      if (key.startsWith(prefix) && (!userId || !key.startsWith(`${prefix}${userId}:`))) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Browser storage may be disabled.
  }
}
