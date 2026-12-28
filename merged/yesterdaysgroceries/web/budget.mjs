import { $, box, el, button, link, options } from "./common.mjs";
import { money } from "./model.mjs";
import { challenge, cents, exact, cashLabel, toggle } from "./budget-model.mjs";
import { inflationLink } from "./connections.mjs";

function label(state, name) {
  const { left, stars, chosen, best, spent } = state;
  if (!chosen.length) return "Pick a grocery to get started.";
  if (left < 0) return "Over by " + cents(left) + ". Tap a ticked item to put it back.";
  if (chosen.length === 1) return "Now pick another item for " + cents(left) + " or less.";
  if (stars === 3) return left === 0 ? "A perfect fit! Every last tenth of a cent." :
    "Best pair! Nobody can spend more and stay under budget.";
  return "That fits! Can you spend " + cents(best.cost - spent) + " more? Tap a new item to swap out " + name(chosen[0]) + ".";
}

export function budgetGame(data, cfg) {
  const name = key => data.items[key][0];
  const years = Object.keys(data.budget).reverse();
  const medals = new Set();
  let state;
  const cards = new Map();
  const stateLink = () => ({
    budget: state.year,
    ...(state.chosen.length ? {pick: state.chosen.join(",")} : {}),
    ...($("archiveCheck").open ? {check: "oats"} : {}),
  });
  const paint = ids => {
    state = challenge(data, cfg, state.year, ids);
    const {year, spent, chosen, left, available, total, prices, stars, best} = state;
    const hash = new URLSearchParams(stateLink());
    history.replaceState(null, "", "#" + hash);
    $("shared").textContent = "";
    $("tally").textContent = cents(left) + (left < 0 ? " over" : " left");
    $("wallet").classList.toggle("broke", left < 0);
    $("spent").style.width = Math.min(100, spent / available * 100) + "%";
    $("stamp").textContent = chosen.length === 2 ? "★".repeat(stars) + "☆".repeat(3 - stars) : chosen.length + " / 2";
    $("stamp").setAttribute("aria-label", chosen.length === 2 ? stars + " stars out of 3" : chosen.length + " items picked");
    $("verdict").textContent = label(state, name);
    $("picked").textContent = chosen.map(k => name(k) + " " + cents(prices[k][0])).join(" + ");
    $("weekTotal").textContent = exact(total + spent);
    $("weekExtras").textContent = exact(spent);
    $("undoBudget").disabled = !chosen.length;
    $("budgetHint").hidden = true;
    $("hintBudget").disabled = stars === 3;
    $("hintBudget").textContent = "Hint";
    for (const [key, card] of cards) {
      card.setAttribute("aria-pressed", String(chosen.includes(key)));
      card.querySelector("b").textContent = cents(prices[key][0]);
    }
    if (stars === 3) medals.add(year);
    $("roundCount").textContent = medals.size + " of " + years.length + " years solved";
    $("nextBudget").textContent = medals.size === years.length ? "Play again" : "Next round →";
    const target = year === cfg.start ? years.at(-1) : cfg.start;
    $("reprice").hidden = !chosen.length;
    $("reprice").href = "#" + new URLSearchParams({
      s: "family", p: year, c: target, q: chosen.map(id => id + ".1").join(",")
    });
    $("hintBudget").onclick = () => {
      const hint = $("budgetHint");
      if (hint.hidden) {
        hint.hidden = false;
        hint.textContent = "Start with " + name(best.keys[0]) + ". What fits alongside it?";
        $("hintBudget").textContent = "Show best pair";
      } else {
        hint.textContent = best.keys.map(k => name(k) + " " + cents(prices[k][0])).join(" + ") +
          " leaves " + cents(available - best.cost) + ".";
        $("hintBudget").textContent = "Hide answer";
        $("hintBudget").onclick = () => paint(chosen);
      }
    };
  };
  function round(year, picks = []) {
    state = challenge(data, cfg, year, picks);
    const {cash, food, total, monthlyRent, other, chosen, available} = state;
    $("budgetYear").value = state.year;
    $("purse").textContent = cashLabel(cash);
    $("weekYear").textContent = state.year;
    $("weekBase").textContent = exact(total);
    $("baseCost").textContent = exact(total);
    $("weekFood").textContent = exact(food);
    $("weekOther").textContent = exact(other);
    $("leftStart").textContent = cents(available);
    $("monthRent").textContent = money(monthlyRent);
    $("budgetSource").textContent = "Canada Year Book 1927/28 · " + state.year + " column →";
    $("budgetSource").href = data.source;
    $("budgetCpi").hidden = state.year === "1913";
    $("budgetCpi").href = inflationLink(total, state.year, state.year);
    $("foodPart").style.width = food / total * 100 + "%";
    for (const row of $("historyWeek").children)
      row.setAttribute("aria-pressed", String(row.dataset.year === state.year));
    paint(chosen);
  }
  function jump(year) {
    round(year);
    $("budgetYear").focus({preventScroll:true});
    $("budgetBoard").scrollIntoView({block:"start"});
  }
  for (const [key, [title, unit]] of Object.entries(data.items)) {
    const card = button("", () => paint(toggle(state.chosen, key)), "grocery");
    card.dataset.key = key;
    const icon = el("span", null, "packet");
    icon.setAttribute("aria-hidden","true");
    icon.style.backgroundImage = "url('./goods/" + key + ".svg')";
    card.append(icon, el("strong", title), el("small", "1 " + unit), el("b"));
    cards.set(key, card);
    $("budgetShelf").append(card);
  }
  options($("budgetYear"), years, cfg.start);
  $("budgetYear").onchange = e => round(e.target.value);
  $("undoBudget").onclick = () => paint([]);
  $("nextBudget").onclick = () => {
    if (medals.size === years.length) medals.clear();
    const i = years.indexOf(state.year);
    const next = [...years.slice(i + 1), ...years.slice(0, i + 1)].find(y => !medals.has(y));
    jump(next);
  };
  const comparisonCash = cfg.cash[cfg.start];
  const max = Math.max(comparisonCash, ...years.map(y => data.budget[y].total));
  $("historyWeek").style.setProperty("--cashLine", 100 * comparisonCash / max + "%");
  for (const year of years.slice().reverse()) {
    const {total, food} = data.budget[year];
    const row = button("", () => jump(year));
    row.dataset.year = year;
    const bar = box("span", "parts", el("i"));
    bar.style.width = total / max * 100 + "%";
    bar.firstChild.style.width = food / total * 100 + "%";
    const change = comparisonCash - total;
    const diff = money(Math.abs(change)) + (change < 0 ? " short" : " left");
    row.append(el("strong", year), box("span", "extent",bar), el("b", money(total)),
      el("span", diff, change < 0 ? "shortfall" : "surplus"));
    row.setAttribute("aria-label", "Play " + year + ". Food " + exact(food) +
      ", rent, fuel and lighting " + exact(total - food) + ", total " + exact(total) + ". From " + money(comparisonCash) + ", " + diff);
    $("historyWeek").append(row);
  }
  return {
    stateLink,
    open(params) {
      $("archiveCheck").open = params.get("check") === "oats";
      round(params.get("budget"), params.get("pick")?.split(",") || []);
    }
  };
}
