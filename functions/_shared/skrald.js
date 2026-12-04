import { copenhagenDate } from "./format.js";
import { findKommune, kommuner } from "./skrald-kommuner.js";

export { findKommune, kommuner };

const BROWSER_HEADERS = {
  Accept: "application/json, text/html;q=0.8",
  "User-Agent": "Mozilla/5.0 (compatible; Stabschef/1.0; +https://stabschef.dk/)",
};

/** Published Mit Affald / Affaldsportal client id used by the public GH API. */
const AFFALDSPORTAL_CLIENT = "479D40F4-B3E1-4038-9130-76453188C74C";

const DA_MONTHS = {
  januar: 1,
  februar: 2,
  marts: 3,
  april: 4,
  maj: 5,
  juni: 6,
  juli: 7,
  august: 8,
  september: 9,
  oktober: 10,
  november: 11,
  december: 12,
};

const memoryCache = new Map();

export function cachedGet(key) {
  const hit = memoryCache.get(key);
  if (!hit) return undefined;
  if (hit.exp <= Date.now()) {
    memoryCache.delete(key);
    return undefined;
  }
  return hit.value;
}

export function cachedSet(key, value, ttlMs) {
  memoryCache.set(key, { value, exp: Date.now() + ttlMs });
  return value;
}

async function cached(key, ttlMs, fn) {
  const hit = cachedGet(key);
  if (hit !== undefined) return hit;
  return cachedSet(key, await fn(), ttlMs);
}

function timeoutSignal() {
  return AbortSignal.timeout(12_000);
}

async function readBody(res) {
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("latin1").decode(bytes);
  }
}

async function request(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    signal: opts.signal ?? timeoutSignal(),
    headers: { ...BROWSER_HEADERS, ...opts.headers },
  });
  const text = await readBody(res);
  if (!res.ok) throw new Error(`http ${res.status}`);
  return text;
}

async function getJson(url, opts = {}) {
  const text = await request(url, opts);
  return JSON.parse(text);
}

async function postJson(url, body, opts = {}) {
  return getJson(url, {
    ...opts,
    method: "POST",
    headers: { "Content-Type": "application/json", ...opts.headers },
    body: JSON.stringify(body),
  });
}

export function decodeHtml(html) {
  return html
    .replaceAll("&#248;", "ø")
    .replaceAll("&oslash;", "ø")
    .replaceAll("&Oslash;", "Ø")
    .replaceAll("&#229;", "å")
    .replaceAll("&aring;", "å")
    .replaceAll("&#230;", "æ")
    .replaceAll("&nbsp;", " ");
}

