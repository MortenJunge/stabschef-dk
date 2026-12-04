import { NO_REPORT_TEXT, isJustReported, isStale, truncateText, updatedLabel } from "./bots.js";

/** Flat comic colours that still sit in the brass-and-ink palette. */
const CAST = {
  "Stabschef.dk": { shirt: "#c6a36a", skin: "#f6ddc4", hair: "#2a2118", prop: "cap" },
  "Chief of Staff": { shirt: "#314056", skin: "#f3d2b6", hair: "#1c1814", prop: "tie" },
  "Personlig Assistent": { shirt: "#f3ead8", skin: "#f7d8c4", hair: "#4a3428", prop: "headset" },
  "Højre Hånd": { shirt: "#6e8f6a", skin: "#f0cfae", hair: "#241c16", prop: "glove" },
  "Husvært": { shirt: "#8d5a45", skin: "#efc8a6", hair: "#3a2a22", prop: "keys" },
  "Blokvagt": { shirt: "#3d8f4a", skin: "#f6d3b0", hair: "#24180f", prop: "block" },
  "Sommerhusvagt": { shirt: "#f0d78c", skin: "#f8d0b4", hair: "#6a3e28", prop: "sunhat" },
  "Fleetwise": { shirt: "#3d4f66", skin: "#efd0b2", hair: "#1b1a17", prop: "wheel" },
  "Spendwise": { shirt: "#c45b4a", skin: "#f4d2b8", hair: "#2c2118", prop: "coin" },
  "Alf-bygger": { shirt: "#b8873f", skin: "#f0c9a9", hair: "#3b2518", prop: "wrench" },
  "Novas makker": { shirt: "#596a8f", skin: "#f2cfb7", hair: "#6b3e2a", prop: "star" },
  "Coach Curd": { shirt: "#d4553a", skin: "#f6c8a8", hair: "#2a1c16", prop: "whistle" },
  Cursor: { shirt: "#d7dee8", skin: "#b6ff6a", hair: "#1a120c", prop: "robot" },
};

const INK = "#1a120c";

function look(name) {
  return CAST[name] ?? { shirt: "#c6a36a", skin: "#f6ddc4", hair: "#2a2118", prop: "cap" };
}

function eyes(mood) {
  if (mood === "sleeping") {
    return `<path d="M46 64 q10 8 18 0" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M70 64 q10 8 18 0" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`;
  }
  if (mood === "error") {
    const spiral = (x) =>
      `<g class="bot-spiral"><path d="M${x} 62c0-5 9-5 9 1c0 7-13 8-13-1c0-9 17-10 17 1" fill="none" stroke="${INK}" stroke-width="2.1" stroke-linecap="round"/></g>`;
    return spiral(44) + spiral(68);
  }
  return `<g class="bot-eyes">
      <ellipse cx="54" cy="64" rx="5.2" ry="6.4" fill="${INK}"/>
      <ellipse cx="78" cy="64" rx="5.2" ry="6.4" fill="${INK}"/>
      <circle cx="55.8" cy="61.8" r="1.7" fill="#fff"/>
      <circle cx="79.8" cy="61.8" r="1.7" fill="#fff"/>
    </g>`;
}

