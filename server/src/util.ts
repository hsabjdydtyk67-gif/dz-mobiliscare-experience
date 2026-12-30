// Shared helpers for DZ MobilisCare Experience actions.

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  return sha256Hex(`${salt}:${password}`);
}

export function newSalt(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

export function newToken(): string {
  return `${crypto.randomUUID()}.${crypto.randomUUID()}`;
}

export function newReference(prefix: string): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${rand}`;
}

/** Normalize an Algerian mobile number to local 0XXXXXXXXX form, or null. */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+213")) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith("213") && digits.length === 12) digits = `0${digits.slice(3)}`;
  if (!/^0[567]\d{8}$/.test(digits)) return null;
  return digits;
}

/** YYYY-MM-DD in Africa/Algiers for a given instant. */
export function dayKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Algiers",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Deterministic pseudo-random generator so seeded demo series are stable. */
export function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const DAY_MS = 24 * 60 * 60 * 1000;
