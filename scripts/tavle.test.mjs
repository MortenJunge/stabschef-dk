import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  addNote,
  clearDoneNotes,
  isDone,
  normalizePin,
  pruneNotes,
  removeNote,
  sanitizeText,
  setNoteDone,
  splitNotes,
  summaryLine,
  validPin,
} from "../js/tavle-store.js";

test("house PIN is 4–8 digits", () => {
  assert.equal(normalizePin(" 12-34 56 "), "123456");
  assert.equal(validPin("123456"), true);
  assert.equal(validPin("12"), false);
  assert.equal(validPin("abc"), false);
});

test("notes can be checked and unchecked without losing their fields", () => {
  const note = { id: "one", text: "skrald i aften", at: 123 };
  assert.equal(isDone(note), false);

  const checked = setNoteDone([note], "one", true);
  assert.deepEqual(checked[0], { ...note, done: true });
  const unchecked = setNoteDone(checked, "one", false);
  assert.deepEqual(unchecked[0], { ...note, done: false });
});

test("legacy notes survive pruning and clearing done notes", () => {
  const now = Date.parse("2026-09-11T08:00:00Z");
  const legacy = { id: "legacy", text: "gæster søndag", at: now };
  assert.equal(isDone(legacy), false);
  assert.deepEqual(pruneNotes([legacy], now), [legacy]);
  assert.deepEqual(clearDoneNotes([legacy]), [legacy]);
});

test("clearing done notes removes only done notes and keeps order", () => {
  const notes = [
    { id: "one", text: "first", at: 3 },
    { id: "two", text: "second", at: 2, done: true },
    { id: "three", text: "third", at: 1, done: false },
  ];
  assert.deepEqual(
    clearDoneNotes(notes).map((note) => note.id),
    ["one", "three"],
  );
});

test("notes stay short, newest first, and drop after three weeks", () => {
  const now = Date.parse("2026-09-11T08:00:00Z");
  const long = "x".repeat(120);
  const notes = addNote([], long, now);
  assert.equal(notes[0].text.length, 90);
  const next = addNote(notes, "gæster søndag", now + 1000);
  assert.equal(next[0].text, "gæster søndag");
  assert.equal(next.length, 2);
  const old = pruneNotes(
    [
      { id: "old", text: "skrald i aften", at: now - 22 * 86400 * 1000 },
      { id: "fresh", text: "gæster søndag", at: now },
    ],
    now,
  );
  assert.deepEqual(
    old.map((n) => n.id),
    ["fresh"],
  );
  assert.equal(removeNote(next, next[0].id).length, 1);
  assert.equal(sanitizeText("  skrald   i aften  "), "skrald i aften");
});

test("open notes come first and done notes are split off in order", () => {
  const notes = [
    { id: "a", text: "a", at: 4, done: true },
    { id: "b", text: "b", at: 3 },
    { id: "c", text: "c", at: 2, done: true },
    { id: "d", text: "d", at: 1 },
  ];
  const { open, done } = splitNotes(notes);
  assert.deepEqual(open.map((n) => n.id), ["b", "d"]);
  assert.deepEqual(done.map((n) => n.id), ["a", "c"]);
  assert.deepEqual(splitNotes(undefined), { open: [], done: [] });
});

test("summary line counts open and done notes in Danish", () => {
  const note = (id, done) => ({ id, text: id, at: 1, ...(done ? { done: true } : {}) });
  assert.equal(summaryLine([]), "");
  assert.equal(summaryLine([note("a")]), "1 åben");
  assert.equal(summaryLine([note("a"), note("b")]), "2 åbne");
  assert.equal(summaryLine([note("a"), note("b", true)]), "1 åben · 1 udført");
  assert.equal(summaryLine([note("a"), note("b", true), note("c", true)]), "1 åben · 2 udførte");
  assert.equal(summaryLine([note("a", true)]), "Alt klaret");
});

test("tavle view shows the summary, open list first and folded done notes", () => {
  const view = readFileSync(new URL("../js/tavle.js", import.meta.url), "utf8");
  assert.match(view, /summaryLine\(state\.notes\)/);
  assert.match(view, /class="tavle-summary"/);
  assert.match(view, /<details class="tavle-done"/);
  assert.ok(view.indexOf("${openList}") < view.indexOf("${doneBlock}"));
});

test("pages that show the tavle load the cache-busted stylesheet", () => {
  for (const page of ["../index.html", "../tavle/index.html"]) {
    const html = readFileSync(new URL(page, import.meta.url), "utf8");
    assert.match(html, /styles\.css\?v=20261203a/);
  }
});
