import test from "node:test";
import assert from "node:assert/strict";
import {
  classifySport,
  cleanChannelName,
  displayTitle,
  isNflRedZone,
  enrichVagueSuperliga,
  fixtureKey,
  fixturesFromAllenteCopy,
  fixturesFromEspnScoreboard,
  fixturesFromFotmobLeague,
  isDanishChannel,
  isPlausibleSuperligaHour,
  isSuperligaMatch,
  isVagueSuperligaTitle,
  mergeEventLists,
  mergeFixtures,
  mergeMissingEvents,
  pickBroadcasts,
  platformFor,
} from "../functions/_shared/sporten.js";
import { eventsFromAllenteDay, eventsFromTvtidDay, eventsFromTv2Sendeplan } from "../functions/api/sporten.js";

test("cleanChannelName strips Allente suffixes", () => {
  assert.equal(cleanChannelName("TV3+ HD (D) (T)"), "TV3+");
  assert.equal(cleanChannelName("TV 2 Sport X HD (D) (T)"), "TV 2 Sport X");
  assert.equal(cleanChannelName("DR1 HD (T)"), "DR1");
  assert.equal(cleanChannelName("Viaplay Sport News HD (D) (T)"), "Viaplay Sport News");
});

test("isDanishChannel keeps DK sports channels", () => {
  assert.equal(isDanishChannel("TV3+ HD (D) (T)"), true);
  assert.equal(isDanishChannel("TV 2 Sport"), true);
  assert.equal(isDanishChannel("Eurosport 1 HD (D) (T)"), true);
  assert.equal(isDanishChannel("RTL"), false);
  assert.equal(isDanishChannel("TV3 Norge"), false);
  assert.equal(isDanishChannel("V sport live 1 (T)"), false);
});

test("classifySport maps titles and skips talk/noise", () => {
  assert.equal(classifySport("Formel 1: Italiens Grand Prix - Kvalifikation"), "formel1");
  assert.equal(classifySport("F1 Qualification Studio"), "formel1");
  assert.equal(classifySport("3F Superliga: Brøndby IF - Randers FC"), "superliga");
  assert.equal(classifySport("3F Superliga: Sønderjyske-AC Horsens"), "superliga");
  assert.equal(
    classifySport("3F Superliga", "SønderjyskE Fodbold møder AC Horsens  i 3F Superliga."),
    "superliga",
  );
  assert.equal(classifySport("Superliga Studiet"), null);
  assert.equal(classifySport("Superliga Studie"), null);
  assert.equal(classifySport("3F Superliga"), "superliga");
  assert.equal(classifySport("3F Superliga: Før Sønderjyske-AC Horsens"), null);
  assert.equal(classifySport("3F Superliga: Efter Odense Boldklub-F.C. København"), null);
  assert.equal(classifySport("3F Superliga: Højdepunkter"), null);
  assert.equal(classifySport("NFL: Seattle Seahawks-New England Patriots"), "nfl");
  assert.equal(classifySport("Watt the F1!?"), null);
  assert.equal(classifySport("SuperligaTilsynet"), null);
  assert.equal(classifySport("Amerikansk fodbold: Hard Knocks"), null);
  assert.equal(classifySport("Onside"), null);
  assert.equal(classifySport("Lucky!"), null);
  assert.equal(classifySport("Sunday Night Football"), "nfl");
  assert.equal(classifySport("NFL Redzone"), "nfl");
  assert.equal(classifySport("NFL Red Zone"), "nfl");
  assert.equal(classifySport("Redzone"), "nfl");
  assert.equal(classifySport("Red Zone"), "nfl");
  assert.equal(classifySport("Amerikansk fodbold: NFL Redzone"), "nfl");
  assert.equal(classifySport("NFL", "NFL Red Zone — alle søndagens kampe"), "nfl");
  assert.equal(isNflRedZone("Hard Knocks"), false);
  assert.equal(classifySport("Sejlsport: SailGP"), null);
});

