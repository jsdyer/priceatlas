const $ = (id) => document.getElementById(id);
const money = (c) =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(
    c / 100,
  );
const day = (s) =>
  new Date(s + "T00:00Z").toLocaleDateString("en-CA", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const access = (d) =>
  "Retrieved " +
  day(d.accessed) +
  (d.fallback ? ". The latest check failed. Showing saved figures." : ".");
const node = (name, t) => {
  const el = document.createElement(name);
  if (t != null) el.textContent = t;
  return el;
};
const unique = (a) => [...new Set(a)];
function select(id, options, want) {
  const el = $(id);
  el.replaceChildren(...options.map(([k, t]) => new Option(t, k)));
  if (options.some(([k]) => k === want)) el.value = want;
  return el.value;
}
function init(data) {
  const params = new URLSearchParams(location.search);
  function remember() {
    $("changed").hidden = true;
    history.replaceState(
      null,
      "",
      "?" +
        new URLSearchParams({
          city: $("city").value,
          period: $("period").value,
          date: $("capture").value,
          week: series[+$("week").value].date,
        }) +
        location.hash,
    );
  }
  function cities(want, capture) {
    const all = data[$("period").value].rows;
    const choices = [...new Map(all.map((r) => [r.slug, r.city]))].sort(
      (a, b) => a[1].localeCompare(b[1]),
    );
    select("city", choices, want);
    dates(capture);
  }
  function dates(want) {
    const all = data[$("period").value].rows.filter(
      (r) => r.slug === $("city").value,
    );
    select(
      "capture",
      unique(all.map((r) => r.date))
        .sort()
        .reverse()
        .map((d) => [d, day(d)]),
      want,
    );
    basket();
  }
  function basket() {
    const source = data[$("period").value];
    const rows = source.rows
      .filter(
        (r) => r.slug === $("city").value && r.date === $("capture").value,
      )
      .sort((a, b) => a.cents - b.cents);
    const min = rows[0].cents,
      max = rows.at(-1).cents;
    const verdict = {
      lowest: "GroceryPulse identifies a lowest group.",
      too_close_to_call:
        "GroceryPulse calls the lowest group too close to separate.",
      not_compared: "GroceryPulse does not name a winner here.",
    }[rows[0].result];
    $("spread").textContent =
      (rows.length === 1
        ? "One chain is listed. "
        : money(max - min) +
          " separates the highest and lowest totals across " +
          rows.length +
          " chains. ") + verdict;
    $("bars").replaceChildren(
      ...rows.map((r) => {
        const li = node("li"),
          line = node("div"),
          price = node("b", money(r.cents)),
          bar = node("meter");
        line.className = "line";
        price.className = "amount";
        line.append(node("strong", r.chain), price);
        bar.min = 0;
        bar.max = max;
        bar.value = r.cents;
        bar.setAttribute("aria-hidden", "true");
        li.append(
          line,
          bar,
          node(
            "small",
            (r.low && r.result !== "not_compared" ? "Lowest group · " : "") +
              r.observed +
              " observed, " +
              r.estimated +
              " estimated · Prices through " +
              day(r.through),
          ),
        );
        return li;
      }),
    );
    $("basket-date").textContent = access(source);
  }
  $("period").value = params.get("period") === "month" ? "month" : "week";
  cities(params.get("city") || "vancouver", params.get("date"));
  $("period").onchange = () => {
    cities($("city").value);
    remember();
  };
  $("city").onchange = () => {
    dates();
    remember();
  };
  $("capture").onchange = () => {
    basket();
    remember();
  };
  const series = data.index.rows,
    first = series[0],
    last = series.at(-1),
    ms = (r) => Date.parse(r.date);
  const xs = (r) =>
    60 + (380 * (ms(r) - ms(first))) / Math.max(1, ms(last) - ms(first));
  const lo = Math.floor(Math.min(100, ...series.map((r) => r.value)) * 2) / 2,
    hi = Math.max(
      lo + 1,
      Math.ceil(Math.max(100, ...series.map((r) => r.value)) * 2) / 2,
    );
  const ys = (n) => 180 - (150 * (n - lo)) / (hi - lo);
  const svg = $("plot");
  function shape(tag, attrs, label) {
    const n = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (label) n.textContent = label;
    svg.append(n);
    return n;
  }
  for (const v of [hi, (hi + lo) / 2, lo]) {
    shape("line", { x1: 58, x2: 445, y1: ys(v), y2: ys(v), stroke: "#d6cbd1" });
    shape("text", { x: 53, y: ys(v) + 5, "text-anchor": "end" }, String(v));
  }
  shape("line", {
    x1: 58,
    x2: 445,
    y1: ys(100),
    y2: ys(100),
    stroke: "#705562",
    "stroke-dasharray": "5 4",
  });
  shape("path", {
    d: series
      .map(
        (r, i) =>
          (i && ms(r) - ms(series[i - 1]) === 7 * 86400000 ? "L" : "M") +
          xs(r) +
          " " +
          ys(r.value),
      )
      .join(" "),
    fill: "none",
    stroke: "#853654",
    "stroke-width": 3,
  });
  const link = (r) => "https://vynn.ai/index/weekly/" + r.date;
  for (const r of series) {
    shape("circle", { cx: xs(r), cy: ys(r.value), r: 3, fill: "#853654" });
    const row = node("tr"),
      a = node("a", r.date),
      td = node("td");
    a.href = link(r);
    td.append(a);
    row.append(
      td,
      node("td", r.value.toFixed(1)),
      node("td", r.change || "—"),
      node("td", r.items?.toLocaleString("en-CA") || "—"),
    );
    $("rows").append(row);
  }
  const cursor = shape("line", {
    y1: 20,
    y2: 185,
    stroke: "#00685d",
    "stroke-dasharray": "4 3",
  });
  const dot = shape("circle", {
    r: 7,
    fill: "#00685d",
    stroke: "white",
    "stroke-width": 2,
  });
  const slider = $("week");
  slider.max = series.length - 1;
  const initial = series.findIndex((r) => r.date === params.get("week"));
  slider.value = initial < 0 ? series.length - 1 : initial;
  $("first").textContent = day(first.date);
  $("latest").textContent = day(last.date);
  $("index-date").textContent =
    "Latest week " + day(last.date) + ". " + access(data.index);
  function show() {
    const r = series[+slider.value],
      x = xs(r);
    cursor.setAttribute("x1", x);
    cursor.setAttribute("x2", x);
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", ys(r.value));
    const level = r.value.toFixed(1) + " · Week of " + day(r.date);
    $("level").textContent = level;
    slider.setAttribute("aria-valuetext", level);
    $("change").textContent = r.change
      ? r.change + " versus the previous week."
      : "No published weekly change.";
    $("matches").textContent =
      (r.setup ? "Setup week. " : "") +
      (r.items == null
        ? "No comparison count published."
        : r.items.toLocaleString("en-CA") +
          " items matched across both weeks.");
    $("release").href = link(r);
  }
  slider.oninput = () => {
    show();
    remember();
  };
  function pick(e) {
    const x = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    ).x;
    slider.value = series.reduce(
      (i, r, j) => (Math.abs(xs(r) - x) < Math.abs(xs(series[i]) - x) ? j : i),
      0,
    );
    show();
    remember();
  }
  svg.onpointerdown = pick;
  svg.onpointermove = (e) => {
    if (e.buttons === 1) pick(e);
  };
  show();
  $("changed").hidden = !(
    (params.has("date") && params.get("date") !== $("capture").value) ||
    (params.has("city") && params.get("city") !== $("city").value)
  );
  $("charts").hidden = false;
  $("status").hidden = true;
}
fetch("./data.json")
  .then((r) => {
    if (!r.ok) throw Error("Snapshot missing");
    return r.json();
  })
  .then(init)
  .catch(() => {
    $("status").textContent =
      "The charts could not load. Please reload or visit the original sources below.";
    for (const [t, h] of [
      ["GroceryPulse", "https://grocerypulse.ca/free-data"],
      ["Vynn", "https://vynn.ai/index"],
    ]) {
      const a = node("a", t);
      a.href = h;
      $("status").append(" ", a);
    }
  });

const itemFilter = document.getElementById("item-filter");
function findItems() {
  const words = itemFilter.value.trim().toLowerCase().split(/\s+/);
  let count = 0,
    total = 0;
  for (const group of document.querySelectorAll(
    "#basket-guide .contents section",
  )) {
    let matches = 0;
    for (const item of group.querySelectorAll("dl div")) {
      total++;
      const text = [
        group.querySelector("h3").textContent,
        ...Array.from(item.children, (c) => c.textContent),
      ]
        .join(" ")
        .toLowerCase()
        .replace(/(\d)\s+(?=[a-z])/g, "$1");
      item.hidden = !words.every((w) => text.includes(w));
      if (!item.hidden) matches++;
    }
    group.hidden = !matches;
    count += matches;
  }
  document.getElementById("item-count").textContent =
    count +
    " of " +
    total +
    " items" +
    (count ? "" : " · Try another word or clear the search.");
}
itemFilter.addEventListener("input", findItems);
findItems();
