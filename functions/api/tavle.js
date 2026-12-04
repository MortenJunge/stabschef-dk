import { json } from "../_shared/format.js";
import {
  addNote,
  clearDoneNotes,
  normalizePin,
  pruneNotes,
  removeNote,
  sanitizeText,
  setNoteDone,
  validPin,
} from "../../js/tavle-store.js";

const CORS = { "cache-control": "private, no-store" };

async function pinKey(pin) {
  const data = new TextEncoder().encode(`stabschef-tavle:v1:${pin}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `house:${hex}`;
}

function pinFrom(request, body) {
  const url = new URL(request.url);
  return normalizePin(body?.pin || url.searchParams.get("pin"));
}

function noStore(kv) {
  return !kv;
}

async function readBoard(kv, pin) {
  const raw = await kv.get(await pinKey(pin), "json");
  const notes = pruneNotes(raw?.notes ?? []);
  return { notes };
}

async function writeBoard(kv, pin, notes) {
  const pruned = pruneNotes(notes);
  await kv.put(await pinKey(pin), JSON.stringify({ notes: pruned }), {
    expirationTtl: 60 * 24 * 60 * 60,
  });
  return { notes: pruned };
}

export async function onRequestGet({ request, env }) {
  const kv = env.TAVLE;
  if (noStore(kv)) return json({ notes: [], local: true, error: "tavle-offline" }, 503, CORS);
  const pin = pinFrom(request);
  if (!validPin(pin)) return json({ error: "huskode mangler" }, 400, CORS);
  const board = await readBoard(kv, pin);
  return json(board, 200, CORS);
}

export async function onRequestPost({ request, env }) {
  const kv = env.TAVLE;
  if (noStore(kv)) return json({ notes: [], local: true, error: "tavle-offline" }, 503, CORS);
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const pin = pinFrom(request, body);
  if (!validPin(pin)) return json({ error: "huskode mangler" }, 400, CORS);
  const board = await readBoard(kv, pin);
  if (body.drop) {
    const next = await writeBoard(kv, pin, removeNote(board.notes, String(body.drop)));
    return json(next, 200, CORS);
  }
  if (body.check) {
    const next = await writeBoard(
      kv,
      pin,
      setNoteDone(board.notes, String(body.check), body.done === true),
    );
    return json(next, 200, CORS);
  }
  if (body.clearDone === true) {
    const next = await writeBoard(kv, pin, clearDoneNotes(board.notes));
    return json(next, 200, CORS);
  }
  const text = sanitizeText(body.text);
  if (!text) return json({ error: "tom besked" }, 400, CORS);
  const next = await writeBoard(kv, pin, addNote(board.notes, text));
  return json(next, 200, CORS);
}