test("displayTitle prefers matchup and race names", () => {
  assert.equal(
    displayTitle("Formel 1: Italiens Grand Prix - Kvalifikation"),
    "Italiens Grand Prix · Kvalifikation",
  );
  assert.equal(displayTitle("3F Superliga: Brøndby IF - Randers FC"), "Brøndby IF · Randers FC");
  assert.equal(
    displayTitle("3F Superliga", "SønderjyskE Fodbold møder AC Horsens  i 3F Superliga."),
    "SønderjyskE Fodbold · AC Horsens",
  );
  assert.equal(
    displayTitle("3F Superliga", "Fra 2026. OB møder F.C. København i 3F Superliga.\nKampdag 7."),
    "OB · F.C. København",
  );
  assert.equal(
    displayTitle("F1 Qualification Studio: Italiens Grand Prix - Kvalifikation"),
    "Italiens Grand Prix · Kvalifikation · studie",
  );
});

test("platformFor labels the usual streaming door", () => {
  assert.equal(platformFor("TV3+"), "Viaplay");
  assert.equal(platformFor("TV 2 Sport X"), "TV 2 Play");
  assert.equal(platformFor("DR1"), "DR TV");
  assert.equal(platformFor("Eurosport 1"), null);
});

test("pickBroadcasts keeps live and drops same-fixture reruns", () => {
  const start = Date.parse("2026-09-06T13:00:00+02:00");
  const events = [
    {
      sport: "superliga",
      title: "3F Superliga: OB - FCK",
      description: "",
      channel: "TV 2 Sport X",
      startMs: start,
      stopMs: start + 2 * 60 * 60 * 1000,
      live: true,
      rerun: false,
    },
    {
      sport: "superliga",
      title: "3F Superliga: OB - FCK",
      description: "",
      channel: "TV 2 Sport X",
      startMs: start + 6 * 60 * 60 * 1000,
      stopMs: start + 8 * 60 * 60 * 1000,
      live: false,
      rerun: false,
    },
    {
      sport: "formel1",
      title: "Formel 1: Italiens Grand Prix - Løbet",
      description: "",
      channel: "TV3+",
      startMs: start,
      stopMs: start + 2 * 60 * 60 * 1000,
      live: true,
      rerun: false,
    },
  ];
  const picked = pickBroadcasts(events, start - 60 * 60 * 1000, start + 7 * 86400000);
  assert.equal(picked.superliga.length, 1);
  assert.equal(picked.superliga[0].live, true);
  assert.equal(picked.formel1.length, 1);
  assert.equal(picked.formel1[0].channel, "TV3+");
  assert.equal(picked.nfl.length, 0);
});

test("fixtureKey treats studio and race as the same fixture", () => {
  assert.equal(
    fixtureKey("F1 Qualification Studio: Italiens Grand Prix - Kvalifikation"),
    fixtureKey("Formel 1: Italiens Grand Prix - Kvalifikation"),
  );
});

test("isSuperligaMatch requires two sides and drops studio talk", () => {
  assert.equal(isSuperligaMatch("3F Superliga: Brøndby IF - Randers FC"), true);
  assert.equal(isSuperligaMatch("AGF – Silkeborg IF"), true);
  assert.equal(isSuperligaMatch("3F Superliga: Sønderjyske-AC Horsens"), true);
  assert.equal(
    isSuperligaMatch("3F Superliga", "Fra 2026. OB møder F.C. København i 3F Superliga.\nKampdag 7."),
    true,
  );
  assert.equal(isSuperligaMatch("Superliga Studiet"), false);
  assert.equal(isSuperligaMatch("3F Superliga"), false);
  assert.equal(isSuperligaMatch("Superliga"), false);
  assert.equal(isSuperligaMatch("3F Superliga: Før Sønderjyske-AC Horsens"), false);
  assert.equal(isSuperligaMatch("3F Superliga: Efter Odense Boldklub-F.C. København"), false);
  assert.equal(
    isSuperligaMatch("Superliga Studiet", "kamp mellem AGF og Silkeborg IF."),
    false,
  );
});