function brows(mood) {
  if (mood === "error") {
    return `<path d="M44 50 l14 6" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M90 50 l-14 6" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`;
  }
  if (mood === "working") {
    return `<path d="M46 52 q8-6 16 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M70 52 q8-6 16 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
  }
  return "";
}

function mouth(mood) {
  if (mood === "sleeping") {
    return `<ellipse cx="66" cy="80" rx="5" ry="3.2" fill="${INK}"/>`;
  }
  if (mood === "error") {
    return `<path d="M50 82 q8-7 16 0 t16 0" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`;
  }
  return `<path d="M50 76 q16 16 32 0" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`;
}

function marks(mood) {
  if (mood === "sleeping") {
    return `<g class="bot-zs" fill="#c6a36a" stroke="${INK}" stroke-width="0.7" font-family="IBM Plex Sans, sans-serif" font-weight="700">
      <text class="bot-z" x="104" y="58" font-size="14">z</text>
      <text class="bot-z" x="116" y="42" font-size="17">z</text>
      <text class="bot-z" x="128" y="24" font-size="21">Z</text>
    </g>`;
  }
  if (mood === "error") {
    return `<g class="bot-marks" fill="#f4efe4" stroke="${INK}" stroke-width="0.8" font-family="IBM Plex Sans, sans-serif" font-weight="700">
      <text class="bot-mark" x="108" y="52" font-size="18">?</text>
      <text class="bot-mark" x="124" y="30" font-size="24">?</text>
    </g>`;
  }
  return "";
}

function prop(kind, skin) {
  if (kind === "cap") {
    return `<g stroke="${INK}" stroke-width="2.3" stroke-linejoin="round">
      <path d="M40 42 h52 v-14 q-12-16 -26-16 q-14 0 -26 16 z" fill="${INK}"/>
      <path d="M32 42 h72 q4 9 -2 10 h-68 q-6-1 -2-10 z" fill="#c6a36a"/>
    </g>`;
  }
  if (kind === "tie") {
    return `<path d="M66 100 l7 5 -7 24 -7-24 z" fill="#d7c4a2" stroke="${INK}" stroke-width="2"/>`;
  }
  if (kind === "headset") {
    return `<g stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" fill="none">
      <path d="M40 58 a26 22 0 0 1 52 0" stroke-width="3.2"/>
      <rect x="30" y="54" width="10" height="16" rx="3" fill="${INK}"/>
      <rect x="92" y="54" width="10" height="16" rx="3" fill="${INK}"/>
      <path d="M40 70 q4 8 0 12" stroke-width="2"/>
    </g>`;
  }
  if (kind === "glove") {
    return `<g stroke="${INK}" stroke-width="2.2">
      <circle cx="112" cy="78" r="11" fill="${skin}"/>
      <path d="M104 70 q4-10 10-6 M112 66 v-8 M118 70 q4-8 6 0" fill="none" stroke-linecap="round"/>
    </g>`;
  }
  if (kind === "keys") {
    return `<g fill="none" stroke="#c6a36a" stroke-width="2.3" stroke-linecap="round">
      <circle cx="108" cy="118" r="6"/>
      <path d="M114 118 h16 M124 118 v6 M130 118 v4"/>
    </g>`;
  }
  if (kind === "block") {
    return `<g stroke="${INK}" stroke-width="2" stroke-linejoin="round">
      <polygon points="104,104 120,96 136,104 120,112" fill="#8fd36a"/>
      <polygon points="104,104 120,112 120,128 104,120" fill="#2f8a3c"/>
      <polygon points="120,112 136,104 136,120 120,128" fill="#5cb85a"/>
    </g>`;
  }
  if (kind === "sunhat") {
    return `<g stroke="${INK}" stroke-width="2.3" stroke-linejoin="round">
      <ellipse cx="66" cy="36" rx="36" ry="8" fill="#f0d78c"/>
      <path d="M48 36 v-14 h36 v14" fill="#f7e3a4"/>
      <path d="M48 24 q18-14 36 0" fill="#f7e3a4"/>
    </g>`;
  }
  if (kind === "wheel") {
    return `<g fill="none" stroke="${INK}" stroke-width="2.4">
      <circle cx="112" cy="116" r="12" fill="#d7dde6"/>
      <circle cx="112" cy="116" r="3" fill="${INK}"/>
      <path d="M112 104 v24 M100 116 h24"/>
    </g>`;
  }
  if (kind === "coin") {
    return `<g stroke="${INK}" stroke-width="2.2">
      <circle cx="114" cy="116" r="12" fill="#e6c36a"/>
      <text x="106" y="121" fill="${INK}" font-size="11" font-family="IBM Plex Sans, sans-serif" font-weight="700">kr</text>
    </g>`;
  }
  if (kind === "wrench") {
    return `<g fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M104 130 l24-24 m-3-5 l7-3 -3 7 5 5 7-3 -3 7 -8 3"/>
    </g>`;
  }
  if (kind === "star") {
    return `<g stroke="${INK}" stroke-width="1.8" stroke-linejoin="round">
      <path d="M120 101 l4 9 10 1 -8 7 2 10 -8-5 -9 5 3-10 -8-7 10-1 z" fill="#e6c36a"/>
    </g>`;
  }
  if (kind === "whistle") {
    return `<g stroke="${INK}" stroke-width="2">
      <path d="M46 40 h40 v8 h-40 z" fill="#f4efe4"/>
      <circle cx="70" cy="102" r="5" fill="#f4efe4"/>
      <rect x="74" y="99" width="12" height="6" rx="1" fill="#c6a36a"/>
    </g>`;
  }
  return "";
}

function arm(x1, y1, x2, y2, skin, wave) {
  const hand = wave ? `<circle cx="${x2}" cy="${y2 + 2}" r="7" fill="${skin}" stroke="${INK}" stroke-width="2.3"/>` : `<circle cx="${x2}" cy="${y2}" r="6.5" fill="${skin}" stroke="${INK}" stroke-width="2.3"/>`;
  const lines = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${skin}" stroke-width="7.5" stroke-linecap="round"/>
    ${hand}`;
  if (!wave) return lines;
  return `<g class="bot-arm-wave">${lines}</g>`;
}

function robotSvg(mood) {
  const metal = "#d7dee8";
  const screen = mood === "working" ? "#10241c" : mood === "error" ? "#2a1210" : "#14110e";
  const visorInk = "#f4efe4";
  const eyes = mood === "sleeping"
    ? `<path d="M50 66 h16" stroke="${visorInk}" stroke-width="2.6" stroke-linecap="round"/>
       <path d="M80 66 h16" stroke="${visorInk}" stroke-width="2.6" stroke-linecap="round"/>`
    : mood === "error"
      ? `<g class="bot-spiral"><path d="M50 64c0-4 8-4 8 1c0 6-12 6-12-1c0-8 16-8 16 1" fill="none" stroke="${visorInk}" stroke-width="2" stroke-linecap="round"/></g>
         <g class="bot-spiral"><path d="M80 64c0-4 8-4 8 1c0 6-12 6-12-1c0-8 16-8 16 1" fill="none" stroke="${visorInk}" stroke-width="2" stroke-linecap="round"/></g>`
      : `<g class="bot-eyes">
           <rect x="48" y="58" width="18" height="12" rx="2" fill="#b6ff6a" stroke="${INK}" stroke-width="2"/>
           <rect x="78" y="58" width="18" height="12" rx="2" fill="#b6ff6a" stroke="${INK}" stroke-width="2"/>
         </g>`;
  const laptop = mood === "sleeping"
    ? `<g class="bot-laptop" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round">
         <path d="M30 126 h80 l12 16 H18 z" fill="#c6a36a"/>
         <path d="M38 118 h64 v10 H38 z" fill="${metal}"/>
       </g>`
    : `<g class="bot-laptop" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round">
         <path d="M24 132 h102 l8 14 H16 z" fill="#c6a36a"/>
         <rect x="38" y="90" width="74" height="44" rx="4" fill="${metal}"/>
         <rect x="43" y="95" width="64" height="34" fill="${screen}"/>
         ${mood === "working"
           ? `<text class="bot-cursor" x="50" y="117" fill="#b6ff6a" font-size="14" font-family="IBM Plex Sans, sans-serif" font-weight="700">&gt;_</text>`
           : `<text x="68" y="119" fill="#f4efe4" font-size="18" font-family="IBM Plex Sans, sans-serif" font-weight="700">?</text>`}
       </g>`;
  return `<svg class="bot-svg" viewBox="0 0 150 172" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <ellipse cx="74" cy="164" rx="30" ry="5" fill="${INK}" opacity="0.16"/>
    <rect x="52" y="132" width="10" height="22" rx="3" fill="${metal}" stroke="${INK}" stroke-width="2.2"/>
    <rect x="86" y="132" width="10" height="22" rx="3" fill="${metal}" stroke="${INK}" stroke-width="2.2"/>
    <ellipse cx="57" cy="156" rx="9" ry="4.5" fill="${INK}"/>
    <ellipse cx="91" cy="156" rx="9" ry="4.5" fill="${INK}"/>
    <rect x="46" y="100" width="56" height="36" rx="8" fill="${metal}" stroke="${INK}" stroke-width="2.6"/>
    <line x1="48" y1="112" x2="30" y2="128" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
    <line x1="48" y1="112" x2="30" y2="128" stroke="${metal}" stroke-width="6" stroke-linecap="round"/>
    <line x1="100" y1="112" x2="118" y2="128" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
    <line x1="100" y1="112" x2="118" y2="128" stroke="${metal}" stroke-width="6" stroke-linecap="round"/>
    <line x1="74" y1="30" x2="74" y2="14" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="74" cy="12" r="4" fill="#c6a36a" stroke="${INK}" stroke-width="2"/>
    <rect x="38" y="30" width="72" height="54" rx="12" fill="${metal}" stroke="${INK}" stroke-width="2.6"/>
    <circle cx="40" cy="48" r="4" fill="#c6a36a" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="108" cy="48" r="4" fill="#c6a36a" stroke="${INK}" stroke-width="1.8"/>
    <rect x="46" y="52" width="56" height="22" rx="6" fill="#1c2430" stroke="${INK}" stroke-width="2"/>
    ${eyes}
    <path d="M58 78 h8 M70 78 h8 M82 78 h8" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
    ${laptop}
    ${marks(mood)}
  </svg>`;
}

export function figureSvg(name, mood) {
  const cast = look(name);
  if (cast.prop === "robot") return robotSvg(mood);
  const awake = mood === "working";
  const rightArm = awake
    ? arm(86, 108, 112, 74, cast.skin, true)
    : arm(88, 110, 104, 136, cast.skin, false);
  const hair = cast.prop === "cap" || cast.prop === "sunhat"
    ? ""
    : `<path d="M34 72 C30 24 102 20 106 74 C98 46 40 48 34 72 Z" fill="${cast.hair}"/>`;
  return `<svg class="bot-svg" viewBox="0 0 150 172" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <ellipse cx="70" cy="162" rx="32" ry="5.5" fill="${INK}" opacity="0.16"/>
    <line x1="54" y1="132" x2="52" y2="154" stroke="#24180f" stroke-width="9" stroke-linecap="round"/>
    <line x1="80" y1="132" x2="82" y2="154" stroke="#24180f" stroke-width="9" stroke-linecap="round"/>
    <ellipse cx="48" cy="156" rx="11" ry="5.5" fill="${INK}"/>
    <ellipse cx="88" cy="156" rx="11" ry="5.5" fill="${INK}"/>
    <path d="M42 98 q0-16 28-16 q28 0 28 16 v26 q0 16-28 16 q-28 0-28-16 z" fill="${cast.shirt}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    ${arm(46, 110, 28, 136, cast.skin, false)}
    ${rightArm}
    ${hair}
    <circle cx="66" cy="66" r="34" fill="${cast.skin}" stroke="${INK}" stroke-width="2.6"/>
    <ellipse cx="44" cy="76" rx="5.5" ry="3.2" fill="#e7a090" opacity="0.9"/>
    <ellipse cx="88" cy="76" rx="5.5" ry="3.2" fill="#e7a090" opacity="0.9"/>
    ${brows(mood)}
    ${eyes(mood)}
    ${mouth(mood)}
    ${prop(cast.prop, cast.skin)}
    ${marks(mood)}
  </svg>`;
}

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));
}

