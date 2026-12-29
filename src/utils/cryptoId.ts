import { CITIZEN_ID_PATTERN } from '../types/domain';

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a cryptographically strong UUID v4 using Web Crypto API.
 */
export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Generates a collision-resistant citizen identifier formatted as USR-UG-XXXXXX.
 * Uses an unambiguous uppercase alphabet (omits 0, O, 1, I) for printed field cards.
 */
export function generateCitizenId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  return `USR-UG-${suffix}`;
}

/**
 * Normalizes a national ID, Refugee ID, or TIN before hashing so minor formatting
 * differences (spaces, dashes, lowercase) still map to the same SHA-256 identity hash.
 */
export function normalizeIdentifier(rawValue: string): string {
  return rawValue.trim().toUpperCase().replace(/[\s\-_/]+/g, '');
}

/**
 * Computes a lowercase hex SHA-256 digest using the browser SubtleCrypto API.
 * Never store or embed raw NIN, Refugee ID, or TIN values in QR codes or logs.
 */
export async function sha256Hash(rawValue: string): Promise<string> {
  const normalized = normalizeIdentifier(rawValue);
  if (!normalized) {
    throw new Error('Cannot hash an empty identifier.');
  }

  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error(
      'Web Crypto API (SubtleCrypto) is unavailable. Serve over HTTPS or localhost.'
    );
  }

  const encoder = new TextEncoder();
  const data = encoder.encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(digest));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Validates that a scanned or manually entered QR payload contains ONLY a valid
 * Intergrate USR-UG-XXXXXX identifier and rejects raw IDs or arbitrary payloads.
 */
export function parseCitizenQrPayload(rawPayload: string): string | null {
  const cleaned = rawPayload.trim().toUpperCase();
  if (CITIZEN_ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return null;
}

/**
 * Returns a redacted preview of a SHA-256 hex digest for compact audit display.
 */
export function formatHashPreview(hash: string): string {
  if (!hash || hash.length < 14) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`;
}

/**
 * Validates basic Uganda phone formatting (+256 or 07/03 local prefix).
 */
export function normalizeUgandaPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+256')) {
    return digits;
  }
  if (digits.startsWith('256') && digits.length >= 12) {
    return `+${digits}`;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return `+256${digits.slice(1)}`;
  }
  return digits;
}
