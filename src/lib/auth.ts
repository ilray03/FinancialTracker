export const SESSION_COOKIE_NAME = "ft_session";
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 90; // 90 jours

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return new Uint8Array(digest);
}

export async function constantTimeStringEqual(
  a: string,
  b: string
): Promise<boolean> {
  const [ha, hb] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i += 1) {
    diff |= ha[i] ^ hb[i];
  }
  return diff === 0;
}

export async function signSessionToken(
  secret: string,
  expiresAtMs: number = Date.now() + SESSION_DURATION_SECONDS * 1000
): Promise<string> {
  const payload = `${expiresAtMs}`;
  const key = await importHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload)
  );
  const sig = toBase64Url(new Uint8Array(sigBuffer));
  return `${payload}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
  secret: string | undefined | null,
  nowMs: number = Date.now()
): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payload, sigB64] = parts;
  const expiresAt = Number.parseInt(payload, 10);
  if (!Number.isFinite(expiresAt) || expiresAt <= nowMs) {
    return false;
  }

  const sigBytes = fromBase64Url(sigB64);
  if (!sigBytes) return false;

  const key = await importHmacKey(secret);
  return crypto.subtle.verify("HMAC", key, sigBytes, encoder.encode(payload));
}

export function extractBearerToken(
  authHeader: string | null,
  customHeader: string | null = null
): string | null {
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  if (customHeader && customHeader.trim()) {
    return customHeader.trim();
  }
  return null;
}

export async function verifyApiToken(
  authHeader: string | null,
  customHeader: string | null,
  expectedSecret: string | undefined
): Promise<boolean> {
  if (!expectedSecret) return false;
  const provided = extractBearerToken(authHeader, customHeader);
  if (!provided) return false;
  return constantTimeStringEqual(provided, expectedSecret);
}