export function stripTags(html) {
  return decodeHtml(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function compactName(materiel) {
  return materiel
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\(\s*Vis vejninger\s*\)/gi, "")
    .trim();
}

export function weekdayFromIso(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("da-DK", {
    weekday: "long",
    timeZone: "UTC",
  });
}

export function parseDayMonthList(raw, today = new Date()) {
  const year = today.getFullYear();
  const out = [];
  for (const part of raw.split(",")) {
    const m = part.trim().match(/^(\d{1,2})-(\d{1,2})$/);
    if (!m) continue;
    const day = Number(m[1]);
    const month = Number(m[2]);
    let dt = new Date(Date.UTC(year, month - 1, day));
    const todayUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
    if (dt < todayUtc) {
      dt = new Date(Date.UTC(year + 1, month - 1, day));
    }
    out.push(dt.toISOString().slice(0, 10));
  }
  return out.sort();
}

export function parseDaLongDate(raw) {
  const m = String(raw)
    .trim()
    .toLowerCase()
    .match(/(\d{1,2})\.\s*([a-zæøå]+)\s+(\d{4})/i);
  if (!m) return null;
  const month = DA_MONTHS[m[2]];
  if (!month) return null;
  return `${m[3]}-${String(month).padStart(2, "0")}-${String(Number(m[1])).padStart(2, "0")}`;
}

export function parseDdMmYyyy(raw) {
  const m = String(raw).trim().match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export function isoFromUnix(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n * 1000).toISOString().slice(0, 10);
}

export function toIsoDate(value) {
  if (!value) return null;
  if (typeof value === "number") return isoFromUnix(value);
  const s = String(value).trim();
  if (/^\d{10,}$/.test(s)) return isoFromUnix(s);
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  return parseDdMmYyyy(s) ?? parseDaLongDate(s);
}

export function futureDates(dates, today = copenhagenDate()) {
  return [...new Set(dates.filter(Boolean))]
    .filter((d) => d >= today)
    .sort();
}

export function groupPickups(items, today = copenhagenDate()) {
  const byName = new Map();
  for (const item of items) {
    const name = compactName(item.name ?? "");
    const date = toIsoDate(item.date);
    if (!name || !date || date < today) continue;
    const cur = byName.get(name) ?? { name, weekday: item.weekday || weekdayFromIso(date), dates: [] };
    if (!cur.dates.includes(date)) cur.dates.push(date);
    byName.set(name, cur);
  }
  return [...byName.values()].map((p) => ({
    ...p,
    dates: p.dates.sort(),
    weekday: p.weekday || weekdayFromIso(p.dates[0]),
  }));
}

export function nextIsoDate(dates) {
  return dates[0] ?? null;
}

export function splitStreetNumber(query) {
  const q = query.trim();
  const m = q.match(/^(.+?)\s+(\d+\s*[A-Za-zÆØÅæøå]?)(?:\s*,\s*(\d{4}).*)?$/u);
  if (!m) return { street: q, number: "", zip: "" };
  return { street: m[1].trim(), number: m[2].replace(/\s+/g, ""), zip: m[3] ?? "" };
}

function parseTablePickups(html) {
  const pickups = [];
  const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
  for (const row of rows) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => stripTags(m[1]));
    if (cells.length < 4) continue;
    const name = compactName(cells[0]);
    const weekday = cells[2] ?? "";
    const dates = parseDayMonthList(cells[3] ?? "");
    if (!name || !dates.length) continue;
    pickups.push({ name, weekday, dates });
  }
  return pickups;
}

export function parseTomningHtml(html) {
  const decoded = decodeHtml(html);
  const fromTable = parseTablePickups(decoded);
  if (fromTable.length) return fromTable;

  const blocks = decoded.split(/<strong>\s*Materiel\s*<\/strong>\s*:/i).slice(1);
  const pickups = [];

  for (const block of blocks) {
    const nameMatch = block.match(/^([^<]+)/);
    const weekdayMatch = block.match(/Ugedag\s*:\s*([^<]*)/i);
    const datesMatch = block.match(/Kommende tømninger\s*:\s*([^<]*)/i);
    const name = compactName(nameMatch?.[1] ?? "");
    const datesRaw = (datesMatch?.[1] ?? "").trim();
    if (!name || !datesRaw) continue;
    const dates = parseDayMonthList(datesRaw);
    if (!dates.length) continue;
    pickups.push({
      name,
      weekday: (weekdayMatch?.[1] ?? "").trim(),
      dates,
    });
  }

  return pickups;
}

export function parseKkHtml(html, today = copenhagenDate()) {
  const blocks = html.split(/<div[^>]*class="[^"]*calendar-waste-date[^"]*"/i).slice(1);
  const items = [];
  for (const block of blocks) {
    const dateMatch = block.match(/<div class="date">\s*([^<]+)/i);
    const iso = parseDaLongDate(dateMatch?.[1] ?? "");
    if (!iso) continue;
    const names = [...block.matchAll(/<h3>\s*([^<]+?)\s*<\/h3>/gi)].map((m) => compactName(m[1]));
    for (const name of names) {
      if (name) items.push({ name, date: iso });
    }
  }
  return groupPickups(items, today);
}

export function parseRenoDjursHtml(html, today = copenhagenDate()) {
  const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
  const items = [];
  for (const row of rows) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => stripTags(m[1]));
    if (cells.length < 5) continue;
    const name = cells[1];
    const iso = parseDdMmYyyy(cells[4]);
    if (name && iso) items.push({ name, date: iso });
  }
  return groupPickups(items, today);
}

