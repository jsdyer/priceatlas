"""Read the federal 2025–26 weekly basket tables without fetching during normal builds."""
import argparse
import csv
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import unicodedata
from urllib.request import urlopen

from grocery_guides import BASE, record_shell

DATA = Path(__file__).resolve().parents[1] / "data" / "northern-food-basket.json"
PATH = "northern-food-basket/"
SOURCE = "https://www.nutritionnorthcanada.gc.ca/eng/1791378570955/1791378626803"
MONTHS = ["March 2011"] + [month + " 2025" for month in
          "March April May June July August September October November December".split()] + [
          "January 2026", "February 2026", "March 2026"]
CAPTURE = "bccde32e42ae3cc0dcdcec77c2f05aab3021ff14cf889cbcb7b3dc4ca58633e1"


def slug(name):
    value = unicodedata.normalize('NFD', name).encode('ascii', 'ignore').decode()
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def as_int(cell):
    if cell == 'not availablen/a':
        return None
    if not cell.isdigit():
        raise ValueError('Review unexpected amount ' + cell)
    return int(cell)


class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables = []
        self.region = "National Average"
        self.in_table = False
        self.content = None

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.in_table = True
            self.tables.append((self.region, []))
        if tag == "tr" and self.in_table:
            self.tables[-1][1].append([])
        if tag == 'summary' or (self.in_table and tag in ('th', 'td')):
            self.content = []

    def handle_data(self, data):
        if self.content is not None:
            self.content.append(data)

    def handle_endtag(self, tag):
        if tag == "table":
            self.in_table = False
        if self.content is not None and tag in ('summary', 'th', 'td'):
            text = ' '.join(''.join(self.content).split())
            if tag == 'summary':
                self.region = text
            else:
                self.tables[-1][1][-1].append(text)
            self.content = None


def transform(raw):
    parser = Tables()
    parser.feed(raw.decode("utf-8-sig"))
    parser.close()
    if len(parser.tables) != 15:
        raise ValueError("Review missing or extra regional tables")
    records = []
    for region, rows in parser.tables:
        if (len(rows) < 3 or len(rows[0]) != 5 or rows[0][-1] != "Annual Price Submission Coverage (%)"
                or rows[1][:14] != MONTHS or len(rows[1]) != 18):
            raise ValueError("Review month order and coverage headers")
        for row in rows[2:]:
            if len(row) != 20:
                raise ValueError("Review incomplete basket row")
            name = row[0]
            key = 'average' if region == "National Average" else basket_id(name)
            records.append(dict(id=key, name=name, region=region, coverage=as_int(row[-1]),
                                costs=[as_int(cell) for cell in row[1:15]]))
    return validate(records)


def validate(records):
    if len(records) != 125 or len({r['id'] for r in records}) != 125:
        raise ValueError("Expected the program average and 124 unique places")
    if records[0]['id'] != 'average' or records[0]['costs'][-1] != 600:
        raise ValueError('Review the published program average')
    for r in records:
        c = r['coverage']
        if c is not None and (type(c) is not int or not 0 <= c <= 100):
            raise ValueError("Review annual submission coverage")
        if len(r['costs']) != len(MONTHS) or any(
                n is not None and (type(n) is not int or n <= 0) for n in r['costs']):
            raise ValueError("Unexpected weekly price")
    if [sum(r['costs'][i] is not None for r in records[1:]) for i in range(14)] != [63]+[87]*13:
        raise ValueError("Review missing prices")
    return records


def digest(records):
    canonical = json.dumps(sorted(records, key=lambda r:r['id']), sort_keys=True).encode()
    return sha256(canonical).hexdigest()


def checked(records):
    validate(records)
    if digest(records) != CAPTURE:
        raise ValueError("Weekly basket differs from the reviewed source")
    return records


def basket_id(name):
    main = name.split(' (')[0].strip()
    alias = {'Cape Dorset':'Kinngait', 'Hall Beach':'Sanirajak', 'La Romaine':'Gethsémani',
             'Wekweètì':'Wekweti'}
    return slug(alias.get(main, main))


