// /taksit sayfasi ile ana sayfa taksit bolumu ayni vade oranlarini kullanmali.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { readAppSource } = require("../asset-version");

const ROOT = path.join(__dirname, "..", "..");
const grab = (src, name) => {
  const m = src.match(new RegExp(name + "\\s*=\\s*(\\{[^}]*\\})"));
  assert.ok(m, name + " bulunamadi");
  return JSON.parse(m[1].replace(/(\d+)\s*:/g, '"$1":'));
};

test("taksit: /taksit ve ana sayfa vade oranlari ayni", () => {
  const page = grab(fs.readFileSync(path.join(ROOT, "taksit", "taksit.js"), "utf8"), "var VADE");
  const home = grab(readAppSource(ROOT), "const TAKSIT_VADE");
  assert.deepStrictEqual(home, page);
});

test("taksit: hesap ornegi (36.500 TL, 2 ay %9 -> 40.100 TL)", () => {
  const r = 0.09, p = 36500, a = p * r;
  assert.strictEqual(Math.ceil((p + a + a * r) / 100) * 100, 40100);
});
