import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {currentChart, historicalReceipt, pantryLink, inflationLink, validPantryReceipt} from "../web/connections.mjs";
test("transfer full supported baskets, including the StatCan survey identifiers", () => {
  const target = new URL(pantryLink("survey","1999-01","2002-01",{v735174:2,v735169:0}));
  assert.equal(target.pathname,"/pantryprices/");
  assert.equal(target.search,"");
  assert.equal(target.hash,"#receipt=1&s=survey&p=1999-01&c=2002-01&q=v735174.2");
  assert.equal(pantryLink("survey","1999-01","2002-01",{v735174:2,v735201:1}),null);
  assert.equal(pantryLink("urban","1959","1960",{eggs:1}),null);
  assert.equal(pantryLink("yearbook","1935","2008",{}),null);
});
test("give the CPI calculator the original unrounded amount and year pair", () => {
  const target = new URL(inflationLink(1171,"1940","1959"));
  assert.equal(target.search,"");
  assert.equal(target.hash,"#receipt=1171&from=1940&to=1959");
  assert.match(inflationLink(100,"1995-01","1995-08"),/to=latest$/);
  for (const n of [null, 1.2, 0, -1]) assert.equal(inflationLink(n,"1947","1970"),null);
});

test("a Pantry Prices import needs every selected package in both periods", () => {
  const row={eggs:[480]};
  const data={urban:{items:{eggs:[]},periods:{1914:row,1935:row,1947:{}}}};
  const match=(q,other=1935)=>validPantryReceipt(new URLSearchParams({s:"urban",p:1914,c:other,q}),data,99);
  assert.equal(match("eggs.2"),true);
  assert.equal(match("eggs.2",1947),false);
  assert.equal(match("eggs.2,bread.1"),false);
  assert.equal(match("eggs.1,eggs.1"),false);
});


test("the historical shortcuts use observed units and open the matching modern chart", () => {
  for (const product of ["v1353834290", "v1353834287", "v1353834283", "v1353834280",
                         "v1353834326", "v1353834329", "v1353834330"]) {
    const {href} = historicalReceipt(product);
    const params = new URLSearchParams(href.split("#")[1]);
    const collection = params.get("s");
    const data = JSON.parse(readFileSync(new URL("../web/data/"+collection+".json", import.meta.url)));
    const [item, count] = params.get("q").split(".");
    assert.equal(count, "1");
    for (const date of [params.get("p"), params.get("c")])
      assert.ok(data.periods[date][item][0] > 0);
    assert.equal(currentChart(collection, item).href, "../?product="+product+"&areas=CA#plot");
  }
  assert.equal(historicalReceipt("v123"), null);
  assert.equal(currentChart("unknown", "eggs"), null);
  assert.equal(currentChart("survey", "eggs"), null);
});