def rate_links(records):
    """Match reviewed names to the shipment tool and check every join in both directions."""
    from nunavut_common import slug as shipment_slug
    rates = json.loads(DATA.with_name('nutrition-north.json').read_bytes())['rows']
    matches = {(basket_id(name), region):
               (basket_id(name) if region == 'Nunavut' else shipment_slug(name+' '+region))
               for region, name, *_ in rates}
    if len(matches) != len(rates) or set(matches) != {(r['id'],r['region']) for r in records[1:]}:
        raise ValueError('Review community names on the Nutrition North map')
    return {key: value for (key, region), value in matches.items()}


def publish(stage):
    rows = checked(json.loads(DATA.read_bytes()))
    shipment = rate_links(rows)
    folder = stage / PATH
    folder.mkdir(exist_ok=True)
    with (folder/'weekly-costs.csv').open('w', encoding='utf-8-sig', newline='') as f:
        out = csv.writer(f)
        out.writerow(['Province or territory','Community or program average',
                      *(m+' weekly CAD' for m in MONTHS),'Annual submission coverage 2025–26 (%)','Source'])
        for r in rows:
            out.writerow([r['region'],r['name'],*r['costs'],r['coverage'],SOURCE])
    meta = json.dumps(dict(rows=rows, months=MONTHS, source=SOURCE, shipment=shipment),
                      ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    schema = json.dumps({
        "@context": "https://schema.org", "@type": "Dataset",
        "name": "Cost of the Revised Northern Food Basket in 2025–2026",
        "description": "Weekly estimates in Canadian dollars for a reference family of four, including an earlier March 2011 comparison and annual price submission coverage.",
        "creator": {"@type": "Organization", "name": "Nutrition North Canada"},
        "url": BASE + PATH, "isBasedOn": SOURCE,
        "temporalCoverage": ["2011-03", "2025-03/2026-03"],
        "distribution": {"@type": "DataDownload", "encodingFormat": "text/csv",
                         "contentUrl": BASE + PATH + "weekly-costs.csv"},
    }, ensure_ascii=False)
    title = 'A week of groceries for four in the North'
    desc = ('Compare estimated weekly grocery costs across northern communities. '
            'See how much of each basket came from retailer price submissions.')
    body = f'''<div class="rnfb">
<div class="sky" aria-hidden="true">
  <svg viewBox="0 0 270 151" fill="none" stroke-width="3.5" stroke="#382039" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="140" cy="137" rx="110" ry="7" stroke="none" fill="#eadac1"/>
    <g class="shine"><path d="M24 46v24M12 58h24M236 13v18M227 22h18M244 69v12M238 75h12"/></g>
    <path fill="#ffc353" d="M87 105 49 37Q44 24 57 19T77 30L108 98Z"/>
    <path d="m58 51 8-11m2 27 8-12m0 27 8-13"/>
    <path fill="#fc775d" d="M135 70c-21-33-65-10-43 24s46 19 43-24Z"/>
    <path fill="#6cb18a" d="M104 55q-19-10-10-29 16 5 10 29Zm0 0 8-14"/>
    <path fill="#dcf3f3" d="M121 77V30l10-13h29l14 15v48Z"/>
    <path fill="#62abc0" d="M121 33h53m-38 0 10-16m-10 17v49"/>
    <path fill="#ffab42" d="M173 86l5-37q3-16 20-11t7 23l-27 30Z"/>
    <path fill="#83c990" d="M195 39q-6-25 5-30 8 8 1 21 13-19 23-8-3 11-18 18Z"/>
    <path fill="#ffa35a" d="M58 74h164l-18 55q-2 5-9 5H82q-6 0-8-5Z"/>
    <path fill="#ffdd92" d="M52 67h176v13H52Z"/>
    <path d="m88 93 5 27m18-27 3 27m23-27v27m22-27-3 27m28-27-4 27"/>
    <g class="tag"><path d="m197 71 11 17"/><path fill="#a1e3c7" d="m192 88 23-6 23 33-27 17-22-34Z"/>
      <circle cx="200" cy="94" r="2" fill="#382039"/><path d="M215 100q-13 4-6 9c5 1 11-8 14-1q1 5-8 9m-6-18 12 19"/>
    </g>
  </svg>
</div>
<p class="kicker">Nutrition North Canada · Revised Northern Food Basket</p>
<h1>{title}</h1>
<p>Compare the estimated cost of the same nutritious diet for a reference family of four. Prices are in Canadian dollars per week.</p>
<p class="support">No CoolCode account · No ads · <a href="/about/#our-commitments">How CoolCode works</a></p>
<div id="basket-app" hidden>
<section id="comparison" aria-label="Compare two communities">
  <div class="when"><label>Basket month<select id="month"></select></label>
    <button id="swap">Swap places</button><a href="#directory">Browse all {len(rows)-1}</a></div>
  <div class="places">
    <article class="cost side-a"><label>First place<select id="first"></select></label><div id="cost-a"></div></article>
    <article class="cost side-b"><label>Second place<select id="second"></select></label><div id="cost-b"></div></article>
  </div>
  <div class="difference"><p id="gap" role="status"></p><a id="permalink" href="#comparison">Link to this comparison</a></div>
  <p class="support" id="coverage-note">Coverage is the annual average share of item prices supplied by retailers in 2025–26. Nutrition North estimates missing item prices. A dash means the program published no weekly estimate.</p>
  <div class="jump"><button id="example">Iqaluit vs Old Crow</button><button id="average">Compare with program average</button></div>
</section>
<section aria-labelledby="history-title">
  <h2 id="history-title">Follow the weekly cost, month by month</h2>
  <p id="legend"></p><div id="timeline"></div>
  <p class="support">Choose a pair of bars to see that month above. Each pair uses the same scale from $0. March 2011 is a separate reference in the month menu.</p>
  <p id="evidence"></p>
</section>
<section id="directory">
  <h2>All {len(rows)-1} communities</h2>
  <p id="scope"></p>
  <div class="browse"><label>Search the tables<input id="query" type="search" placeholder="Place or region"></label>
   <label>Order by<select id="sort"><option value="name">Community</option><option value="high">Highest cost</option><option value="low">Lowest cost</option><option value="coverage">Submission coverage</option></select></label>
   <label>Replace<select id="replace"><option value="first">First place</option><option value="second">Second place</option></select></label>
  </div>
  <p class="support" id="count" role="status"></p>
  <div id="directory-rows"></div>
</section>
</div>
<p id="fallback">In March 2026, the estimated weekly cost was $591 in Iqaluit and $778 in Old Crow, a $187 difference. Annual submission coverage was 87% and 52%, respectively. Enable JavaScript to compare other places.</p>
<section class="notes">
<h2>Read the source tables</h2>
<p><a href="{SOURCE}">Nutrition North Canada’s 2025–26 report</a> · <a href="./weekly-costs.csv" download>Download all 15 tables as one CSV</a></p>
<p>The report gives a weekly estimate for each month from March 2025 through March 2026, plus March 2011 where available. Annual coverage applies to the 2025–26 reporting year only. We keep missing costs blank in the CSV. The program average comes directly from the report’s national table for eligible communities with pricing data.</p>
<p>Gaps can reflect seasonal eligibility, a lack of registered local stores or insufficient price data. The basket cannot describe individual diets, harvesting or every way people get food.</p>
<p><a id="shipment" href="../nutrition-north/">Compare shipment subsidies</a> · <a href="../nunavut-food-price-survey/">Nunavut’s separate 24-item shelf survey</a></p>
<p class="support">Federal table updated October 9, 2026 · Snapshot checked December 24, 2026 · Search stays on your device. Shared links include the two places and month.</p>
</section>
<script type="application/json" id="basket-data">{meta}</script>
<script type="module" src="./app.mjs"></script></div>'''
    page = record_shell(title, desc, PATH, body).replace(
        '</head>', f'<link rel="stylesheet" href="./style.css"><script type="application/ld+json">{schema}</script></head>')
    (folder/'index.html').write_text(page,encoding='utf-8')
    return BASE+PATH


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--input', type=Path, help='Read a saved HTML source')
    args = cli.parse_args()
    if args.input:
        raw = args.input.read_bytes()
    else:
        with urlopen(SOURCE, timeout=45) as response:
            raw = response.read()
    rows = transform(raw)
    print(len(rows), 'rows including the program average. SHA-256', digest(rows))
    DATA.write_text(json.dumps(checked(rows), ensure_ascii=False, indent=2)+'\n',encoding='utf-8')
