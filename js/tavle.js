import {
  MAX_TEXT,
  PIN_KEY,
  addNote,
  clearDoneNotes,
  isDone,
  localNotesKey,
  newPin,
  normalizePin,
  pruneNotes,
  removeNote,
  sanitizeText,
  setNoteDone,
  splitNotes,
  summaryLine,
  validPin,
} from "./tavle-store.js";

export { newPin, normalizePin, validPin } from "./tavle-store.js";

export function readLocalNotes(pin) {
  try {
    const parsed = JSON.parse(localStorage.getItem(localNotesKey(pin)) || "[]");
    return pruneNotes(Array.isArray(parsed) ? parsed : []);
  } catch {
    return [];
  }
}

export function writeLocalNotes(pin, notes) {
  try {
    localStorage.setItem(localNotesKey(pin), JSON.stringify(pruneNotes(notes)));
  } catch {
    /* ignore quota */
  }
}

export function readSavedPin() {
  try {
    const pin = normalizePin(localStorage.getItem(PIN_KEY));
    return validPin(pin) ? pin : "";
  } catch {
    return "";
  }
}

export function savePin(pin) {
  const code = normalizePin(pin);
  if (!validPin(code)) return "";
  try {
    localStorage.setItem(PIN_KEY, code);
  } catch {
    /* ignore */
  }
  return code;
}

export function clearPin() {
  try {
    localStorage.removeItem(PIN_KEY);
  } catch {
    /* ignore */
  }
}