test("pickBroadcasts Superliga keeps fixtures and drops Studiet", () => {
  const t = (iso) => Date.parse(iso);
  const ev = (title, start, extra = {}) => ({
    sport: "superliga",
    title,
    description: "",
    channel: extra.channel ?? "TV 2 Sport X",
    startMs: t(start),
    stopMs: t(start) + 2 * 60 * 60 * 1000,
    live: true,
    rerun: false,
    ...extra,
  });
  const events = [
    ev("Superliga Studiet", "2026-09-05T17:00:00+02:00", { channel: "TV3 Sport" }),
    ev("3F Superliga", "2026-09-05T17:55:00+02:00", { channel: "TV3 Sport" }),
    ev("3F Superliga: Før Sønderjyske-AC Horsens", "2026-09-06T13:30:00+02:00"),
    ev("3F Superliga: Sønderjyske-AC Horsens", "2026-09-06T13:55:00+02:00"),
    ev("3F Superliga: Odense Boldklub-F.C. København", "2026-09-06T15:55:00+02:00"),
    ev("3F Superliga: Brøndby IF - Randers FC", "2026-09-06T17:55:00+02:00", { channel: "TV3+" }),
    ev("3F Superliga: Efter Odense Boldklub-F.C. København", "2026-09-06T18:00:00+02:00"),
    ev("3F Superliga: Før FC Midtjylland-FC Nordsjælland", "2026-09-07T18:30:00+02:00"),
    ev("3F Superliga: FC Midtjylland-FC Nordsjælland", "2026-09-07T18:55:00+02:00"),
    ev("3F Superliga: Højdepunkter", "2026-09-08T12:00:00+02:00"),
    {
      sport: "superliga",
      title: "3F Superliga",
      description: "FC Midtjylland møder FC Nordsjælland i 3F Superliga.",
      channel: "TV 2 Sport X",
      startMs: t("2026-09-07T18:55:00+02:00"),
      stopMs: t("2026-09-07T20:55:00+02:00"),
      live: true,
      rerun: false,
    },
    {
      sport: "formel1",
      title: "F1 Qualification Studio: Italiens Grand Prix - Kvalifikation",
      description: "",
      channel: "TV3+",
      startMs: t("2026-09-05T15:30:00+02:00"),
      stopMs: t("2026-09-05T16:30:00+02:00"),
      live: true,
      rerun: false,
    },
  ];
  const picked = pickBroadcasts(events, t("2026-09-05T12:00:00+02:00"), t("2026-09-12T12:00:00+02:00"));
  assert.deepEqual(
    picked.superliga.map((item) => item.title),
    [
      "Sønderjyske · AC Horsens",
      "Odense Boldklub · F.C. København",
      "Brøndby IF · Randers FC",
      "FC Midtjylland · FC Nordsjælland",
    ],
  );
  assert.equal(picked.formel1.length, 1);
  assert.match(picked.formel1[0].title, /Italiens Grand Prix/);
});

test("pickBroadcasts drops Superliga replay once Allente names the fixture", () => {
  const start = Date.parse("2026-09-11T22:30:00+02:00");
  const merged = mergeEventLists(
    [
      {
        sport: "superliga",
        title: "3F Superliga",
        description: "",
        channel: "TV3 Max",
        startMs: start,
        stopMs: start + 2 * 60 * 60 * 1000,
        live: false,
        rerun: true,
      },
    ],
    [
      {
        sport: "superliga",
        title: "3F Superliga: F.C. København - AC Horsens",
        description: "",
        channel: "TV3 Max",
        startMs: start,
        stopMs: start + 2 * 60 * 60 * 1000,
        live: false,
        rerun: false,
      },
    ],
  );
  const picked = pickBroadcasts(merged, start - 60 * 60 * 1000, start + 7 * 86400000);
  assert.equal(picked.superliga.length, 0);
});

test("eventsFromAllenteDay filters foreign channels and talk", () => {
  const events = eventsFromAllenteDay({
    channels: [
      {
        name: "TV3+ HD (D) (T)",
        events: [
          {
            live: true,
            time: "2026-09-05T14:00:00Z",
            title: "Formel 1: Italiens Grand Prix - Kvalifikation",
            details: { description: "Monza", duration: "60" },
          },
          {
            live: false,
            time: "2026-09-05T22:00:00Z",
            title: "Watt the F1!?",
            details: { description: "Silly Season i Formel 1", duration: "30" },
          },
          {
            live: true,
            time: "2026-09-05T15:00:00Z",
            title: "Superliga Studiet",
            details: { description: "Analyser og højdepunkter", duration: "55" },
          },
          {
            live: true,
            time: "2026-09-06T11:55:00Z",
            title: "3F Superliga",
            details: {
              description: "SønderjyskE Fodbold møder AC Horsens  i 3F Superliga.",
              duration: "120",
            },
          },
        ],
      },
      {
        name: "RTL",
        events: [
          {
            live: true,
            time: "2026-09-05T14:00:00Z",
            title: "Formel 1",
            details: { duration: "60" },
          },
        ],
      },
    ],
  });
  assert.equal(events.length, 2);
  assert.equal(events[0].channel, "TV3+");
  assert.equal(events[0].sport, "formel1");
  assert.equal(events[1].sport, "superliga");
  assert.match(events[1].title, /3F Superliga/);
});

