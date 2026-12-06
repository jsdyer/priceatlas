import { element, get } from './series.mjs';

const monthName = new Intl.DateTimeFormat('en-CA', {month:'long', year:'numeric', timeZone:'UTC'});
const dollars = new Intl.NumberFormat('en-CA', {style:'currency', currency:'CAD'});
const money = cents => dollars.format(cents / 100);
export const monthLabel = month => monthName.format(new Date(month + '-01T00:00:00Z'));

// Rank the cents that visitors can see. Keep unrounded values for exports and history.
const centsFormat = new Intl.NumberFormat('en-CA', {useGrouping:false, maximumFractionDigits:2});
export function comparePrices(tracks) {
  const rows = tracks.map(({label, values:[value]}) => ({
    label, cents: Number.isFinite(value) ? Math.round(Number(centsFormat.format(value)) * 100) : null,
  })).sort((a,b) => (a.cents ?? Infinity) - (b.cents ?? Infinity) || a.label.localeCompare(b.label, 'en-CA'));
  const priced = rows.filter(row => row.cents !== null);
  const low = priced[0]?.cents;
  const high = priced.at(-1)?.cents;
  let summary;
  if (!priced.length) summary = 'No selected area has a published price this month.';
  else if (priced.length === 1) summary = priced[0].label + ' averaged ' + money(low) + '.';
  else if (low === high) summary = 'All ' + priced.length + ' published averages match to the cent at ' + money(low) + '.';
  else {
    const unique = priced[1].cents !== low && priced.at(-2).cents !== high;
    const percent = low ? ' (' + ((high-low)*100/low).toLocaleString('en-CA',{maximumFractionDigits:1}) + '%)' : '';
    summary = unique ? priced.at(-1).label + ' averaged ' + money(high-low) + percent + ' more than ' + priced[0].label + '.'
      : 'The highest average was ' + money(high-low) + percent + ' above the lowest.';
  }
  return {rows, low, high, summary};
}

export function showMonth(tracks, months, index, available) {
  const {rows, low, high, summary} = comparePrices(tracks);
  get('single-date').textContent = monthLabel(months[index]);
  get('previous-month').disabled = index === 0;
  get('next-month').disabled = index === months.length - 1;
  const count = Math.min(12, index+1);
  get('show-history').disabled = count < 2 || !available;
  get('show-history').textContent = count < 2 ? 'First month in the series'
    : available ? 'See ' + count + ' months of history' : 'No prices in these ' + count + ' months';
  get('month-summary').textContent = summary;
  get('price-order').replaceChildren(...rows.map(({label,cents}) => {
    const row = element('li');
    const name = element('span',label);
    if (cents !== null && high > low && (cents === low || cents === high)) {
      name.append(' ',element('small',cents === low ? 'Lowest' : 'Highest'));
    }
    const bar = element('span');
    bar.className = 'price-track';
    bar.setAttribute('aria-hidden','true');
    if (cents !== null) {
      const fill = element('span');
      fill.style.width = (high ? 100*cents/high : 0) + '%';
      bar.append(fill);
    } else row.className = 'unpriced';
    row.append(name,bar,element('strong',cents === null ? 'Not published' : money(cents)));
    return row;
  }));
}
