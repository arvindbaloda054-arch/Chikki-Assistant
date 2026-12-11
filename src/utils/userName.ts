const GENERIC_NAMES = /^(guest|user|chikki user|chikki|unknown)$/i;

export function capitalizeName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Returns a clean, capitalized first name for greetings.
 * Prefers the provided display name, otherwise derives it from the email prefix
 * (e.g. "arvindbaloda28@gmail.com" -> "Arvindbaloda").
 */
export function deriveFirstName(providedName: string | undefined | null, email: string): string {
  const cleanProvided = (providedName || '').trim();
  if (cleanProvided && !GENERIC_NAMES.test(cleanProvided)) {
    const firstToken = cleanProvided.split(/\s+/)[0];
    // Email-prefix-like names (single token with trailing digits, e.g.
    // "anupkumar4854" from the native Google picker) — strip the digits so
    // the assistant never speaks the account-style full name.
    if (!cleanProvided.includes(' ') && /\d/.test(firstToken)) {
      const stripped = firstToken.replace(/[0-9]+$/g, '');
      if (stripped && !GENERIC_NAMES.test(stripped)) {
        return capitalizeName(stripped);
      }
      // Stripped down to nothing/generic: fall through to email derivation
    } else {
      return capitalizeName(firstToken);
    }
  }

  const prefix = (email || '').split('@')[0] || '';
  const withoutTrailingDigits = prefix.replace(/[0-9]+$/g, '');
  const token =
    withoutTrailingDigits.split(/[._\-]+/).filter(Boolean)[0] || withoutTrailingDigits || 'Dost';
  return capitalizeName(token);
}

export function isGenericUserName(name: string): boolean {
  return GENERIC_NAMES.test((name || '').trim());
}

export function readStoredUserName(): string {
  try {
    return localStorage.getItem('chikki_user_name') || '';
  } catch {
    return '';
  }
}

export function storeUserName(name: string): void {
  try {
    localStorage.setItem('chikki_user_name', name);
  } catch {
    // Storage unavailable
  }
}