export function botCard(bot, index = 0, now = Date.now()) {
  const mood = bot?.status === "error" ? "error" : bot?.status === "working" ? "working" : "sleeping";
  const text = truncateText(bot?.text ?? "");
  const updatedAt = typeof bot?.updatedAt === "string" ? bot.updatedAt : "";
  const stamped = Number.isFinite(Date.parse(updatedAt));
  // A dated line stays until the 30-minute zzz rule. An undated neutral line stays.
  const showText = Boolean(text) && (!stamped || !isStale(updatedAt, now));
  const fresh = showText && stamped && isJustReported(updatedAt, now);
  const bubble = showText
    ? `<p class="bot-bubble${fresh ? " is-just-reported" : ""}">${esc(text)}</p>`
    : "";
  const quiet = mood === "sleeping" ? `<p class="sr-only">Sover</p>` : mood === "error" ? `<p class="sr-only">I vildrede</p>` : "";
  const ago = stamped
    ? `<p class="bot-ago"><time datetime="${esc(updatedAt)}">${esc(updatedLabel(updatedAt, now))}</time></p>`
    : `<p class="bot-ago">${esc(NO_REPORT_TEXT)}</p>`;
  return `<li class="bot-card is-${mood}${fresh ? " is-just-reported" : ""}" data-updated="${esc(updatedAt)}">
    <div class="bot-figure" style="--bob:${(index % 6) * 0.18}s">${figureSvg(bot?.name, mood)}</div>
    <div class="bot-copy">
      <h2 class="bot-name">${esc(bot?.name)}</h2>
      ${bubble}
      ${quiet}
      ${ago}
    </div>
  </li>`;
}

export function botList(bots, now = Date.now()) {
  return (bots ?? []).map((bot, index) => botCard(bot, index, now)).join("");
}