test("mergeEventLists prefers richer titles and TVTID rerun flags", () => {
  const start = Date.parse("2026-09-06T13:00:00+02:00");
  const merged = mergeEventLists(
    [
      {
        sport: "formel1",
        title: "Formel 1",
        description: "",
        channel: "TV3+",
        startMs: start,
        stopMs: start + 3600000,
        live: true,
        rerun: false,
      },
    ],
    [
      {
        sport: "formel1",
        title: "Formel 1: Italiens Grand Prix - Løbet",
        description: "Monza",
        channel: "TV3+",
        startMs: start + 60_000,
        stopMs: start + 3600000,
        live: true,
        rerun: false,
      },
    ],
  );
  assert.equal(merged.length, 1);
  assert.match(merged[0].title, /Italiens Grand Prix/);
});

test("isVagueSuperligaTitle only matches bare league titles", () => {
  assert.equal(isVagueSuperligaTitle("3F Superliga"), true);
  assert.equal(isVagueSuperligaTitle("Superliga"), true);
  assert.equal(isVagueSuperligaTitle("Superligaen"), true);
  assert.equal(isVagueSuperligaTitle("3F Superliga: Brøndby IF - Randers FC"), false);
  assert.equal(isVagueSuperligaTitle("Superliga Studiet"), false);
});

test("fixturesFromEspnScoreboard reads home, away and kickoff", () => {
  const fixtures = fixturesFromEspnScoreboard({
    events: [
      {
        date: "2026-09-05T16:00Z",
        competitions: [
          {
            startDate: "2026-09-05T16:00Z",
            competitors: [
              { homeAway: "home", team: { displayName: "AGF" } },
              { homeAway: "away", team: { displayName: "Silkeborg IF" } },
            ],
          },
        ],
      },
      { date: "not-a-date", competitions: [] },
    ],
  });
  assert.equal(fixtures.length, 1);
  assert.equal(fixtures[0].home, "AGF");
  assert.equal(fixtures[0].away, "Silkeborg IF");
  assert.equal(fixtures[0].startMs, Date.parse("2026-09-05T16:00:00Z"));
});

test("enrichVagueSuperliga names a TV row from a unique kickoff", () => {
  const start = Date.parse("2026-09-05T17:55:00+02:00");
  const events = [
    {
      sport: "superliga",
      title: "Superliga Studiet",
      description: "",
      channel: "TV3 Sport",
      startMs: Date.parse("2026-09-05T17:00:00+02:00"),
      stopMs: start,
      live: true,
      rerun: false,
    },
    {
      sport: "superliga",
      title: "3F Superliga",
      description: "",
      channel: "TV3 Sport",
      startMs: start,
      stopMs: start + 2 * 60 * 60 * 1000,
      live: true,
      rerun: false,
    },
    {
      sport: "superliga",
      title: "3F Superliga",
      description: "",
      channel: "TV3 Sport",
      startMs: Date.parse("2026-09-05T23:30:00+02:00"),
      stopMs: Date.parse("2026-09-06T01:30:00+02:00"),
      live: false,
      rerun: true,
    },
  ];
  const enriched = enrichVagueSuperliga(events, [
    { startMs: Date.parse("2026-09-05T18:00:00+02:00"), home: "AGF", away: "Silkeborg IF" },
  ]);
  assert.equal(enriched[0].title, "Superliga Studiet");
  assert.equal(enriched[1].title, "AGF – Silkeborg IF");
  assert.equal(enriched[1].channel, "TV3 Sport");
  assert.equal(enriched[2].title, "3F Superliga");
  const picked = pickBroadcasts(
    enriched,
    Date.parse("2026-09-05T12:00:00+02:00"),
    Date.parse("2026-09-12T12:00:00+02:00"),
  );
  assert.deepEqual(
    picked.superliga.map((item) => `${item.title}|${item.channel}`),
    ["AGF · Silkeborg IF|TV3 Sport"],
  );
});

