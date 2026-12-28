"""Create printable, reproducible price comparisons from the local archive."""
from decimal import Decimal, ROUND_HALF_UP
from html import escape
import json
from urllib.parse import urlencode

ANNUAL = 'https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810000501'
MONTHLY = 'https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810000201'
STAPLES = ['bread', 'eggs', 'butter', 'flour', 'sugar']
RECEIPTS = {
    'first-world-war': ('Canadian grocery prices during the First World War',
                        'urban', '1914', '1918', STAPLES,
                        'What could a dollar buy?', 'A dollar covered these five purchases in 1914. Follow the yearly totals below to see when the dollar stopped stretching that far.'),
    '1935-vs-2008': ('What $3.15 bought in Canada in 1935 and the same groceries in 2008',
                     'yearbook', '1935', '2008', ['bacon','steak','flour','sugar','coffee','onions','potatoes','milk','eggs','butter'],
                     'Steak or coffee?', 'A kilogram of coffee cost more than a kilogram of sirloin in 1935. In 2008 their order reversed. The two observations do not tell us when the switch happened.'),
    '1960s': ('Canadian grocery prices in the 1960s, from bread to butter',
              'urban','1960','1970',STAPLES,
              'A decade with a few reversals', 'The price of a dozen eggs barely moved between the two endpoints. Look at 1962 and 1969 in the yearly totals to see why a straight line between 1960 and 1970 misses so much.'),
    'december-roast': ('A December roast dinner in Canada, 1995 versus 2017',
                       'survey','1995-12','2017-12',['v735187','v735193','v735189','v735192','v735175','v735171','v735181','v735201'],
                       'What if you leave out the roast?', 'Compare the cost of the shopping trip with and without the prime rib. This counts full grocery packages, including a bag of potatoes and a package of coffee. You may have plenty left over.'),
}


def money(n):
    return '$' + str((Decimal(n) / 1000).quantize(Decimal('.01'), rounding=ROUND_HALF_UP))


def read_line(shelf, period, key):
    row = shelf['periods'][period].get(key)
    if not row or type(row[0]) is not int or row[0] <= 0:
        raise ValueError(f'Incomplete basket at {period} for {key}')
    return row[0]


def date_text(period):
    return 'Dec ' + period[:4] if period.endswith('-12') else period


def receipt_link(collection, first, second, keys):
    quantities = ','.join(f'{k}.1' for k in keys)
    return '../../#' + escape(urlencode(dict(s=collection, p=first, c=second, q=quantities)))


