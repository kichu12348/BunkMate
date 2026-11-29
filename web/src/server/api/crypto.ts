import type { Env } from "./types";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

/** Computes a base64-encoded SHA-256 digest of a string. */
export async function sha256Base64(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return toBase64(new Uint8Array(digest));
}

/** Imports the 256-bit AES-GCM session encryption key from worker environment bindings. */
export async function importSessionKey(env: Env): Promise<CryptoKey> {
  const bytes = fromBase64(env.BUNKMATE_SESSION_KEY ?? "");
  if (bytes.length !== 32) throw new Error("A 256-bit session key is required");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

/** Encrypts a UTF-8 string using AES-GCM bound to additional authenticated context data. */
export async function sealValue(
  value: string,
  key: CryptoKey,
  context: string,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    key,
    encoder.encode(value),
  );
  return `${toBase64(iv)}.${toBase64(new Uint8Array(bytes))}`;
}

/** Decrypts a sealed `iv.ciphertext` payload bound to the expected context string. */
export async function unsealValue(
  value: string,
  env: Env,
  context: string,
): Promise<string> {
  const [iv, encrypted] = value.split(".");
  const key = await importSessionKey(env);
  const bytes = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64(iv),
      additionalData: encoder.encode(context),
    },
    key,
    fromBase64(encrypted),
  );
  return decoder.decode(bytes);
}
