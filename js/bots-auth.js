const COOKIE_NAME = "bots_session";
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const CONTEXT = "stabschef-bots-view-v1";
const encoder = new TextEncoder();

function configuredPassword(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64UrlToBytes(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const binary = atob(value.replaceAll("-", "+").replaceAll("_", "/"));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

function constantTimeEqual(left, right) {
  const length = Math.max(left.length, right.length, 1);
  let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index % (left.length || 1)] ?? 0) ^ (right[index % (right.length || 1)] ?? 0);
  }
  return difference === 0;
}

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

async function signingKey(password) {
  const keyBytes = await digest(`${CONTEXT}\0${password}`);
  return crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function signature(payload, password) {
  const bytes = await crypto.subtle.sign("HMAC", await signingKey(password), encoder.encode(payload));
  return new Uint8Array(bytes);
}

export function viewPassword(env) {
  return configuredPassword(env?.BOTS_VIEW_PASSWORD);
}

export async function passwordMatches(candidate, password) {
  const expected = configuredPassword(password);
  if (!expected || typeof candidate !== "string") return false;
  return constantTimeEqual(await digest(candidate), await digest(expected));
}

export async function mintSessionCookie(password, now = Date.now()) {
  const configured = configuredPassword(password);
  if (!configured) throw new Error("BOTS_VIEW_PASSWORD is not configured");
  const payload = String(Math.floor(now / 1000) + SESSION_SECONDS);
  return `${payload}.${bytesToBase64Url(await signature(payload, configured))}`;
}

export async function validSessionCookie(cookieHeader, password, now = Date.now()) {
  const configured = configuredPassword(password);
  if (!configured || typeof cookieHeader !== "string") return false;
  const value = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1);
  if (!value) return false;
  const parts = value.split(".");
  const payload = parts.length === 2 && /^\d+$/.test(parts[0]) ? parts[0] : "";
  const supplied = base64UrlToBytes(parts[1] ?? "") ?? new Uint8Array();
  const expected = await signature(payload, configured);
  const signatureMatches = constantTimeEqual(supplied, expected);
  const expiry = Number(payload);
  return supplied.length === 32
    && signatureMatches
    && Number.isSafeInteger(expiry)
    && expiry > Math.floor(now / 1000);
}

export function sessionSetCookie(value) {
  return `${COOKIE_NAME}=${value}; Max-Age=${SESSION_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}