test("enrichVagueSuperliga does not invent a channel or guess a crowded slot", () => {
  const start = Date.parse("2026-09-13T13:55:00+02:00");
  const unnamed = {
    sport: "superliga",
    title: "3F Superliga",
    description: "",
    channel: "TV3 Sport",
    startMs: start,
    stopMs: start + 2 * 60 * 60 * 1000,
    live: true,
    rerun: false,
  };
  const fixtures = [
    { startMs: Date.parse("2026-09-13T14:00:00+02:00"), home: "Silkeborg IF", away: "Viborg FF" },
    { startMs: Date.parse("2026-09-13T14:00:00+02:00"), home: "Lyngby Boldklub", away: "Sønderjyske" },
  ];
  const enriched = enrichVagueSuperliga([unnamed], fixtures);
  assert.equal(enriched[0].title, "3F Superliga");
  assert.equal(enriched[0].channel, "TV3 Sport");
  assert.equal(pickBroadcasts(enriched, start - 3600000, start + 7 * 86400000).superliga.length, 0);
});

test("fixturesFromFotmobLeague reads Superligaen kickoffs", () => {
  const fixtures = fixturesFromFotmobLeague({
    fixtures: {
      allMatches: [
        {
          home: { name: "AGF" },
          away: { name: "Silkeborg" },
          status: { utcTime: "2026-09-05T16:00:00.000Z", cancelled: false },
        },
        {
          home: { name: "Skip" },
          away: { name: "Me" },
          status: { utcTime: "2026-09-05T16:00:00.000Z", cancelled: true },
        },
      ],
    },
  });
  assert.equal(fixtures.length, 1);
  assert.equal(fixtures[0].home, "AGF");
  assert.equal(fixtures[0].away, "Silkeborg");
  assert.equal(fixtures[0].startMs, Date.parse("2026-09-05T16:00:00Z"));
});

test("fixturesFromAllenteCopy skips studio copy and non-live replays", () => {
  const fixtures = fixturesFromAllenteCopy({
    channels: [
      {
        name: "Viaplay Sport News HD (D) (T)",
        events: [
          {
            live: false,
            time: "2026-09-05T18:00:00Z",
            title: "Superliga Studiet",
            details: {
              description:
                "Fra 2026. Se med, når vi følger op på den netop færdigspillede 3F Superliga-kamp mellem AGF og Silkeborg IF.",
            },
          },
          {
            live: false,
            time: "2026-09-08T04:30:00Z",
            title: "3F Superliga",
            details: {
              description: "Fra 2026. FC Midtjylland møder FC Nordsjælland i 3F Superliga.",
            },
          },
        ],
      },
      {
        name: "TV3+ HD (D) (T)",
        events: [
          {
            live: true,
            time: "2026-09-13T15:55:00Z",
            title: "3F Superliga: FC Nordsjælland - AGF",
            details: {
              description: "FC Nordsjælland møder AGF i 3F Superligaen.",
            },
          },
        ],
      },
    ],
  });
  assert.equal(fixtures.length, 1);
  assert.equal(fixtures[0].home, "FC Nordsjælland");
  assert.equal(fixtures[0].away, "AGF");
});

test("enrichVagueSuperliga names a unique same-day fixture when kickoff clocks differ", () => {
  const start = Date.parse("2026-09-05T17:55:00+02:00");
  const events = [
    {
      sport: "superliga",
      title: "3F Superliga",
      description: "",
      channel: "TV3 Sport",
      startMs: start,
      stopMs: start + 2 * 60 * 60 * 1000,
      live: true,
      rerun: false,
    },
  ];
  const fixtures = [{ startMs: Date.parse("2026-09-05T19:00:00+02:00"), home: "AGF", away: "Silkeborg IF" }];
  const enriched = enrichVagueSuperliga(events, fixtures);
  assert.equal(enriched[0].title, "AGF – Silkeborg IF");
  assert.equal(enriched[0].channel, "TV3 Sport");
});

test("enrichVagueSuperliga does not stamp an evening fixture onto morning magazine", () => {
  const events = [
    {
      sport: "superliga",
      title: "3F Superliga",
      description: "",
      channel: "TV 2 Sport X",
      startMs: Date.parse("2026-09-08T06:30:00+02:00"),
      stopMs: Date.parse("2026-09-08T07:25:00+02:00"),
      live: false,
      rerun: false,
    },
  ];
  const enriched = enrichVagueSuperliga(events, [
    { startMs: Date.parse("2026-09-08T19:00:00+02:00"), home: "FC Midtjylland", away: "FC Nordsjælland" },
  ]);
  assert.equal(enriched[0].title, "3F Superliga");
  assert.equal(isPlausibleSuperligaHour(events[0].startMs), false);
});

