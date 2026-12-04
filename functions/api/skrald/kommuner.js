import { json } from "../../_shared/format.js";
import { kommuner } from "../../_shared/skrald.js";

export async function onRequestGet({ env } = {}) {
  const rows = kommuner.map(({ id, name, kind }) => ({ id, name, kind }));
  // HOME_KOMMUNE (a kommune id such as "horsens") preselects the household's kommune.
  const home = rows.some((k) => k.id === env?.HOME_KOMMUNE) ? env.HOME_KOMMUNE : "";
  return json(
    { kommuner: rows, home },
    200,
    { "cache-control": "public, max-age=3600" },
  );
}
