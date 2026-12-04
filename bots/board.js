import { NO_REPORT_TEXT, isJustReported, isStale, updatedLabel } from "../js/bots.js";
import { botList } from "../js/bots-view.js";

const POLL_MS = 20_000;
const cast = document.getElementById("bot-cast");
const statusEl = document.getElementById("bots-status");

let lastKey = "";

function paint(data) {
  const next = Array.isArray(data?.bots) ? data.bots : [];
  const key = JSON.stringify(next);
  if (statusEl) statusEl.textContent = "Hvem der er vågen lige nu.";
  if (key === lastKey) {
    refreshAgo();
    return;
  }
  lastKey = key;
  cast.innerHTML = botList(next);
}

function refreshAgo(now = Date.now()) {
  cast.querySelectorAll(".bot-card").forEach((card) => {
    const updatedAt = card.getAttribute("data-updated") || "";
    const ago = card.querySelector(".bot-ago");
    if (ago) {
      const label = updatedAt ? updatedLabel(updatedAt, now) : NO_REPORT_TEXT;
      const time = ago.querySelector("time");
      if (time) time.textContent = label;
      else ago.textContent = label;
    }
    // The payload does not change at five minutes or, for an already-sleeping bot, at thirty minutes.
    // No stamp means the neutral line, which stays up. A dated line drops after 30 minutes.
    const stamped = Number.isFinite(Date.parse(updatedAt));
    const stale = stamped && isStale(updatedAt, now);
    const fresh = stamped && !stale && isJustReported(updatedAt, now);
    card.classList.toggle("is-just-reported", fresh);
    const bubble = card.querySelector(".bot-bubble");
    if (!bubble) return;
    bubble.hidden = stale;
    bubble.classList.toggle("is-just-reported", fresh);
  });
}

async function tick() {
  try {
    const res = await fetch("/api/bots/status", { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    paint(await res.json());
  } catch {
    if (!cast.childElementCount && statusEl) {
      statusEl.textContent = "Kunne ikke hente botterne. Prøver igen.";
    }
  }
}

tick();
setInterval(tick, POLL_MS);