function pinFromLocation() {
  const hash = String(location.hash || "");
  const fromHash = hash.match(/(?:^|#|&)hus=(\d{4,8})\b/i);
  const fromQuery = new URLSearchParams(location.search).get("hus");
  const pin = normalizePin(fromHash?.[1] || fromQuery || "");
  return validPin(pin) ? pin : "";
}

function stripPinFromLocation() {
  const url = new URL(location.href);
  if (url.searchParams.has("hus")) {
    url.searchParams.delete("hus");
    history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}

function whenPhrase(at, now = Date.now()) {
  const mins = Math.round((now - at) / 60000);
  if (mins < 1) return "nu";
  if (mins < 60) return `${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} t`;
  const days = Math.round(hours / 24);
  if (days === 1) return "i går";
  return `${days} dage`;
}

async function apiGet(pin) {
  const q = new URLSearchParams({ pin });
  const res = await fetch(`/api/tavle/?${q}`, { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function apiPost(body) {
  const res = await fetch("/api/tavle/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export function mountTavle(root) {
  if (!root) return;

  const state = {
    pin: readSavedPin() || pinFromLocation(),
    notes: [],
    sync: "unknown",
    busy: false,
    error: "",
    joining: false,
    doneOpen: false,
  };

  if (state.pin) {
    savePin(state.pin);
    stripPinFromLocation();
  }

  function paint() {
    if (!state.pin) {
      root.innerHTML = state.joining ? joinForm() : setupForm();
      bindSetup();
      return;
    }
    root.innerHTML = boardForm();
    bindBoard();
  }

  function setupForm() {
    return `
      <p class="tavle-lede">Husets opslagstavle. Ingen login — kun en huskode I deler.</p>
      <div class="tavle-actions">
        <button type="button" class="tavle-btn" data-tavle="create">Opret huskode</button>
        <button type="button" class="tavle-btn tavle-btn-ghost" data-tavle="join">Jeg har koden</button>
      </div>
    `;
  }

  function joinForm() {
    const err = state.error ? `<p class="tavle-error">${esc(state.error)}</p>` : "";
    return `
      <p class="tavle-lede">Indtast huskoden. Alle i huset bruger den samme.</p>
      ${err}
      <form class="tavle-join" data-tavle="join-form">
        <label>
          <span>Huskode</span>
          <input class="gate-input tavle-pin" name="pin" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="6 cifre" />
        </label>
        <button type="submit" class="tavle-btn">Åbn tavlen</button>
        <button type="button" class="tavle-btn tavle-btn-ghost" data-tavle="cancel-join">Tilbage</button>
      </form>
    `;
  }

  function noteItem(n) {
    return `<li class="tavle-note${isDone(n) ? " is-done" : ""}">
          <label class="tavle-check">
            <input type="checkbox" data-check="${esc(n.id)}" ${isDone(n) ? "checked" : ""} />
            <span class="tavle-note-text">${esc(n.text)}</span>
          </label>
          <p class="tavle-note-meta">
            <span>${esc(whenPhrase(n.at))}</span>
            <button type="button" class="tavle-drop" data-drop="${esc(n.id)}" aria-label="Fjern opslag">Fjern</button>
          </p>
        </li>`;
  }

  function boardForm() {
    const { open, done } = splitNotes(state.notes);
    const summary = summaryLine(state.notes);
    const empty = state.notes.length
      ? ""
      : `<p class="tavle-empty">Tavlen er tom. Skriv en kort besked til huset.</p>`;
    const openList = open.length ? `<ul class="tavle-list">${open.map(noteItem).join("")}</ul>` : "";
    const doneBlock = done.length
      ? `<details class="tavle-done" data-tavle="done"${state.doneOpen ? " open" : ""}>
          <summary>Udført (${done.length})</summary>
          <ul class="tavle-list">${done.map(noteItem).join("")}</ul>
          <button type="button" class="tavle-btn tavle-btn-ghost" data-tavle="clear-done">Ryd udførte</button>
        </details>`
      : "";
    const syncLine =
      state.sync === "cloud"
        ? "Tavlen synces til alle enheder med samme huskode."
        : "Tavlen bor på denne enhed, indtil skyen er knyttet. Samme huskode virker overalt, når den er det.";
    const err = state.error ? `<p class="tavle-error">${esc(state.error)}</p>` : "";
    return `
      <p class="tavle-lede">Korte beskeder alle i huset kan se. Ingen login.</p>
      ${summary ? `<p class="tavle-summary">${esc(summary)}</p>` : ""}
      ${openList}
      ${empty}
      ${doneBlock}
      <form class="tavle-write" data-tavle="write">
        <label>
          <span>Besked til huset</span>
          <input class="gate-input tavle-text" name="text" maxlength="${MAX_TEXT}" autocomplete="off" placeholder="skrald i aften, gæster søndag…" />
        </label>
        <button type="submit" class="tavle-btn" ${state.busy ? "disabled" : ""}>Sæt på tavlen</button>
      </form>
      ${err}
      <p class="tavle-code">
        Huskode <strong>${esc(state.pin)}</strong>
        <button type="button" class="tavle-copy" data-tavle="copy">Kopiér</button>
      </p>
      <p class="tavle-hint">${esc(syncLine)} Koden gemmes på denne enhed.</p>
      <p class="tavle-hint"><button type="button" class="brief-geo" data-tavle="reset">Skift huskode</button></p>
    `;
  }

  function bindSetup() {
    root.querySelector("[data-tavle=create]")?.addEventListener("click", () => {
      state.pin = savePin(newPin());
      state.notes = [];
      state.sync = "unknown";
      writeLocalNotes(state.pin, []);
      paint();
      refresh();
    });
    root.querySelector("[data-tavle=join]")?.addEventListener("click", () => {
      state.joining = true;
      paint();
    });
    root.querySelector("[data-tavle=cancel-join]")?.addEventListener("click", () => {
      state.joining = false;
      paint();
    });
    root.querySelector("[data-tavle=join-form]")?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const pin = normalizePin(new FormData(ev.target).get("pin"));
      if (!validPin(pin)) {
        state.error = "Huskoden er 4–8 cifre.";
        paint();
        return;
      }
      state.pin = savePin(pin);
      state.joining = false;
      state.error = "";
      state.notes = readLocalNotes(state.pin);
      paint();
      refresh();
    });
  }

  function bindBoard() {
    root.querySelector("[data-tavle=write]")?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const text = sanitizeText(new FormData(ev.target).get("text"));
      if (!text || state.busy) return;
      postNote(text);
    });
    root.querySelectorAll("[data-drop]").forEach((btn) => {
      btn.addEventListener("click", () => dropNote(btn.getAttribute("data-drop")));
    });
    root.querySelectorAll("[data-check]").forEach((checkbox) => {
      checkbox.addEventListener("change", () =>
        toggleNote(checkbox.getAttribute("data-check"), checkbox.checked),
      );
    });
    root.querySelector("[data-tavle=done]")?.addEventListener("toggle", (ev) => {
      state.doneOpen = ev.target.open;
    });
    root.querySelector("[data-tavle=clear-done]")?.addEventListener("click", clearDone);
    root.querySelector("[data-tavle=copy]")?.addEventListener("click", () => {
      const code = state.pin;
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).catch(() => {});
    });
    root.querySelector("[data-tavle=reset]")?.addEventListener("click", () => {
      clearPin();
      state.pin = "";
      state.notes = [];
      state.joining = false;
      state.sync = "unknown";
      paint();
    });
  }

  async function refresh() {
    if (!state.pin) return;
    const local = readLocalNotes(state.pin);
    try {
      const res = await apiGet(state.pin);
      if (res.status === 503 || res.data?.local) {
        state.sync = "local";
        state.notes = local;
        paint();
        return;
      }
      if (!res.ok) {
        state.sync = "local";
        state.notes = local;
        paint();
        return;
      }
      state.sync = "cloud";
      let notes = pruneNotes(res.data.notes);
      if (!notes.length && local.length) {
        for (const note of [...local].reverse()) {
          await apiPost({ pin: state.pin, text: note.text });
        }
        const again = await apiGet(state.pin);
        if (again.ok) notes = pruneNotes(again.data.notes);
      }
      state.notes = notes;
      writeLocalNotes(state.pin, notes);
      paint();
    } catch {
      state.sync = "local";
      state.notes = local;
      paint();
    }
  }

  async function postNote(text) {
    state.busy = true;
    state.error = "";
    paint();
    if (state.sync !== "cloud") {
      state.notes = addNote(state.notes, text);
      writeLocalNotes(state.pin, state.notes);
      state.busy = false;
      paint();
      const res = await apiPost({ pin: state.pin, text }).catch(() => null);
      if (res?.ok) {
        state.sync = "cloud";
        state.notes = pruneNotes(res.data.notes);
        writeLocalNotes(state.pin, state.notes);
        paint();
      }
      return;
    }
    const res = await apiPost({ pin: state.pin, text }).catch(() => null);
    state.busy = false;
    if (!res?.ok) {
      state.notes = addNote(state.notes, text);
      writeLocalNotes(state.pin, state.notes);
      state.sync = "local";
      state.error = "Skyen svarede ikke — gemt på denne enhed.";
      paint();
      return;
    }
    state.notes = pruneNotes(res.data.notes);
    writeLocalNotes(state.pin, state.notes);
    paint();
  }

  async function dropNote(id) {
    if (!id || state.busy) return;
    state.notes = removeNote(state.notes, id);
    writeLocalNotes(state.pin, state.notes);
    paint();
    if (state.sync === "cloud") {
      const res = await apiPost({ pin: state.pin, drop: id }).catch(() => null);
      if (res?.ok) {
        state.notes = pruneNotes(res.data.notes);
        writeLocalNotes(state.pin, state.notes);
        paint();
      }
    }
  }

  async function toggleNote(id, done) {
    if (!id || state.busy) return;
    state.notes = setNoteDone(state.notes, id, done);
    writeLocalNotes(state.pin, state.notes);
    paint();
    if (state.sync === "cloud") {
      const res = await apiPost({ pin: state.pin, check: id, done }).catch(() => null);
      if (res?.ok) {
        state.notes = pruneNotes(res.data.notes);
        writeLocalNotes(state.pin, state.notes);
        paint();
      }
    }
  }

  async function clearDone() {
    if (state.busy || !state.notes.some(isDone)) return;
    state.notes = clearDoneNotes(state.notes);
    writeLocalNotes(state.pin, state.notes);
    paint();
    if (state.sync === "cloud") {
      const res = await apiPost({ pin: state.pin, clearDone: true }).catch(() => null);
      if (res?.ok) {
        state.notes = pruneNotes(res.data.notes);
        writeLocalNotes(state.pin, state.notes);
        paint();
      }
    }
  }

  paint();
  if (state.pin) refresh();
}
