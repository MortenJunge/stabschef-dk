import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const hjem = readFileSync(new URL("../js/hjem.js", import.meta.url), "utf8");
const sporten = readFileSync(new URL("../sporten/board.js", import.meta.url), "utf8");
const vejretPage = readFileSync(new URL("../vejret/index.html", import.meta.url), "utf8");
const vejretBoard = readFileSync(new URL("../vejret/board.js", import.meta.url), "utf8");
const vagtenBoard = readFileSync(new URL("../vagten/board.js", import.meta.url), "utf8");
const benzinBoard = readFileSync(new URL("../benzin/board.js", import.meta.url), "utf8");
const briefingApi = readFileSync(new URL("../functions/api/briefing.js", import.meta.url), "utf8");
const tavlePage = readFileSync(new URL("../tavle/index.html", import.meta.url), "utf8");
const tavleApi = readFileSync(new URL("../functions/api/tavle.js", import.meta.url), "utf8");
const headers = readFileSync(new URL("../_headers", import.meta.url), "utf8");
const redirects = readFileSync(new URL("../_redirects", import.meta.url), "utf8");

test("homepage countdown is not a Rød door", () => {
  assert.equal(index.includes("Rød"), false);
  assert.equal(index.includes("roed"), false);
  assert.equal(index.includes('href="/roed/"'), false);
  assert.match(index, /id="nedtaelling"/);
  assert.match(index, /<div class="blink-card" id="nedtaelling">/);
  assert.equal(/<a[^>]+id="nedtaelling"/.test(index), false);
});

test("homepage paints a day-countdown from helligdage and /api/roed/", () => {
  assert.match(hjem, /getElementById\("nedtaelling"\)/);
  assert.match(hjem, /upcomingCelebrations/);
  assert.match(hjem, /fetch\("\/api\/roed\/"\)/);
  assert.match(hjem, /count-hero/);
  assert.match(hjem, /count-ring/);
  assert.match(hjem, /count-dial-num/);
  assert.equal(hjem.includes("href"), false);
});