test("enrichVagueSuperliga leaves named Allente descriptions alone", () => {
  const start = Date.parse("2026-09-06T13:55:00+02:00");
  const events = [
    {
      sport: "superliga",
      title: "3F Superliga",
      description: "SønderjyskE Fodbold møder AC Horsens  i 3F Superliga.",
      channel: "TV 2 Sport X",
      startMs: start,
      stopMs: start + 2 * 60 * 60 * 1000,
      live: true,
      rerun: false,
    },
  ];
  const enriched = enrichVagueSuperliga(events, [
    { startMs: Date.parse("2026-09-06T14:00:00+02:00"), home: "Wrong", away: "Names" },
  ]);
  assert.equal(enriched[0].title, "3F Superliga");
  assert.match(enriched[0].description, /SønderjyskE/);
});

test("pickBroadcasts keeps NFL RedZone and still drops Superliga studio", () => {
  const start = Date.parse("2026-09-13T19:00:00+02:00");
  const events = [
    {
      sport: "nfl",
      title: "NFL Redzone",
      description: "",
      channel: "TV 2 Sport",
      startMs: start,
      stopMs: start + 6 * 60 * 60 * 1000,
      live: true,
      rerun: false,
    },
    {
      sport: "nfl",
      title: "Red Zone",
      description: "NFL Red Zone på TV 2 Play",
      channel: "TV 2 Play 4",
      startMs: start + 30 * 60 * 1000,
      stopMs: start + 6 * 60 * 60 * 1000,
      live: true,
      rerun: false,
    },
    {
      sport: "superliga",
      title: "Superliga Studiet",
      description: "",
      channel: "TV3 Sport",
      startMs: start,
      stopMs: start + 55 * 60 * 1000,
      live: true,
      rerun: false,
    },
  ];
  const picked = pickBroadcasts(events, start - 60 * 60 * 1000, start + 7 * 86400000);
  assert.equal(picked.superliga.length, 0);
  assert.equal(picked.nfl.length, 2);
  assert.match(picked.nfl[0].title, /red\s*-?zone/i);
  assert.equal(picked.nfl[0].channel, "TV 2 Sport");
  assert.equal(picked.nfl[1].channel, "TV 2 Play 4");
  assert.equal(picked.nfl[1].platform, "TV 2 Play");
});

test("eventsFromTvtidDay and Allente keep RedZone listings", () => {
  const tvtid = eventsFromTvtidDay(
    [
      {
        id: "2147483565",
        programs: [
          { title: "NFL Redzone", start: 1789318800, stop: 1789340400, live: true, rerun: false },
          { title: "Red Zone", description: "NFL", start: 1789318800, stop: 1789340400, live: true, rerun: false },
        ],
      },
    ],
    { 2147483565: "TV 2 Play 4" },
  );
  assert.equal(tvtid.length, 2);
  assert.equal(tvtid.every((e) => e.sport === "nfl"), true);

  const allente = eventsFromAllenteDay({
    channels: [
      {
        name: "TV 2 Sport HD (D) (T)",
        events: [
          {
            live: true,
            time: "2026-09-13T17:00:00Z",
            title: "Amerikansk fodbold",
            details: { description: "NFL Red Zone", duration: "360" },
          },
        ],
      },
    ],
  });
  assert.equal(allente.length, 1);
  assert.equal(allente[0].sport, "nfl");
  assert.equal(allente[0].title, "Amerikansk fodbold");
});

test("mergeEventLists joins nearby Allente and TVTID Superliga slots so reruns stick", () => {
  const tvtid = Date.parse("2026-09-08T06:40:00+02:00");
  const allente = Date.parse("2026-09-08T06:30:00+02:00");
  const merged = mergeEventLists(
    [
      {
        sport: "superliga",
        title: "3F Superliga: FC Midtjylland-FC Nordsjælland",
        description: "",
        channel: "TV 2 Sport X",
        startMs: tvtid,
        stopMs: tvtid + 55 * 60 * 1000,
        live: false,
        rerun: true,
      },
    ],
    [
      {
        sport: "superliga",
        title: "3F Superliga",
        description: "FC Midtjylland møder FC Nordsjælland i 3F Superliga.",
        channel: "TV 2 Sport X",
        startMs: allente,
        stopMs: allente + 55 * 60 * 1000,
        live: false,
        rerun: false,
      },
    ],
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].rerun, true);
  assert.equal(pickBroadcasts(merged, allente - 3600000, allente + 7 * 86400000).superliga.length, 0);
});

