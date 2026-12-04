import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const headers = readFileSync(new URL("../_headers", import.meta.url), "utf8");
const redirects = readFileSync(new URL("../_redirects", import.meta.url), "utf8");

const REDIRECT_STATUSES = new Set(["200", "301", "302", "303", "307", "308"]);

function parseHeaders(source) {
  const blocks = [];
  let current = null;
  for (const line of source.split(/\r?\n/)) {
    if (/^\s*$/.test(line)) continue;
    if (/^\s/.test(line)) {
      assert.ok(current, `header line has no path: ${line}`);
      const match = line.match(/^\s+([^:\s][^:]*):\s*(.*)$/);
      assert.ok(match, `header line is not "Name: value": ${line}`);
      current.headers.push({ name: match[1].trim(), value: match[2].trim() });
      continue;
    }
    current = { path: line.trim(), headers: [] };
    blocks.push(current);
  }
  return blocks;
}

function parseRedirects(source) {
  const rules = [];
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    assert.ok(parts.length >= 2, `redirect needs source and destination: ${raw}`);
    assert.ok(parts.length <= 3, `redirect has too many fields: ${raw}`);
    const [from, to, status] = parts;
    if (status !== undefined) {
      assert.ok(REDIRECT_STATUSES.has(status), `invalid redirect status "${status}": ${raw}`);
    }
    rules.push({ from, to, status: status ?? "302" });
  }
  return rules;
}

test("_headers sets CSP and X-Content-Type-Options: nosniff", () => {
  const blocks = parseHeaders(headers);
  assert.ok(blocks.length > 0);
  const all = blocks.flatMap((block) => block.headers);
  const csp = all.find((header) => header.name.toLowerCase() === "content-security-policy");
  assert.ok(csp, "Content-Security-Policy header is missing");
  assert.ok(csp.value.length > 0, "Content-Security-Policy has no value");
  const nosniff = all.find((header) => header.name.toLowerCase() === "x-content-type-options");
  assert.ok(nosniff, "X-Content-Type-Options header is missing");
  assert.equal(nosniff.value, "nosniff");
});

test("_redirects lines are syntactically valid", () => {
  const rules = parseRedirects(redirects);
  assert.ok(rules.length > 0);
  for (const rule of rules) {
    assert.ok(rule.from.startsWith("/"), `source must be a path: ${rule.from}`);
    assert.ok(rule.to.startsWith("/"), `destination must be a path: ${rule.to}`);
    assert.ok(REDIRECT_STATUSES.has(rule.status));
  }
});