def publish(stage, tool):
    def load(name):
        return json.loads((stage / f'data/{name}.json').read_text(encoding='utf-8'), parse_float=Decimal)
    cpi = load('cpi')
    root = stage / 'receipts'
    root.mkdir()
    links = []
    for slug, (title, collection, first, second, keys, question, context) in RECEIPTS.items():
        shelf = load(collection)
        start, end = date_text(first), date_text(second)
        def prices(period):
            return [read_line(shelf, period, k) for k in keys]
        earlier, later = prices(first), prices(second)
        total, final = sum(earlier), sum(later)
        original, target = cpi[first[:4]], cpi[second[:4]]
        adjusted = total * target / original
        lead = (f'These {len(keys)} groceries cost {money(total)} in {start} and {money(final)} in {end} at '
                f'{"national monthly" if collection == "survey" else "Canadian urban" if collection == "urban" else "Canada Year Book"} prices. '
                f'The same quantities cost {(final / total - 1)*100:.1f}% more.')
        rows = []
        for key, a, b in zip(keys, earlier, later):
            name, unit = shelf['items'][key]
            name = name.replace(', Table 25.b','')
            def source(period, value):
                row = shelf['periods'][period][key]
                url = MONTHLY if collection == 'survey' else row[1]
                if not url.startswith('https://'):
                    raise ValueError('Use an HTTPS publisher URL')
                amount = f'{value / 10:.1f}¢' if collection == 'urban' else money(value)
                return f'<td><a href="{escape(url)}" aria-label="{escape(name)} {date_text(period)}, {amount}, original table">{amount}</a></td>'
            series = f' · {key}' if collection == 'survey' else ''
            rows.append(f'<tr><th scope="row">{escape(name)}<small>{escape(unit)}{series}</small></th>'
                        f'{source(first,a)}{source(second,b)}<td>{b/a:.2f}×</td></tr>')
        # The annual CPI table rounds before the conversion. The separate calculator uses monthly averages.
        extra = ''
        if collection == 'yearbook':
            alt = Decimal(total) * (Decimal('1369.1') / 12) / Decimal('7.25')
            extra = (f'<p>Why does <a href="/inflation-basket/#receipt={total}&amp;from=1935&amp;to=2008">Inflation Basket</a> '
                     f'show {money(alt)}? It averages the 12 <a href="https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810000401">monthly CPI values</a> '
                     'in each year, giving 7.25 and about 114.0917. The published annual indexes here have one decimal place. Neither estimate changes the actual grocery prices.</p>')
        if collection == 'survey':
            reduced = receipt_link(collection, first, second, keys[1:])
            context += (f' Without the roast, the remaining seven items went from {money(total-earlier[0])} to {money(final-later[0])}. '
                        f'<a href="{reduced}">Open the receipt without meat</a>.')
        periods = sorted(p for p in shelf['periods'] if first <= p <= second and
                         (collection != 'survey' or p.endswith('-12')))
        history = ''
        if len(periods) > 2:
            figures = [(p, sum(prices(p))) for p in periods]
            maximum = max(n for _,n in figures)
            by_year = ''.join(f'<li><a href="{receipt_link(collection,p,second if p != second else first,keys)}">{date_text(p)}</a>'
                              f'<span aria-hidden="true"><i style="width:{100*n/maximum:.2f}%"></i></span><b>{money(n)}</b></li>'
                              for p,n in figures)
            if slug == 'first-world-war':
                over = next(p for p,n in figures if n > 1000)
                context += f' The first annual total above $1 was in {over}.'
            history = f'<section class="ledger"><h2>Same shopping list, year by year</h2><p>Choose a date to reopen its basket. Bars start at zero and show Canadian dollars at the time.</p><ul>{by_year}</ul></section>'
        route = f'receipts/{slug}/'
        related = ''.join(f'<li><a href="../{s}/">{v[0]}</a></li>' for s,v in RECEIPTS.items() if s != slug)
        q = receipt_link(collection, first, second, keys)
        desc = escape(lead)
        exact = f'${total/1000:.3f}' if total % 10 else money(total)
        link = f'<a class="reopen" href="{q}">Change quantities or print this receipt →</a>'
        detail = {'urban': 'One pound each of bread, flour, butter and sugar plus one dozen eggs. The item prices are in cents.',
                  'yearbook': 'The Canada Year Book, table 25.b, supplies the two observations.',
                  'survey': 'Statistics Canada table 18-10-0002-01. Use the vector IDs under the item names to reproduce the comparison. Both Decembers precede the May 2018 survey sample change. CPI below compares full years.'}[collection]
        html = f"""<!doctype html>
<html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · CoolCode</title><meta name="description" content="{desc}">
<link rel="canonical" href="https://coolcode.ca{tool['url']}{route}"><link rel="icon" href="../../mark.svg">
<link rel="stylesheet" href="../../common.css"><link rel="stylesheet" href="../../style.css">
<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body data-tool-id="yesterdaysgroceries"><a class="skip" href="#main">Skip to receipt</a>
<header><a href="../../"><img src="../../mark.svg" width="36" alt=""> Yesterday’s Groceries</a><nav><a href="#inflation">Buying power</a><a href="#archive">Other receipts</a></nav></header>
<main id="main" class="grocer" data-no-coolcode-discovery><div class="intro"><div class="kicker">{escape(shelf['title'])}</div>
<h1>{escape(title)}</h1><p>{desc}</p></div>
<div class="checkout"><section class="bill"><h2>The shopping list</h2>
<table><caption>One of each unit · Prices link to the original tables</caption>
<thead><tr><th scope="col">Item</th><th scope="col">{start}</th><th scope="col">{end}</th><th scope="col">Ratio</th></tr></thead>
<tbody>{''.join(rows)}</tbody><tfoot><tr><th scope="row">Total</th><td>{money(total)}</td><td>{money(final)}</td><td>{final/total:.2f}×</td></tr></tfoot></table>
<p>Ratio = later price ÷ earlier price. Prices are in Canadian currency. We add before rounding.</p>{link}</section>
<div><section><h2>{question}</h2><p>{context}</p></section>
<section id="inflation"><h2>How much was inflation?</h2>
<p>Had the basket kept pace with overall prices, it would have cost <strong>{money(adjusted)}</strong> in {second[:4]}.
The basket actually cost <strong>{money(abs(final-adjusted))} {"more" if final>adjusted else "less"}</strong> than that estimate.</p>
<p class="formula">{exact} × {target} ÷ {original} = {money(adjusted)}</p>
<p>We multiplied the original bill by the ratio of the two <a href="{ANNUAL}">annual all-items Canadian CPI values</a> (v41693271). This particular list cannot measure a typical family’s food inflation.</p>{extra}</section></div></div>
{history}<section id="sources"><h2>Where the prices came from</h2><p>{detail} {escape(shelf['detail'])}</p>
<p>Reconstructed from published averages. Actual store prices vary. Adapted from Statistics Canada under the <a href="https://www.statcan.gc.ca/en/reference/licence">Statistics Canada Open Licence</a>. <a href="../../data/{collection}.json">Price records (JSON)</a></p></section>
<section id="archive"><h2>More historical receipts</h2><ul>{related}</ul></section></main>
<footer>By Jeffrey Dyer <a href="../../">Build a different receipt</a> <a href="../../../">Price Atlas</a> <a href="https://coolcode.ca/">CoolCode.ca</a></footer></body></html>"""
        folder = root / slug
        folder.mkdir()
        (folder / 'index.html').write_text(html, encoding='utf-8')
        links.append(f'<li><a href="./{route}">{title}</a></li>')
    path = stage / 'index.html'
    path.write_text(path.read_text().replace('<!-- receipt-list -->',
                    '<section><h2>Try a historical shopping list</h2><ul>' + ''.join(links) + '</ul></section>'))
