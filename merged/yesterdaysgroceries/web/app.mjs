import { budgetGame } from "./budget.mjs";
import { currentChart, pantryLink, inflationLink, validPantryReceipt } from "./connections.mjs";
import {
  $,
  el,
  box,
  link,
  button,
  options,
  read,
  ready,
  fail,
} from "./common.mjs";
import {
  basket,
  quantities,
  change,
  money,
  sample,
  shuffled,
  choices,
} from "./model.mjs";
const table =
  "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810000201";
const cpiLink =
  "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810000501";
const date = (k) =>
  k.length === 4
    ? k
    : new Date(k + "-01T12:00:00Z").toLocaleDateString("en-CA", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
async function main() {
  const [cfg, cpi] = await Promise.all(["settings", "cpi"].map(read));
  const ids = Object.keys(cfg.shelves),
    data = Object.fromEntries(
      await Promise.all(ids.map(async (k) => [k, await read(k)])),
    );
  const base = Object.keys(cpi).sort().at(-1);
  const weekly = budgetGame(data.family, cfg.budgetGame);
  let budgeting = false;
  let id = cfg.default,
    q = {},
    periods = [],
    game = null,
    wins = 0,
    rounds = 0;
  options(
    $("shelf"),
    ids.map((k) => [k, cfg.shelves[k][0]]),
    id,
  );
  function defaults(k) {
    return Object.fromEntries(cfg.shelves[k][2].map((key) => [key, 1]));
  }
  function setup(params = null) {
    id = $("shelf").value;
    periods = Object.keys(data[id].periods).sort();
    options(
      $("period"),
      periods.map((k) => [k, date(k)]),
      (params && params.get("p")) || cfg.shelves[id][1],
    );
    options(
      $("compare"),
      periods.map((k) => [k, date(k)]),
      (params && params.get("c")) || periods.at(-1),
    );
    q =
      params && params.has("q")
        ? quantities(params.get("q"), data[id].items, cfg.maxQuantity)
        : defaults(id);
    $("filter").value = "";
    $("filterlabel").hidden = Object.keys(data[id].items).length <= 12;
    $("description").textContent = data[id].detail;
    $("slider").max = periods.length - 1;
    products();
    draw();
  }
  function products() {
    const entries = Object.entries(data[id].items).filter(([, v]) =>
      v
        .join(" ")
        .toLowerCase()
        .includes($("filter").value.trim().toLowerCase()),
    );
    $("products").replaceChildren(
      ...entries.map(([key, [name, unit]]) => {
        const qty = el("output", q[key] || 0);
        function adjust(delta) {
          q[key] = Math.max(
            0,
            Math.min(cfg.maxQuantity, (q[key] || 0) + delta),
          );
          qty.textContent = q[key];
          draw();
        }
        const minus = button("−", () => adjust(-1)),
          plus = button("+", () => adjust(1));
        minus.setAttribute("aria-label", "Remove one " + name);
        plus.setAttribute("aria-label", "Add one " + name);
        const price = el("small", null, "price");
        price.dataset.item = key;
        return box(
          "div",
          "product",
          box("div", "grow", el("b", name), el("small", unit + " · "), price),
          minus,
          qty,
          plus,
        );
      }),
    );
    if (!entries.length)
      $("products").append(
        el("p", "No matching groceries in this collection. Try another word."),
      );
    prices();
  }
  function prices() {
    for (const p of document.querySelectorAll(".price"))
      p.textContent = money(
        data[id].periods[$("period").value][p.dataset.item]?.[0],
      );
  }
  function receipt(k, period, qty, hidden) {
    const d = data[k],
      p = d.periods[period],
      b = basket(p, qty),
      r = $("receipt");
    r.replaceChildren(
      el("div", "✳  COOLCODE  ✳", "stamp"),
      el("h2", hidden ? "Mystery shopping trip" : date(period)),
      el("p", "CANADA   /   CAD", "centre"),
    );
    if (!b.lines.length) r.append(el("p", "Add a grocery from the shelves."));
    for (const l of b.lines) {
      const [name, unit] = d.items[l.id],
        url = p[l.id]?.[1] || d.source || table;
      const label = hidden ? el("span", name) : link(name, url);
      const exact =
        l.price == null
          ? "missing"
          : l.price % 10
            ? (l.price / 10).toFixed(1) + "¢"
            : money(l.price);
      const ref = hidden
        ? ""
        : p[l.id]?.[1]
          ? " · PDF p. " + url.split("#page=")[1]
          : d.rows ? " · " + d.rows[l.id] : " · " + l.id;
      r.append(
        box(
          "div",
          "line",
          box(
            "div",
            "",
            label,
            el("small", l.q + " × " + unit + " @ " + exact + ref),
          ),
          el("b", l.price === null ? "—" : money(l.q * l.price)),
        ),
      );
    }
    r.append(
      box(
        "div",
        "line total",
        el("strong", "TOTAL"),
        el("strong", money(b.total)),
      ),
      el("div", null, "barcode"),
      el(
        "p",
        hidden
          ? "CAN YOU DATE THIS RECEIPT?"
          : "RECONSTRUCTED FROM AVERAGE PRICES",
        "centre fine",
      ),
    );
    return b;
  }
  function draw() {
    $("original").hidden = budgeting;
    $("budgetBoard").hidden = !budgeting;
    $("budgetTab").setAttribute("aria-pressed", String(budgeting));
    const playing = !!game;
    $("controls").hidden =
      $("trail").hidden =
      $("comparebox").hidden =
      $("share").hidden =
        playing;
    $("work").classList.toggle("playing", playing);
    $("game").hidden = !playing;
    $("shop").setAttribute("aria-pressed", String(!playing && !budgeting));
    $("play").setAttribute("aria-pressed", String(playing));
    if (budgeting) return;
    if (playing) {
      receipt(game.id, game.p, game.q, !game.answered);
      return;
    }
    const period = $("period").value,
      c = $("compare").value,
      d = data[id];
    $("slider").value = periods.indexOf(period);
    $("slider").setAttribute("aria-valuetext", date(period));
    prices();
    const b = receipt(id, period, q, false),
      other = basket(d.periods[c], q).total,
      cmp = $("comparebox");
    $("jump").textContent = "View receipt · " + money(b.total);
    cmp.replaceChildren(el("h2", "The same basket in " + date(c)));
    if (b.total === null || other === null)
      cmp.append(
        el(
          "p",
          "A selected price is missing in one period. Remove that item to compare complete totals.",
        ),
      );
    else {
      const diff = other - b.total;
      cmp.append(
        el("strong", money(other), "big"),
        el(
          "p",
          diff === 0
            ? "Same total."
            : money(Math.abs(diff)) +
                (diff > 0 ? " more" : " less") +
                " than " +
                date(period) +
                ".",
        ),
      );
      if (b.total % 10 || other % 10)
        cmp.append(el("small", "We subtract before rounding to cents. Displayed totals can differ by a cent."));
    }
    const charts = b.lines.map(row => currentChart(id, row.id)).filter(Boolean);
    if (charts.length) {
      const modern = box("nav", "current-charts", el("b", "Recent Canadian prices"));
      modern.setAttribute("aria-label", "Open a Price Atlas chart");
      for (const chart of charts) modern.append(link(chart.label, chart.href));
      modern.append(el("small", "New survey. Products, packages and coverage can differ."));
      cmp.append(modern);
    }
    const from = cpi[period.slice(0, 4)];
    if (from && b.total !== null)
      cmp.append(
        link(
          "In " +
            base +
            " buying power, the " +
            date(period) +
            " total equals " +
            money(change(b.total, from, cpi[base])) +
            ".",
          cpiLink,
        ),
        el(
          "p",
          "Annual CPI calculation uses the unrounded total × " +
            cpi[base] +
            " ÷ " +
            from +
            ".",
          "sub",
        ),
      );
    if (b.lines.length && b.total !== null && other !== null) {
      const pantry = pantryLink(id, period, c, q);
      if (pantry)
        cmp.append(box("p", "", link("See each price change in Pantry Prices →", pantry)));
    }
    const purchasingPower = from && cpi[c.slice(0, 4)] && inflationLink(b.total, period, c);
    if (purchasingPower) {
      const target = period.slice(0, 4) === c.slice(0, 4) ? "the latest month" : c.slice(0, 4);
      cmp.append(box("p", "", link("Convert this receipt to " + target +
        " with Inflation Basket →", purchasingPower)));
      cmp.append(el("p", "Uses Canadian all-items CPI for the receipt year. Only the amount and years travel in the link.", "sub"));
    }
    const totals = periods.map((k) => basket(d.periods[k], q).total),
      max = Math.max(1, ...totals);
    $("caption").textContent =
      "Each bar is one " +
      (period.length === 4 ? "year" : "month") +
      " in Canadian dollars, up to " +
      money(max) +
      ". Select a bar to date the receipt. Dark green marks your date. Gaps indicate missing prices.";
    $("timeline").replaceChildren(
      ...periods.map((k, i) => {
        const b = button("", () => {
          $("period").value = k;
          draw();
          $("timeline").children[i].focus({ preventScroll: true });
          $("receipt").scrollIntoView();
        });
        b.title = date(k) + " · " + money(totals[i]);
        b.setAttribute("aria-label", b.title);
        b.setAttribute("aria-pressed", String(k === period));
        b.tabIndex = k === period ? 0 : -1;
        b.onkeydown = (e) => {
          const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (step && periods[i + step]) {
            e.preventDefault();
            $("timeline").children[i + step].focus();
          }
        };
        const bar = el("i");
        bar.style.height = (100 * (totals[i] || 0)) / max + "%";
        b.append(bar);
        return b;
      }),
    );
    $("ends").replaceChildren(
      el("small", date(periods[0])),
      el("b", date(period) + " · " + money(b.total)),
      el("small", date(periods.at(-1))),
    );
  }
  function round() {
    const k = sample(
      ids.filter(
        (k) =>
          new Set(Object.keys(data[k].periods).map((p) => p.slice(0, 4)))
            .size >= 4,
      ),
    );
    const dates = Object.keys(data[k].periods),
      p = sample(dates),
      year = p.slice(0, 4);
    game = {
      id: k,
      p,
      q: Object.fromEntries(
        shuffled(Object.keys(data[k].periods[p]))
          .slice(0, 5)
          .map((key) => [key, 1]),
      ),
      answered: false,
    };
    $("hint").textContent =
      "Five published Canadian prices. Each quantity is one package.";
    $("answer").textContent = "";
    $("use").hidden = true;
    $("score").textContent = wins + " correct in " + rounds + " rounds.";
    $("choices").replaceChildren(
      ...choices(
        dates.map((v) => v.slice(0, 4)),
        year,
      ).map((y) =>
        button(y, () => {
          if (game.answered) return;
          game.answered = true;
          rounds++;
          if (y === year) wins++;
          $("answer").textContent =
            (y === year ? "Correct! " : "You chose " + y + ". ") +
            "This receipt is from " +
            date(p) +
            ". Follow each item to check the original price.";
          $("score").textContent = wins + " correct in " + rounds + " rounds.";
          $("use").hidden = false;
          for (const b of $("choices").children) {
            b.disabled = true;
            b.setAttribute("aria-pressed", String(b.textContent === year));
          }
          draw();
          $("answer").scrollIntoView({ block: "nearest" });
        }),
      ),
    );
    draw();
  }
  $("use").onclick = () => {
    const g = game;
    game = null;
    $("shelf").value = g.id;
    setup();
    q = g.q;
    $("period").value = g.p;
    products();
    draw();
  };
  const receiptState = () => ({
    s: id, p: $("period").value, c: $("compare").value,
    q: Object.entries(q).filter(([, v]) => v).map(r => r.join(".")).join(","),
  });
  function leaveBudget() {
    if (!budgeting) return;
    budgeting = false;
    history.replaceState(null, "", "#" + new URLSearchParams(receiptState()));
    $("shared").textContent = "";
  }
  $("budgetTab").onclick = () => {
    if (!budgeting) {
      if (!game) history.replaceState(null, "", "#" + new URLSearchParams(receiptState()));
      location.hash = "budget=" + cfg.budgetGame.start;
    } else $("budgetBoard").scrollIntoView();
  };
  $("shop").onclick = () => {
    leaveBudget();
    game = null;
    draw();
  };
  $("play").onclick = $("again").onclick = () => {
    leaveBudget();
    round();
    if (matchMedia("(max-width:740px)").matches) $("receipt").scrollIntoView();
  };
  $("clear").onclick = () => {
    q = {};
    products();
    draw();
  };
  $("reset").onclick = () => {
    q = defaults(id);
    $("filter").value = "";
    products();
    draw();
  };
  $("slider").oninput = () => {
    $("period").value = periods[+$("slider").value];
    draw();
  };
  $("period").onchange = $("compare").onchange = draw;
  $("filter").oninput = products;
  $("shelf").onchange = () => setup();
  function openReceipt(params) {
    game = null;
    budgeting = false;
    $("shared").textContent = "";
    $("shelf").value = ids.includes(params.get("s")) ? params.get("s") : cfg.default;
    const imported = params.get("via") === "pantryprices";
    const matched = !imported || validPantryReceipt(params, data, cfg.maxQuantity);
    setup(matched ? params : null);
    if (!matched) {
      q = {};
      products();
      draw();
      $("description").textContent = "We couldn’t match the complete Pantry Prices basket. No items were imported.";
    }
    return (imported && matched) || params.get("via") === "priceatlas";
  }
  // Pasting another receipt into this tab changes only the fragment.
  const scrollToReceipt = () => $("receipt").scrollIntoView({block: "start"});
  function openBudget(params) {
    game = null;
    budgeting = true;
    weekly.open(params);
    draw();
    ($("archiveCheck").open ? $("archiveCheck") : $("work")).scrollIntoView({block: "start"});
  }
  window.addEventListener("hashchange", () => {
    const next = new URLSearchParams(location.hash.slice(1));
    if (next.has("budget")) return openBudget(next);
    if (location.hash && !next.has("s") && !next.has("via")) return;
    const wasBudget = budgeting;
    if (openReceipt(next)) scrollToReceipt();
    else if (wasBudget) $("work").scrollIntoView({block:"start"});
  });
  const initial = new URLSearchParams(location.hash.slice(1));
  const imported = openReceipt(initial.has("budget") ? new URLSearchParams() : initial);
  ready(() => budgeting ? weekly.stateLink() : receiptState());
  if (initial.has("budget")) openBudget(initial);
  if (imported) scrollToReceipt();
}
main().catch(fail);
