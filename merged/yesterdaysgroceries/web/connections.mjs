// The two older annual tables are separate in Pantry Prices. Only transfer
// complete baskets with a published match in a single table.
const shared = {
  urban: ["bread", "butter", "flour", "sugar", "eggs"],
  yearbook: ["bacon","steak","flour","sugar","coffee","onions","potatoes","milk","eggs","butter"],
  survey: ["v735220","v735169","v735171","v735174","v735175","v735179",
           "v735181","v735182","v735189","v735192","v735193","v735200"],
};

export function pantryLink(shelf, first, second, quantities) {
  const selected = Object.entries(quantities).filter(([, n]) => n !== 0);
  if (!selected.length || !selected.every(([key, n]) =>
    shared[shelf]?.includes(key) && Number.isInteger(n) && n > 0 && n <= 99)) return null;
  if (shelf === "urban" && (first < "1960") !== (second < "1960")) return null;
  return "https://coolcode.ca/pantryprices/#" + new URLSearchParams({
    receipt: 1, s: shelf, p: first, c: second,
    q: selected.map(([key,n]) => key + "." + n).join(","),
  });
}

export function inflationLink(thousandths, period, comparison) {
  if (!Number.isSafeInteger(thousandths) || thousandths <= 0) return null;
  const from = period.slice(0, 4), to = comparison.slice(0, 4);
  return "https://coolcode.ca/inflation-basket/#" + new URLSearchParams({
    receipt: thousandths, from, to: from === to ? "latest" : to,
  });
}

// Reject a partial import if the two tools' collections ever diverge.
export function validPantryReceipt(params, collections, limit) {
  const id = params.get("s");
  if (!Object.hasOwn(shared, id) || !Object.hasOwn(collections, id)) return false;
  const shelf = collections[id], periods = [params.get("p"), params.get("c")];
  const q = new Map();
  for (const entry of (params.get("q") || "").split(",")) {
    const match = /^([a-z0-9]+)\.([1-9]\d?)$/.exec(entry);
    if (!match || q.has(match[1]) || Number(match[2]) > limit ||
        !Object.hasOwn(shelf.items, match[1]) ||
        !periods.every(date => Number.isInteger(shelf.periods[date]?.[match[1]]?.[0]))) return false;
    q.set(match[1], Number(match[2]));
  }
  return !!pantryLink(id, ...periods, Object.fromEntries(q));
}

// A shortcut to a related product, never a price splice across surveys.
// First entry for a product is its default historical example.
const atlas = [
  ["v1353834290", "Eggs", "dozen", "urban", "eggs"],
  ["v1353834290", "Eggs", "dozen", "yearbook", "eggs"],
  ["v1353834290", "Eggs", "dozen", "survey", "v735174"],
  ["v1353834287", "Butter", "454 g", "yearbook", "butter"],
  ["v1353834287", "Butter", "454 g", "urban", "butter"],
  ["v1353834287", "Butter", "454 g", "survey", "v735171"],
  ["v1353834283", "Milk", "1 L", "yearbook", "milk"],
  ["v1353834280", "Bacon", "500 g", "survey", "v735166"],
  ["v1353834326", "White bread", "675 g", "survey", "v735175"],
  ["v1353834326", "White bread", "675 g", "urban", "bread"],
  ["v1353834329", "Wheat flour", "2.5 kg", "survey", "v735179"],
  ["v1353834329", "Wheat flour", "2.5 kg", "urban", "flour"],
  ["v1353834329", "Wheat flour", "2.5 kg", "yearbook", "flour"],
  ["v1353834330", "White sugar", "2 kg", "urban", "sugar"],
  ["v1353834330", "White sugar", "2 kg", "yearbook", "sugar"],
];
const examples = {
  urban: ["1914", "1970"],
  yearbook: ["1935", "2008"],
  survey: ["1995-01", "2022-02"],
};

export function historicalReceipt(product) {
  const row = atlas.find(([vector]) => vector === product);
  if (!row) return null;
  const [, name, , s, id] = row;
  const [p, c] = examples[s];
  const params = new URLSearchParams({via:"priceatlas", s, p, c, q:id+".1"});
  const title = { "White bread": "Bread", "Wheat flour": "Flour", "White sugar": "Sugar" }[name] || name;
  return {label: title + " in " + p.slice(0,4), href:"./yesterdaysgroceries/#"+params};
}

export function currentChart(collection, key) {
  const row = atlas.find(([, , , s, id]) => collection === s && key === id);
  if (!row) return null;
  const [product, name, unit] = row;
  return {label: name + " · " + unit, href:"../?product="+product+"&areas=CA#plot"};
}
