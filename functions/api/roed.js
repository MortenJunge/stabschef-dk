import { copenhagenDate, json } from "../_shared/format.js";
import { upcomingCelebrations } from "../_shared/red-days.js";

export async function onRequestGet() {
  const today = copenhagenDate();
  const upcoming = upcomingCelebrations(today);
  return json({
    today,
    upcoming,
  });
}
