/** Short, glanceable bin labels from messy kommune calendar names. */

const COLOR = [
  [/\bgrøn(?:ne)?\b/i, "Grøn"],
  [/\bgrå(?:e)?\b/i, "Grå"],
  [/\bblå(?:e)?\b/i, "Blå"],
  [/\bgul(?:e)?\b/i, "Gul"],
  [/\bsort(?:e)?\b/i, "Sort"],
];

function tidy(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function weekdayFromIso(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("da-DK", {
    weekday: "long",
    timeZone: "UTC",
  });
}

export function shortBinName(name) {
  const raw = tidy(name);
  if (!raw) return "";

  for (const [re, label] of COLOR) {
    if (re.test(raw) && (raw.length <= 22 || /beholder|spand|affald|dunk/i.test(raw))) {
      return label;
    }
  }

  let s = raw
    .replace(/^skelordning\s+/i, "")
    .replace(/\b\d+\s*l(?:iter)?\b/gi, "")
    .replace(/\b(dobbelt|enkelt|genbrugs)?beholder\b/gi, "")
    .replace(/,?\s*genbrugsplads,?\s*miljøøer\s*m\.?v\.?/gi, "")
    .replace(/\bmiljøøer\s*m\.?v\.?/gi, "")
    .replace(/\(\s*vis vejninger\s*\)/gi, "")
    .replace(/^\s*[-–,:.]\s*|\s*[-–,:.]\s*$/g, "")
    .replace(/\s*[-–]\s*/g, " · ")
    .replace(/\s+/g, " ")
    .trim();

  if (!s) {
    if (/genbrug/i.test(raw)) return "Genbrug";
    return raw;
  }

  s = s.replace(/^ekstra\s*·\s*/i, "Ekstra ");

  if (s.length > 28) {
    const parts = s.split(" · ").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 1) s = parts[parts.length - 1];
  }

  return s;
}

export function daWeekdayDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt.toLocaleDateString("da-DK", { weekday: "long", timeZone: "UTC" });
  const dayMonth = dt.toLocaleDateString("da-DK", { day: "numeric", month: "long", timeZone: "UTC" });
  return `${weekday} ${dayMonth}`;
}

export function daCompactDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("da-DK", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function pickupNexts(pickups) {
  return (pickups ?? [])
    .map((p) => {
      const dates = [...new Set((p.dates ?? []).filter(Boolean))].sort();
      const date = dates[0] ?? null;
      if (!date) return null;
      return {
        name: p.name,
        label: shortBinName(p.name),
        date,
        weekday: p.weekday || weekdayFromIso(date),
        more: dates.slice(1, 3),
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.date < b.date) return -1;
      if (a.date > b.date) return 1;
      return a.label.localeCompare(b.label, "da");
    });
}

export function joinDa(names) {
  const uniq = [...new Set((names ?? []).filter(Boolean))];
  if (uniq.length <= 1) return uniq[0] ?? "";
  if (uniq.length === 2) return `${uniq[0]} og ${uniq[1]}`;
  return `${uniq.slice(0, -1).join(", ")} og ${uniq[uniq.length - 1]}`;
}

function tomorrowIso(today) {
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

function whenWord(date, today) {
  if (!date || !today) return null;
  if (date === today) return "i dag";
  if (date === tomorrowIso(today)) return "i morgen";
  return null;
}

function asRows(nextsOrDate) {
  if (!nextsOrDate) return [];
  if (Array.isArray(nextsOrDate)) return nextsOrDate;
  if (typeof nextsOrDate === "string") return [{ date: nextsOrDate }];
  return [nextsOrDate];
}

/** One-liner for today/tomorrow pickups. Accepts a date string or named nexts. */
export function skraldTip(nextsOrDate, today) {
  if (!nextsOrDate || !today) return null;
  const soon = asRows(nextsOrDate)
    .map((row) => ({
      when: whenWord(row.date, today),
      label: row.label || (row.name ? shortBinName(row.name) : "") || "Skrald",
    }))
    .filter((row) => row.when);

  if (!soon.length) return null;

  const todayNames = [];
  const tomorrowNames = [];
  for (const row of soon) {
    const bucket = row.when === "i dag" ? todayNames : tomorrowNames;
    if (!bucket.includes(row.label)) bucket.push(row.label);
  }

  const named = (names) => names.length && !names.every((n) => n === "Skrald");

  if (todayNames.length && tomorrowNames.length) {
    const left = named(todayNames) ? `${joinDa(todayNames)} i dag` : "Skrald i dag";
    const right = named(tomorrowNames) ? `${joinDa(tomorrowNames)} i morgen` : "skrald i morgen";
    return { id: "skrald", text: `${left} · ${right}` };
  }

  if (todayNames.length) {
    return {
      id: "skrald",
      text: named(todayNames)
        ? `${joinDa(todayNames)} tømmes i dag`
        : "Skrald i dag — sæt standeren ud",
    };
  }

  return {
    id: "skrald",
    text: named(tomorrowNames)
      ? `${joinDa(tomorrowNames)} tømmes i morgen — sæt standeren ud`
      : "Skrald i morgen — sæt standeren ud",
  };
}

function addDaysIso(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function daCompactWeekday(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt
    .toLocaleDateString("da-DK", { weekday: "short", timeZone: "UTC" })
    .replace(".", "");
  const dayMonth = dt.toLocaleDateString("da-DK", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${weekday} ${dayMonth}`;
}

/** Bins emptied in the next ~7 days, one row per spand/date. */
export function weekBins(pickupsOrNexts, today, days = 7) {
  if (!pickupsOrNexts || !today) return [];
  const end = addDaysIso(today, days);
  const rows = [];
  const seen = new Set();
  const push = (label, date) => {
    if (!date || date < today || date > end) return;
    const name = label || "Skrald";
    const key = `${name}|${date}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({
      label: name,
      date,
      when: whenWord(date, today) || daCompactWeekday(date),
    });
  };

    const list = Array.isArray(pickupsOrNexts) ? pickupsOrNexts : [pickupsOrNexts];
    for (const item of list) {
      if (!item) continue;
      if (typeof item === "string") {
        push("Skrald", item);
        continue;
      }
      const label = item.label || (item.name ? shortBinName(item.name) : "") || "Skrald";
      if (Array.isArray(item.dates) && item.dates.length) {
        for (const date of item.dates) push(label, date);
        continue;
      }
      push(label, item.date);
      for (const extra of item.more ?? []) push(label, extra);
    }

  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label, "da"));
}