test("homepage has a next-24h briefing strip that hides when empty", () => {
  assert.match(index, /id="briefing"/);
  assert.match(index, /Næste 24 timer/);
  assert.equal(index.includes("Næste 12 timer"), false);
  assert.match(index, /id="brief-list"/);
  assert.match(index, /Husets morgenordre/);
  assert.match(index, /Brug husets position til vejret/);
  assert.equal(index.includes("Brug min position"), false);
  assert.match(hjem, /\/api\/briefing\//);
  assert.match(hjem, /navigator\.geolocation/);
  assert.match(hjem, /paintBriefing/);
  assert.match(hjem, /briefRoot\.hidden = true/);
  assert.match(hjem, /withTimeout\(loadSkrald/);
  assert.match(hjem, /skraldTip\(nexts/);
  assert.match(hjem, /stabschef-place/);
  assert.match(redirects, /\/api\/briefing\/\s+\/api\/briefing\s+200/);
});

test("homepage has a shared tavle and a compact Ugen block", () => {
  assert.match(index, /id="tavle"/);
  assert.match(index, /id="tavle-board"/);
  assert.match(index, /id="ugen"/);
  assert.match(index, />Ugen</);
  assert.match(index, /href="\/tavle\/"/);
  assert.match(hjem, /mountTavle/);
  assert.match(hjem, /paintUgen/);
  assert.match(hjem, /weekBins/);
  assert.match(hjem, /weekHelligdage/);
  assert.match(hjem, /weekSkoleferie/);
  assert.match(hjem, /Helligdage/);
  assert.match(hjem, /Skoleferie/);
  assert.match(hjem, /stabschef-skrald/);
  assert.match(redirects, /\/api\/tavle\/\s+\/api\/tavle\s+200/);
});

test("homepage door list says Vejret, not Solen", () => {
  assert.match(index, /href="\/vejret\/"/);
  assert.match(index, />Vejret</);
  assert.equal(index.includes("Solen"), false);
  assert.equal(index.includes("/solen/"), false);
});

test("Vejret page keeps a way back to the hoveddør", () => {
  assert.match(vejretPage, /<title>Vejret/);
  assert.match(vejretPage, />Vejret</);
  assert.match(vejretPage, /Tilbage til hoveddøren/);
  assert.match(vejretPage, /href="\/"/);
  assert.match(vejretBoard, /fetch\("\/api\/vejret\/"\)/);
  assert.match(vejretBoard, /fetch\("\/api\/luft\/"\)/);
  assert.match(vejretBoard, /wx-days/);
  assert.match(vejretBoard, /Luft · AQI og pollen/);
  assert.match(vejretBoard, /windows\?\.text/);
  assert.match(vejretBoard, /hold vinduer lukket|udluftning|fint at lufte ud/);
  assert.equal(vejretBoard.includes("Solen"), false);
});

test("/solen/ redirects to /vejret/", () => {
  assert.match(redirects, /\/solen\/\s+\/vejret\/\s+301/);
  assert.match(redirects, /\/solen\s+\/vejret\/\s+301/);
});

test("Superliga titles wrap both clubs in strong", () => {
  assert.match(sporten, /function clubTitle/);
  assert.match(sporten, /<strong>\$\{esc\(parts\[0\]\)\}<\/strong> · <strong>\$\{esc\(parts\[1\]\)\}<\/strong>/);
  assert.match(sporten, /clubs: lamp\.id === "superliga"/);
});

test("Sporten sections are collapsed accordions with a keyboard button", () => {
  assert.match(sporten, /class="sport-toggle"/);
  assert.match(sporten, /aria-expanded="false"/);
  assert.match(sporten, /aria-controls/);
  assert.match(sporten, /data-sport-toggle/);
  assert.match(sporten, /sport-panel/);
  assert.match(sporten, /panel\.hidden/);
});

test("Vagten week heatmap prints the hour price in kr/kWh", () => {
  assert.match(vagtenBoard, /function weekHeatmap/);
  assert.match(vagtenBoard, /function hourPrice/);
  assert.match(vagtenBoard, /hour-price/);
  assert.match(vagtenBoard, /hour-price-short/);
  assert.match(vagtenBoard, /hourPrice\(cell\.krKwh\)/);
  assert.match(vagtenBoard, /hourPriceShort\(cell\.krKwh\)/);
  assert.match(vagtenBoard, /Time for time · \$\{span\} · kr\/kWh/);
  assert.match(vagtenBoard, /Prisbånd i kr\/kWh/);
  assert.match(vagtenBoard, /week-legend/);
});

test("Vagten lists next emptying day per bin instead of an ICS hint", () => {
  assert.match(vagtenBoard, /id="skrald-bins"/);
  assert.match(vagtenBoard, /function paintBins/);
  assert.match(vagtenBoard, /daWeekdayDate/);
  assert.equal(vagtenBoard.includes("Filen indeholder"), false);
  assert.equal(vagtenBoard.includes("skrald-extra"), false);
});

test("homepage briefing can add sport, EV, pollen and a day-before skrald tip", () => {
  assert.match(briefingApi, /sportTip/);
  assert.match(briefingApi, /loadSportPayload/);
  assert.match(briefingApi, /loadPollen/);
  assert.match(briefingApi, /parsePlace/);
  assert.match(briefingApi, /BRIEF_HOURS/);
  assert.match(briefingApi, /weekPlan/);
  assert.match(briefingApi, /shortwave_radiation/);
  assert.match(briefingApi, /sunshine_duration/);
  assert.match(hjem, /brief-label/);
  assert.match(hjem, /Strømplan/);
  assert.match(hjem, /loadSkrald/);
  assert.match(hjem, /mergeSkrald/);
  assert.match(vagtenBoard, /evTip/);
  assert.match(vagtenBoard, /Oplad|charge\?\.text/);
  assert.equal(index.includes('href="/benzin/"'), true);
});

test("Tavle door keeps a way back to the hoveddør and has no login", () => {
  assert.match(tavlePage, /<title>Tavle/);
  assert.match(tavlePage, /Til hoveddøren/);
  assert.match(tavlePage, /href="\/"/);
  assert.match(tavlePage, /Ingen login/);
  assert.equal(/oauth|gmail|password/i.test(tavlePage), false);
  assert.match(tavleApi, /env\.TAVLE/);
  assert.match(tavleApi, /huskode/);
});

test("geolocation is allowed for this origin so the briefing can use position", () => {
  assert.match(headers, /geolocation=\(self\)/);
  assert.equal(headers.includes("geolocation=()"), false);
});

test("Benzin door keeps the stander and adds tank-nu vs vent", () => {
  assert.match(benzinBoard, /from "\.\.\/js\/brief-tips\.js"/);
  assert.match(benzinBoard, /tankCue\(fuel\.year\)/);
  assert.match(benzinBoard, /function standerNote/);
  assert.match(benzinBoard, /hi - lo >= 0\.01/);
  assert.match(benzinBoard, /samme listepris/);
  assert.match(benzinBoard, /lamp-cue/);
  assert.match(benzinBoard, /nærmeste OK/);
  assert.equal(benzinBoard.includes("Google Kalender"), false);
  assert.equal(benzinBoard.includes("land ${kr(fuel.p95.min)}"), false);
});

test("morning order asks tank nu or vent from the weekly bulletin", () => {
  assert.match(briefingApi, /yearTrend/);
  assert.match(briefingApi, /year,/);
});

test("Vagten clears address and mail after calendar info, keeps kommune and bins", () => {
  assert.match(vagtenBoard, /function resetSearchForm/);
  assert.match(vagtenBoard, /function afterCalendarInfo/);
  assert.match(vagtenBoard, /afterCalendarInfo\(\)/);
  assert.match(vagtenBoard, /queryEl\.value = ""/);
  assert.match(vagtenBoard, /emailEl\.value = ""/);
  assert.equal(/persist\([^)]*email/.test(vagtenBoard), false);
  assert.match(vagtenBoard, /addressId: sel\.id/);
  assert.match(vagtenBoard, /label: sel\.label/);
  assert.equal(vagtenBoard.includes("email: mail"), false);
});
