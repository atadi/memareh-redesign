// Minimal first-party analytics consent preference.
//
// One localStorage key, two values, no identifiers, no fingerprinting, no
// third-party consent SDK and no cookie. Absent or unreadable storage means
// "no decision" which is always treated as NO analytics consent.

export const CONSENT_STORAGE_KEY = 'memareh.analytics-consent'
/** Custom event dispatched by the banner / privacy page after a preference change. */
export const CONSENT_CHANGE_EVENT = 'memareh:consent-change'

export type ConsentPreference = 'granted' | 'denied'

export function isConsentPreference(value: unknown): value is ConsentPreference {
  return value === 'granted' || value === 'denied'
}

type ConsentStorage = Pick<Storage, 'getItem'> | Pick<Storage, 'setItem'> | Pick<Storage, 'removeItem'>

function storage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}

export function readConsentPreference(store?: ConsentStorage): ConsentPreference | null {
  try {
    const target = store ?? storage()
    if (!target || typeof (target as Pick<Storage, 'getItem'>).getItem !== 'function') return null
    const value = (target as Pick<Storage, 'getItem'>).getItem(CONSENT_STORAGE_KEY)
    return isConsentPreference(value) ? value : null
  } catch {
    return null
  }
}

/** Returns false when storage is unavailable; no valid consent is then
 * established, so analytics remains disabled (fail closed). */
export function writeConsentPreference(
  preference: ConsentPreference,
  store?: ConsentStorage,
): boolean {
  try {
    const target = store ?? storage()
    if (!target || typeof (target as Pick<Storage, 'setItem'>).setItem !== 'function') return false
    ;(target as Pick<Storage, 'setItem'>).setItem(CONSENT_STORAGE_KEY, preference)
    return true
  } catch {
    return false
  }
}

export function clearConsentPreference(store?: ConsentStorage): boolean {
  try {
    const target = store ?? storage()
    if (!target || typeof (target as Pick<Storage, 'removeItem'>).removeItem !== 'function') return false
    ;(target as Pick<Storage, 'removeItem'>).removeItem(CONSENT_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

/**
 * Resolve the preference carried by a consent-change event for the BANNER UI,
 * falling back to storage for plain `storage` events. When localStorage is
 * unavailable this keeps the current tab's choice in memory for display only;
 * it never establishes analytics consent (AnalyticsBoundary reads storage).
 */
export function consentChangePreference(event: Event): ConsentPreference | null {
  const detail = (event as CustomEvent<{ preference?: unknown }>).detail
  if (detail && typeof detail === 'object' && 'preference' in detail) {
    const value = (detail as { preference: unknown }).preference
    return isConsentPreference(value) ? value : null
  }
  return readConsentPreference()
}

/** Notify the analytics boundary in this tab (and other tabs via the storage event). */
export function notifyConsentChange(preference: ConsentPreference | null): void {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(CONSENT_CHANGE_EVENT, { detail: { preference } }),
      )
    }
  } catch {
    // A missing event constructor must never break the visitor's choice; the
    // choice still applies to the banner UI in memory, not to analytics.
  }
}
