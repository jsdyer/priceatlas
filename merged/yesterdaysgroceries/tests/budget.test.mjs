import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { challenge, toggle, cents } from "../web/budget-model.mjs";

const read = name => JSON.parse(readFileSync(new URL("../web/data/" + name + ".json", import.meta.url)));
const family = read("family"), cfg = read("settings").budgetGame;
const play = (keys, year="1927") => challenge(family, cfg, year, keys);

test("the 1927 standard budget keeps rent monthly and ranks exact tenths of cents", () => {
  const result = play(["sugar","tea"]);
  assert.deepEqual([result.food,result.total,result.monthlyRent,result.other], [11001,21201,27440,10200]);
  assert.equal(result.available,799);
  assert.equal(result.left,0);
  assert.equal(result.stars,3);
  assert.equal(play(["eggs","steak"]).stars,2);
  assert.equal(cents(play(["eggs","steak"]).left),"0.4¢");
  assert.equal(play(["bread","milk"]).stars,1);
  assert.equal(play(["coffee","tea"]).stars,0);
  assert.equal(play(["tea"]).stars,0);
});
test("every chosen year is solvable, every game price has a local illustration", () => {
  assert.deepEqual(Object.keys(family.budget),["1913","1920","1921","1922","1923","1924","1925","1926","1927"]);
  assert.deepEqual(Object.values(family.budget).map(b=>b.total),[14024,25908,22706,20877,21068,20693,21063,21471,21201]);
  for(const id in family.items) assert.ok(existsSync(new URL("../web/goods/"+id+".svg",import.meta.url)));
  for(const year in family.budget) {
    const {best,available,prices} = play([],year);
    const sums = Object.keys(prices).flatMap(a=>Object.keys(prices).filter(b=>a!==b).map(b=>prices[a][0]+prices[b][0]));
    assert.equal(best.cost,Math.max(...sums.filter(sum=>sum<=available)));
    assert.ok(Math.max(...sums)>available);
    assert.equal(play(best.keys,year).stars,3);
  }
});
test("only valid distinct picks persist and each swap removes the oldest",()=>{
  for(const q of [["milk","milk"],["bogus"],["tea","bread","eggs"],["constructor"],["__proto__"]])
    assert.deepEqual(play(q).chosen,[]);
  assert.equal(play([], "not-a-year").year,"1927");
  assert.deepEqual(toggle(["bread","butter"], "milk"),["butter","milk"]);
  assert.deepEqual(toggle(["bread","butter"], "bread"),["butter"]);
});
test("more items, tied answers, and missing values",()=>{
  const extra = structuredClone(family);
  extra.items.newTea = ["Tea","lb"];
  assert.throws(()=>challenge(extra,cfg,"1927"),/Missing price/);
  extra.periods["1927"].newTea=[716];
  assert.equal(challenge(extra,cfg,"1927",["newTea","sugar"]).stars,3);
  assert.throws(()=>challenge(extra,{...cfg,cash:{1927:21202}},"1927"),/No affordable/);
});