test("pickBroadcasts keeps one Superliga kickoff and drops named magazine/replays", () => {
  const desc = "FC Midtjylland møder FC Nordsjælland i 3F Superliga.";
  const ev = (title, start, extra = {}) => ({
    sport: "superliga",
    title,
    description: extra.description ?? desc,
    channel: extra.channel ?? "TV 2 Sport X",
    startMs: Date.parse(start),
    stopMs: Date.parse(start) + 2 * 60 * 60 * 1000,
    live: extra.live ?? false,
    rerun: extra.rerun ?? false,
  });
  const events = [
    ev("3F Superliga", "2026-09-08T06:30:00+02:00"),
    ev("3F Superliga", "2026-09-08T12:35:00+02:00"),
    ev("3F Superliga", "2026-09-10T17:45:00+02:00"),
    ev("3F Superliga: FC Midtjylland-FC Nordsjælland", "2026-09-07T18:55:00+02:00", { live: true }),
    ev("3F Superliga: FC København-AC Horsens", "2026-09-11T18:55:00+02:00", {
      live: true,
      description: "",
      channel: "TV3 Sport",
    }),
    ev("3F Superliga", "2026-09-14T18:25:00+02:00", {
      live: true,
      description: "FC Midtjylland møder Brøndbyernes Idrætsforening i 3F Superliga.",
    }),
    ev("3F Superliga", "2026-09-14T19:30:00+02:00", {
      description: "FC Midtjylland møder Brøndbyernes Idrætsforening i 3F Superliga.",
    }),
  ];
  const fixtures = [
    { startMs: Date.parse("2026-09-07T19:00:00+02:00"), home: "FC Midtjylland", away: "Nordsjælland" },
    { startMs: Date.parse("2026-09-11T19:00:00+02:00"), home: "FC København", away: "AC Horsens" },
    { startMs: Date.parse("2026-09-14T19:00:00+02:00"), home: "FC Midtjylland", away: "Brøndby IF" },
  ];
  const picked = pickBroadcasts(
    events,
    Date.parse("2026-09-08T02:30:00+02:00"),
    Date.parse("2026-09-15T02:30:00+02:00"),
    fixtures,
  );
  assert.deepEqual(
    picked.superliga.map((item) => `${item.start}|${item.title}`),
    [
      "2026-09-11T18:55:00+02:00|FC København · AC Horsens",
      "2026-09-14T18:25:00+02:00|FC Midtjylland · Brøndbyernes Idrætsforening",
    ],
  );
});

test("eventsFromTvtidDay honors rerun flag", () => {
  const events = eventsFromTvtidDay(
    [
      {
        id: "77",
        programs: [
          { title: "NFL: Seahawks-Patriots", start: 1788999300, stop: 1789005300, live: true, rerun: false },
          { title: "NFL: Seahawks-Patriots", start: 1789013400, stop: 1789019400, live: false, rerun: true },
        ],
      },
    ],
    { 77: "TV 2 Sport" },
  );
  assert.equal(events.length, 2);
  assert.equal(events[0].live, true);
  assert.equal(events[1].rerun, true);
});

