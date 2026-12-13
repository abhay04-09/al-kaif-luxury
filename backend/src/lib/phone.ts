/**
 * One shape for an Indian mobile number, whatever way it was typed.
 *
 * Numbers on file were typed by hand ("8347016843", "08347016843",
 * "+91 83470 16843") or came from an OTP in E.164 ("+918347016843"). Matching
 * on the last ten digits made "+1 834 701 6843" the same person as an Indian
 * number with those digits. This turns every form into full digits with the
 * country code, and two numbers are the same only if those are equal.
 *
 * Returns digits only (no "+"), or null for something that is not a number.
 */
export function canonicalPhone(value: unknown): string | null {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

/** The E.164 form stored in the database: "+918347016843". */
export function e164(value: unknown): string | null {
  const canonical = canonicalPhone(value);
  return canonical ? `+${canonical}` : null;
}

export function samePhone(a: unknown, b: unknown): boolean {
  const left = canonicalPhone(a);
  return left !== null && left === canonicalPhone(b);
}
