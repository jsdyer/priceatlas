import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (name) =>
  JSON.parse(
    readFileSync(new URL("../web/data/" + name + ".json", import.meta.url)),
  );
import { basket, quantities, change, choices } from "../web/model.mjs";
test("matched Year Book receipts and exact fractional arithmetic", () => {
  const d = read("yearbook"),
    q = Object.fromEntries(Object.keys(d.items).map((k) => [k, 1]));
  assert.deepEqual(
    Object.values(d.periods).map((p) => basket(p, q).total),
    [3150, 55040],
  );
  assert.equal(basket({ new: [73] }, { new: 3 }).total, 219);
  assert.equal(basket({}, { new: 1 }).total, null);
  assert.deepEqual(quantities("new.2,bad.1,new.-1", { new: true }, 99), {
    new: 2,
  });
  assert.equal(change(5, 10, 30), 15);
});
test("CPI coverage starts in 1914 and all quiz choices are distinct", () => {
  for (const k of Object.keys(read("settings").shelves))
    for (const p of Object.keys(read(k).periods))
      if (k === "family" && p === "1913") assert.equal(read("cpi")[p], undefined);
      else assert.ok(read("cpi")[p.slice(0, 4)] > 0);
  const v = choices(["1", "2", "2", "3", "4"], "2");
  assert.equal(new Set(v).size, 4);
  assert.ok(v.includes("2"));
});