const SENDEPLAN_HTML = `
<article class="tc_tvlisting" data-ended="false" data-cancelled="false" aria-label="3F Superliga: Studiet">
  <time class="tc_timestamp" dateTime="2026-09-13T16:00:00.000Z">Søn 13. sep kl. 18.00</time>
  <span class="ds_label ds_label--color-sport">Fodbold</span>
  <h3 class="tc_heading tc_heading--6">3F Superliga: Studiet</h3>
  <a data-channel-name="PLAY SPORT">PLAY SPORT</a>
</article>
<article class="tc_tvlisting" data-ended="false" data-cancelled="false" aria-label="3F Superliga: Silkeborg - Viborg">
  <time class="tc_timestamp" dateTime="2026-09-13T12:00:00.000Z">Søn 13. sep kl. 14.00</time>
  <span class="ds_label ds_label--color-sport">Fodbold</span>
  <h3 class="tc_heading tc_heading--6">3F Superliga: Silkeborg - Viborg</h3>
  <a data-channel-name="SPORT X">SPORT X</a>
</article>
<article class="tc_tvlisting" data-ended="false" data-cancelled="false" aria-label="NFL: RedZone">
  <time class="tc_timestamp" dateTime="2026-09-13T17:00:00.000Z">Søn 13. sep kl. 19.00</time>
  <span class="ds_label ds_label--color-sport">Amerikansk fodbold</span>
  <h3 class="tc_heading tc_heading--6">NFL: RedZone</h3>
  <a data-channel-name="PLAY SPORT">PLAY SPORT</a>
</article>
<article class="tc_tvlisting" data-ended="false" data-cancelled="false" aria-label="NFL: Houston Texans vs. Buffalo Bills">
  <time class="tc_timestamp" dateTime="2026-09-13T17:00:00.000Z">Søn 13. sep kl. 19.00</time>
  <span class="ds_label ds_label--color-sport">Amerikansk fodbold</span>
  <h3 class="tc_heading tc_heading--6">NFL: Houston Texans - Buffalo Bills</h3>
  <a data-channel-name="SPORT">SPORT</a>
</article>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Event","name":"RedZone","startDate":"2026-09-13T17:00:00.000Z","endDate":"2026-09-14T02:00:00.000Z","image":["https://gfx.tv2a.dk/tv-listing/svg/tv2-play.svg"]}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Event","name":"Houston Texans - Buffalo Bills","startDate":"2026-09-13T17:00:00.000Z","endDate":"2026-09-13T22:20:00.000Z","image":["https://gfx.tv2a.dk/tv-listing/svg/tv2-sport.svg"]}</script>
`;

test("eventsFromTv2Sendeplan keeps NFL RedZone on Play and skips Superliga studio", () => {
  const events = eventsFromTv2Sendeplan(SENDEPLAN_HTML);
  assert.deepEqual(
    events.map((e) => `${e.title}|${e.channel}`),
    ["NFL: RedZone|TV 2 Play", "NFL: Houston Texans - Buffalo Bills|TV 2 Sport"],
  );
  const red = events[0];
  assert.equal(red.sport, "nfl");
  assert.equal(isNflRedZone(red.title), true);
  assert.equal(red.startMs, Date.parse("2026-09-13T17:00:00.000Z"));
  assert.equal(red.stopMs, Date.parse("2026-09-14T02:00:00.000Z"));
  assert.equal(red.live, true);
  assert.equal(platformFor(red.channel), "TV 2 Play");
});

test("eventsFromTv2Sendeplan falls back to JSON-LD when listing markup is missing", () => {
  const html = `<script type="application/ld+json">${JSON.stringify({
    "@type": "Event",
    name: "Red Zone",
    startDate: "2026-09-13T17:00:00.000Z",
    endDate: "2026-09-14T02:00:00.000Z",
    image: ["https://gfx.tv2a.dk/tv-listing/svg/tv2-play.svg"],
    description: "NFL RedZone på play sport",
  })}</script>`;
  const events = eventsFromTv2Sendeplan(html);
  assert.equal(events.length, 1);
  assert.equal(events[0].sport, "nfl");
  assert.equal(events[0].channel, "TV 2 Play");
  assert.match(events[0].title, /red\s*-?zone/i);
});

test("mergeMissingEvents adds RedZone without moving an existing NFL kickoff", () => {
  const kickoff = Date.parse("2026-09-13T19:55:00+02:00");
  const listed = [
    {
      sport: "nfl",
      title: "NFL: Houston Texans-Buffalo Bills",
      description: "",
      channel: "TV 2 Sport",
      startMs: kickoff,
      stopMs: kickoff + 3 * 60 * 60 * 1000,
      live: true,
      rerun: false,
    },
  ];
  const extra = eventsFromTv2Sendeplan(SENDEPLAN_HTML);
  const merged = mergeMissingEvents(listed, extra);
  const picked = pickBroadcasts(merged, Date.parse("2026-09-09T12:00:00+02:00"), Date.parse("2026-09-16T12:00:00+02:00"));
  assert.deepEqual(
    picked.nfl.map((item) => `${item.start}|${item.title}|${item.channel}`),
    [
      "2026-09-13T19:00:00+02:00|RedZone|TV 2 Play",
      "2026-09-13T19:55:00+02:00|Houston Texans · Buffalo Bills|TV 2 Sport",
    ],
  );
  assert.equal(picked.superliga.length, 0);
});
