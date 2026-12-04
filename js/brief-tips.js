export function formatKl(timeDk) {
  const hh = String(timeDk ?? "").slice(11, 13);
  const mm = String(timeDk ?? "").slice(14, 16);
  if (!hh) return "kl. —";
  if (!mm || mm === "00") return `kl. ${hh}`;
  return `kl. ${hh}:${mm}`;
}

export function formatKlRange(start, end) {
  const a = formatKl(start).replace("kl. ", "");
  const b = formatKl(end).replace("kl. ", "");
  if (a === b) return `kl. ${a}`;
  return `kl. ${a}–${b}`;
}

/** Prefix for a clock that sits after midnight in a 24h window. */
export function dayCue(timeDk, stamp) {
  const day = String(timeDk).slice(0, 10);
  const today = String(stamp).slice(0, 10);
  if (!day || day === today) return "";
  const hour = Number(String(timeDk).slice(11, 13));
  const tomorrow = addHoursStamp(stamp, 24).slice(0, 10);
  if (day === tomorrow && Number.isFinite(hour) && hour < 6) return "i nat ";
  if (day === tomorrow) return "i morgen ";
  return "";
}

export function formatWhenKl(timeDk, stamp) {
  return `${dayCue(timeDk, stamp)}${formatKl(timeDk)}`;
}

export function formatWhenKlRange(start, end, stamp) {
  return `${dayCue(start, stamp)}${formatKlRange(start, end)}`;
}

/** Treat Copenhagen wall stamps as naive clock arithmetic (DST-safe enough for 24h). */
export function addHoursStamp(stamp, hours) {
  const [date, time = "00:00:00"] = String(stamp).split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm || 0));
  dt.setUTCHours(dt.getUTCHours() + hours);
  return dt.toISOString().slice(0, 19).replace("Z", "");
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function windowEndStamp(win) {
  if (!win?.start) return win?.end ?? "";
  const hour = win.endHour;
  if (hour == null) return addHoursStamp(win.end || win.start, 1);
  if (hour >= 24) return addHoursStamp(`${win.start.slice(0, 10)}T00:00:00`, 24);
  return `${win.start.slice(0, 11)}${pad2(hour)}:00`;
}

export function cheapChargeWindows(el, stamp, horizonHours = 24) {
  const horizon = addHoursStamp(stamp, horizonHours);
  const from = stamp.slice(0, 13);
  return (el?.windows ?? []).filter(
    (w) => w.band === "billig" && w.start && w.start < horizon && (w.len ?? 0) >= 2 && windowEndStamp(w).slice(0, 13) > from,
  );
}

/** EV charge cue when DK1 has a clear cheap window in the next ~24h. */
export function evTip(el, stamp) {
  if (!el || el.error) return null;
  const wins = cheapChargeWindows(el, stamp, 24);
  const from = stamp.slice(0, 13);
  const current = wins.find((w) => w.start.slice(0, 13) <= from);
  if (el.current?.band === "billig" && current) {
    return {
      id: "ev",
      text: `Oplad nu — elperioden er lav til kl. ${pad2(current.endHour)}`,
    };
  }
  if (el.current?.band === "billig") {
    return { id: "ev", text: "Oplad nu — elperioden er lav" };
  }
  const upcoming = wins.find((w) => w.start.slice(0, 13) >= from);
  if (upcoming) {
    return {
      id: "ev",
      text: `Oplad ${formatWhenKlRange(upcoming.start, windowEndStamp(upcoming), stamp)} — elperioden er lav`,
    };
  }
  return null;
}

const TANK_WEEK_PCT = 0.8;

/** Tank-nu vs vent from the EU bulletin week-to-week move. */
export function tankCue(year) {
  const p95 = year?.p95 ?? [];
  if (p95.length < 2) return null;
  const last = p95[p95.length - 1];
  const prev = p95[p95.length - 2];
  if (!(last?.kr > 0) || !(prev?.kr > 0)) return null;
  const weekPct = ((last.kr - prev.kr) / prev.kr) * 100;
  if (weekPct <= -TANK_WEEK_PCT) {
    return { kind: "now", text: "Tank nu — 95 er faldet den seneste uge." };
  }
  if (weekPct >= TANK_WEEK_PCT) {
    return { kind: "wait", text: "Vent — 95 er steget den seneste uge." };
  }
  const month = p95[Math.max(0, p95.length - 5)];
  if (month?.kr > 0) {
    const monthPct = ((last.kr - month.kr) / month.kr) * 100;
    if (monthPct <= -2) return { kind: "now", text: "Tank nu — 95 er faldet de seneste uger." };
    if (monthPct >= 2) return { kind: "wait", text: "Vent — 95 er steget de seneste uger." };
  }
  return { kind: "ok", text: "95 ligger stille — tank når du skal." };
}
