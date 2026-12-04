export const PIN_KEY = "stabschef-huskode";
export const MAX_NOTES = 12;
export const MAX_TEXT = 90;
export const NOTE_DAYS = 21;

export function normalizePin(raw) {
  return String(raw ?? "").replace(/\D/g, "").slice(0, 8);
}

export function validPin(pin) {
  return /^\d{4,8}$/.test(pin);
}

export function newPin() {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(100000 + (n[0] % 900000));
}

export function sanitizeText(raw) {
  return String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
}

export function noteId() {
  const rand = new Uint32Array(1);
  crypto.getRandomValues(rand);
  return `${Date.now().toString(36)}-${rand[0].toString(36)}`;
}

export function pruneNotes(notes, now = Date.now()) {
  const cut = now - NOTE_DAYS * 86400 * 1000;
  return (notes ?? [])
    .filter((n) => n && typeof n.text === "string" && n.text && Number(n.at) >= cut)
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_NOTES);
}

export function addNote(notes, text, now = Date.now()) {
  const body = sanitizeText(text);
  if (!body) return pruneNotes(notes, now);
  return pruneNotes([{ id: noteId(), text: body, at: now }, ...(notes ?? [])], now);
}

export function removeNote(notes, id) {
  return (notes ?? []).filter((n) => n.id !== id);
}

export function isDone(note) {
  return note?.done === true;
}

export function setNoteDone(notes, id, done) {
  return (notes ?? []).map((note) =>
    note.id === id ? { ...note, done: done === true } : note,
  );
}

export function clearDoneNotes(notes) {
  return (notes ?? []).filter((note) => !isDone(note));
}

export function splitNotes(notes) {
  const list = notes ?? [];
  return { open: list.filter((note) => !isDone(note)), done: list.filter(isDone) };
}

export function summaryLine(notes) {
  const { open, done } = splitNotes(notes);
  if (!open.length && !done.length) return "";
  if (!open.length) return "Alt klaret";
  const parts = [`${open.length} ${open.length === 1 ? "åben" : "åbne"}`];
  if (done.length) parts.push(`${done.length} ${done.length === 1 ? "udført" : "udførte"}`);
  return parts.join(" · ");
}

export function localNotesKey(pin) {
  return `stabschef-tavle:${pin}`;
}
