// Integer thousandths of a Canadian dollar retain historical tenths of a cent.
export function basket(prices, quantities) {
  const lines = Object.entries(quantities)
    .filter(([, q]) => q > 0)
    .map(([id, q]) => ({ id, q, price: prices[id]?.[0] ?? null }));
  return {
    lines,
    total: lines.some((l) => l.price === null)
      ? null
      : lines.reduce((n, l) => n + l.price * l.q, 0),
  };
}
export function quantities(text, items, max) {
  const out = {};
  for (const entry of text.split(",")) {
    const [id, q] = entry.split(".");
    if (Object.hasOwn(items, id) && Number.isInteger(+q) && +q > 0 && +q <= max)
      out[id] = +q;
  }
  return out;
}
export const change = (n, from, to) => (n * to) / from;
export const money = (n) =>
  n == null
    ? "Unavailable"
    : (n / 1000).toLocaleString("en-CA", {
        style: "currency",
        currency: "CAD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
export const sample = (arr) => arr[Math.floor(Math.random() * arr.length)];
export function shuffled(values) {
  const a = [...values];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function choices(years, year) {
  return shuffled([
    year,
    ...shuffled([...new Set(years)].filter((y) => y !== year)).slice(0, 3),
  ]);
}