async function kommuneZips(code) {
  return cached(`zips:${code}`, 24 * 60 * 60 * 1000, async () => {
    const padded = String(code).padStart(4, "0");
    const rows = await getJson(`https://api.dataforsyningen.dk/postnumre?kommunekode=${padded}`);
    return new Set((rows ?? []).map((r) => String(r.nr)));
  });
}

function zipFromLabel(label) {
  const m = String(label).match(/\b(\d{4})\b/);
  return m?.[1] ?? "";
}

async function filterByKommuneZip(rows, code, labelOf) {
  try {
    const zips = await kommuneZips(code);
    const kept = rows.filter((row) => {
      const zip = zipFromLabel(labelOf(row));
      return !zip || zips.has(zip);
    });
    return kept.length ? kept : rows;
  } catch {
    return rows;
  }
}

const adapters = {
  "renomatic-ib": {
    async search(_k, query) {
      const rows = await postJson("https://skrald.ikast-brande.dk/Adresse/Typeahead", {
        query: query.trim(),
        limit: 12,
      });
      return rows
        .filter((r) => r.Beliggenhed && !/^\S+ \(\d{4}\)$/.test(r.Beliggenhed.trim()))
        .slice(0, 12)
        .map((r) => ({ id: String(r.AdresseId), label: r.Beliggenhed }));
    },
    async pickups(_k, addressId) {
      const url = `https://skrald.ikast-brande.dk/Tomningsinfo?AdresseId=${encodeURIComponent(addressId)}&siteType=R&kom=756`;
      return parseTomningHtml(await request(url));
    },
  },

  perfectwaste: {
    async search(k, query) {
      const page = await postJson(
        "https://europe-west3-perfect-waste.cloudfunctions.net/searchExternalAddresses",
        { data: { query: query.trim(), municipality: k.code, page: 1, onlyManual: false } },
      );
      return (page.result ?? []).slice(0, 12).map((r) => ({
        id: String(r.addressID),
        label: r.displayName,
      }));
    },
    async pickups(k, addressId) {
      await postJson("https://europe-west3-perfect-waste.cloudfunctions.net/fetchAddressAndSaveToDb", {
        data: { addressID: addressId, municipality: k.code, caretakerCode: null, isCaretaker: null },
      });
      const data = await postJson(
        "https://europe-west3-perfect-waste.cloudfunctions.net/getAddressCollections",
        { data: { addressID: addressId, municipality: k.code } },
      );
      const items = [];
      for (const row of data.result ?? []) {
        for (const frac of row.fractions ?? []) {
          items.push({ name: frac.fractionName, date: row.date });
        }
      }
      return groupPickups(items);
    },
  },

  affaldonline: {
    headers(k) {
      return {
        "X-Client-Provider": k.client,
        "X-Client-Type": "Kunde app",
        "X-Client-Version": "22",
      };
    },
    async search(k, query) {
      const page = await getJson(
        `https://www.affaldonline.dk/api/address/search?q=${encodeURIComponent(query.trim())}&page=1`,
        { headers: this.headers(k) },
      );
      return (page.results ?? []).slice(0, 12).map((r) => ({
        id: String(r.addressId),
        label: r.displayName,
      }));
    },
    async pickups(k, addressId) {
      const data = await getJson(
        `https://www.affaldonline.dk/api/address/collections?groupBy=date&addressId=${encodeURIComponent(addressId)}`,
        { headers: this.headers(k) },
      );
      const items = [];
      for (const row of data ?? []) {
        for (const col of row.collections ?? []) {
          const names = new Set(
            (col.containers ?? []).map((c) => c.description).filter(Boolean),
          );
          if (!names.size && col.fraction?.name) names.add(col.fraction.name);
          for (const name of names) items.push({ name, date: row.date });
        }
      }
      return groupPickups(items);
    },
  },

  openexp: {
    async search(k, query) {
      const url = `${k.host}search/address/${encodeURIComponent(query.trim())}/limit/40`;
      const data = await getJson(url);
      let rows = data.results ?? [];
      if (k.code) rows = await filterByKommuneZip(rows, k.code, (r) => r.displayName);
      return rows.slice(0, 12).map((r) => ({
        id: String(r.addressId),
        label: r.displayName,
      }));
    },
    async pickups(k, addressId) {
      const data = await getJson(`${k.host}address/${encodeURIComponent(addressId)}/collections`);
      const items = [];
      for (const col of data.collections ?? []) {
        const name = col.fraction?.name;
        for (const date of col.dates ?? []) items.push({ name, date });
      }
      return groupPickups(items);
    },
  },

  openexplive: {
    async search(k, query) {
      const url = `https://live.affaldsapi.dk/address/v1/search/${k.mid}/${encodeURIComponent(query.trim())}/40`;
      const rows = await getJson(url, { headers: { "X-Auth-Token": k.token } });
      return (rows ?? []).slice(0, 12).map((r) => ({
        id: String(r.id),
        label: r.name,
      }));
    },
    async pickups(k, addressId) {
      const url = `https://live.affaldsapi.dk/arrangements/v1/collections/calendar/${k.mid}/${encodeURIComponent(addressId)}`;
      const data = await getJson(url, { headers: { "X-Auth-Token": k.token } });
      const items = [];
      for (const row of data ?? []) {
        const name = row.fraction?.name;
        for (const d of row.upcoming_dates ?? []) items.push({ name, date: d.date });
      }
      return groupPickups(items);
    },
  },

  affaldsportal: {
    async search(k, query) {
      const { street, number, zip } = splitStreetNumber(query);
      const roads = await getJson(
        `https://servicesgh.renoweb.dk/v1_13/GetJSONRoad.aspx?${new URLSearchParams({
          apikey: AFFALDSPORTAL_CLIENT,
          municipalitycode: String(k.code),
          roadname: street,
        })}`,
      );
      let roadList = roads.list ?? [];
      if (zip) {
        const zipped = roadList.filter((r) => String(r.name).includes(zip));
        if (zipped.length) roadList = zipped;
      }
      if (!roadList.length) return [];
      const params = new URLSearchParams({
        apikey: AFFALDSPORTAL_CLIENT,
        municipalitycode: String(k.code),
        roadid: String(roadList[0].id),
      });
      if (number) params.set("streetBuildingIdentifier", number);
      const addrs = await getJson(
        `https://servicesgh.renoweb.dk/v1_13/GetJSONAdress.aspx?${params}`,
      );
      return (addrs.list ?? []).slice(0, 12).map((r) => ({
        id: String(r.id),
        label: r.presentationString,
      }));
    },
    async pickups(k, addressId) {
      const data = await getJson(
        `https://servicesgh.renoweb.dk/v1_13/GetJSONContainerList.aspx?${new URLSearchParams({
          apikey: AFFALDSPORTAL_CLIENT,
          municipalitycode: String(k.code),
          adressId: addressId,
          fullinfo: "0",
          supportsSharedEquipment: "0",
        })}`,
      );
      const items = [];
      for (const row of data.list ?? []) {
        const date = isoFromUnix(row.nextpickupdatetimestamp) ?? toIsoDate(row.nextpickupdate);
        if (!date) continue;
        items.push({ name: row.name, date });
      }
      return groupPickups(items);
    },
  },

  renodjurs: {
    async search(k, query) {
      const data = await postJson("https://minside.renodjurs.dk/Default.aspx/GetAddress", {
        address: `${query.trim()}*`,
      });
      let rows = data.d ?? [];
      if (k.code) rows = await filterByKommuneZip(rows, k.code, (r) => r.label);
      return rows.slice(0, 12).map((r) => ({ id: String(r.value), label: r.label }));
    },
    async pickups(_k, addressId) {
      const html = await request(
        `https://minside.renodjurs.dk/Ordninger.aspx?id=${encodeURIComponent(addressId)}`,
      );
      return parseRenoDjursHtml(html);
    },
  },

  renosyd: {
    async search(k, query) {
      const rows = await getJson(
        `https://api.dataforsyningen.dk/adresser?${new URLSearchParams({
          kommunekode: String(k.code).padStart(4, "0"),
          q: query.trim(),
          per_side: "12",
        })}`,
      );
      return (rows ?? [])
        .filter((r) => r.kvhx)
        .map((r) => ({
          id: r.kvhx,
          label: r.adressebetegnelse ?? r.betegnelse,
        }));
    },
    async pickups(_k, addressId) {
      const stands = await getJson(
        `https://skoda-selvbetjeningsapi.renosyd.dk/api/v1/adresser/${encodeURIComponent(addressId)}/standpladser`,
      );
      const nummer = stands?.[0]?.nummer;
      if (!nummer) return [];
      const cal = await getJson(
        `https://skoda-selvbetjeningsapi.renosyd.dk/api/v1/toemmekalender?nummer=${encodeURIComponent(nummer)}`,
      );
      const items = [];
      for (const row of cal?.[0]?.planlagtetømninger ?? []) {
        for (const name of row.fraktioner ?? []) items.push({ name, date: row.dato });
      }
      return groupPickups(items);
    },
  },

  kk: {
    async search(_k, query) {
      const q = /\d/.test(query) ? `${query.trim()} ` : query.trim();
      const body = new URLSearchParams({ searchQuery: q });
      const data = await getJson("https://datascience.kk.dk/affaldkbh/adresse/address", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      return (data.addresses ?? [])
        .filter((r) => r.id)
        .slice(0, 12)
        .map((r) => {
          const bits = [r.searchQuery || `${r.streetName ?? ""} ${r.number ?? ""}`.trim()];
          if (r.postalCode) bits.push(`${r.postalCode} ${r.city ?? ""}`.trim());
          return { id: String(r.id), label: bits.filter(Boolean).join(", ") };
        });
    },
    async pickups(_k, addressId) {
      const html = await request(
        `https://affald.kk.dk/din-kalender?address_id=${encodeURIComponent(addressId)}`,
      );
      return parseKkHtml(html);
    },
  },
};

export async function searchAddresses(kommuneId, query) {
  const k = findKommune(kommuneId);
  const adapter = k ? adapters[k.kind] : null;
  if (!adapter) return null;
  const q = query.trim();
  const key = `adr:${k.id}:${q.toLowerCase()}`;
  return cached(key, 5 * 60 * 1000, () => adapter.search(k, q));
}

export async function getPickups(kommuneId, addressId) {
  const k = findKommune(kommuneId);
  const adapter = k ? adapters[k.kind] : null;
  if (!adapter) return null;
  const key = `tom:${k.id}:${addressId}`;
  return cached(key, 6 * 60 * 60 * 1000, () => adapter.pickups(k, addressId));
}

function fold(line) {
  const chunks = [];
  let rest = line;
  while (rest.length > 74) {
    chunks.push(rest.slice(0, 74));
    rest = " " + rest.slice(74);
  }
  chunks.push(rest);
  return chunks.join("\r\n");
}

function ymd(iso) {
  return iso.replaceAll("-", "");
}

function addDay(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return dt.toISOString().slice(0, 10);
}

export function pickupsToIcs(pickups, kommune) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Stabschef//Vagten Skrald//DA",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Skrald · Stabschef",
  ];

  for (const pickup of pickups) {
    for (const date of pickup.dates) {
      const uid = `${date}-${pickup.name}`.replace(/[^A-Za-z0-9-]/g, "").slice(0, 60);
      lines.push(
        "BEGIN:VEVENT",
        `UID:${uid}@stabschef.dk`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${ymd(date)}`,
        `DTEND;VALUE=DATE:${ymd(addDay(date))}`,
        fold(`SUMMARY:Skrald · ${pickup.name}`),
        fold(
          `DESCRIPTION:Tømning i ${kommune}. Stabschef Vagten henter datoerne fra kommunens kalender.`,
        ),
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
      );
    }
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export function googleTemplateUrl(summary, isoDate) {
  const start = isoDate.replaceAll("-", "");
  const end = addDay(isoDate).replaceAll("-", "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Skrald · ${summary}`,
    dates: `${start}/${end}`,
    details: "Fra Stabschef Vagten",
    ctz: "Europe/Copenhagen",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function daLongDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("da-DK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}
