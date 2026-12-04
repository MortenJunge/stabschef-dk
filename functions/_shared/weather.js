/** Open-Meteo WMO weather codes → Danish sky word + a simple icon key. */
export const WMO = {
  0: { sky: "Klart", icon: "clear" },
  1: { sky: "Næsten klart", icon: "almost" },
  2: { sky: "Let skyet", icon: "partly" },
  3: { sky: "Overskyet", icon: "cloud" },
  45: { sky: "Tåge", icon: "fog" },
  48: { sky: "Tåge", icon: "fog" },
  51: { sky: "Støvregn", icon: "drizzle" },
  53: { sky: "Støvregn", icon: "drizzle" },
  55: { sky: "Støvregn", icon: "drizzle" },
  56: { sky: "Støvregn", icon: "drizzle" },
  57: { sky: "Støvregn", icon: "drizzle" },
  61: { sky: "Regn", icon: "rain" },
  63: { sky: "Regn", icon: "rain" },
  65: { sky: "Kraftig regn", icon: "rain" },
  66: { sky: "Regn", icon: "rain" },
  67: { sky: "Regn", icon: "rain" },
  71: { sky: "Sne", icon: "snow" },
  73: { sky: "Sne", icon: "snow" },
  75: { sky: "Sne", icon: "snow" },
  77: { sky: "Sne", icon: "snow" },
  80: { sky: "Byger", icon: "showers" },
  81: { sky: "Byger", icon: "showers" },
  82: { sky: "Kraftige byger", icon: "showers" },
  85: { sky: "Snebyger", icon: "snow" },
  86: { sky: "Snebyger", icon: "snow" },
  95: { sky: "Torden", icon: "thunder" },
  96: { sky: "Torden", icon: "thunder" },
  99: { sky: "Torden", icon: "thunder" },
};

export function wmoMeta(code) {
  return WMO[code] ?? { sky: "Vejr", icon: "cloud" };
}

export function danishDayLabel(iso, index) {
  if (index === 0) return "I dag";
  if (index === 1) return "I morgen";
  const [y, m, d] = String(iso).split("-").map(Number);
  const raw = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("da-DK", {
    weekday: "long",
    timeZone: "UTC",
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/** i dag + the next two days from an Open-Meteo `daily` block. */
export function shapeDailyForecast(daily, limit = 3) {
  const dates = daily?.time ?? [];
  const days = [];
  for (let i = 0; i < Math.min(limit, dates.length); i++) {
    const { sky, icon } = wmoMeta(daily.weather_code?.[i]);
    days.push({
      iso: dates[i],
      label: danishDayLabel(dates[i], i),
      highC: daily.temperature_2m_max?.[i] ?? null,
      lowC: daily.temperature_2m_min?.[i] ?? null,
      precipMm: daily.precipitation_sum?.[i] ?? 0,
      precipChance: daily.precipitation_probability_max?.[i] ?? 0,
      windKmh: daily.wind_speed_10m_max?.[i] ?? null,
      sky,
      icon,
    });
  }
  return days;
}
