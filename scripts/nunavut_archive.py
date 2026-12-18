"""Build a static archive with a switchable comparison of six March surveys."""
import csv
from html import escape
import json
from urllib.parse import urlencode

from grocery_guides import BASE, link, record_shell
from import_nunavut import CREDIT, TERMS, REPORT
from nunavut_common import HISTORY, NOTICE, ROUTE, options, price, slug
from import_nunavut_archive import DATA, SUMMARY, YEARS, unit, validate

ARCHIVE = "2013-to-2018/"
FILE = "nunavut-food-prices-2013-2018.csv"
BULLETIN = ("https://www.gov.nu.ca/sites/default/files/documents/2022-11/"
            "food_price_survey_-_comparison_of_24_select_food_items_statsupdate_2017_6.pdf")
WARNINGS = {
    (2017, "Qikiqtarjuaq"): "The summary gives $180.04 and the detail sheet gives $174.42.",
    (2018, "Kitikmeot"): "The summary gives $181.15 and the detail sheet gives $179.61.",
    (2018, "Iqaluit"): "The 2018 sheet lists zero for baked beans. We show the item as unavailable.",
    (2018, "Sanirajak"): "The 2018 sheet lists zero for bananas. We show the item as unavailable.",
    (2018, "Arviat"): "The sheet stores $3.37 for mushroom soup as text. The item sum differs from the total.",
    (2018, "Baker Lake"): "The sheet stores $5.14 for salmon as text. The item sum differs from the total.",
}


def archive_link(prefix, place):
    query = urlencode({"a": place, "b": "Iqaluit" if place == "Nunavut" else "Nunavut"})
    return link(prefix + ARCHIVE + "?" + query + "#history", "Earlier surveys, 2013–2018")


def measures(reference):
    return [{"name": "Published basket total", "unit": "24 items"}, *reference["products"]]


def write_rows(root, data, reference):
    with (root/FILE).open("w", newline="", encoding="utf-8") as f:
        csv_out = csv.writer(f)
        csv_out.writerow(["survey_month", "geography", "type", "source_label", "measure", "survey_size", "price_cad",
                          "sheet", "cell", "source_note", "workbook_prepared", "media_url", "source_workbook",
                          "workbook_sha256", "retrieved", "copyright", "terms"])
        for y in YEARS:
            edition = data["years"][str(y)]
            src = data["sources"][edition["source"]]
            for name, row in edition["places"].items():
                for index, product in enumerate(measures(reference)):
                    price = row["prices"][index-1] if index else row["basket"]
                    cell = row["column"] + str(index + 4) if index else row["summaryCell"]
                    sheet = row["sheet"] if index else SUMMARY
                    label = row["label"] if index else row["summaryLabel"]
                    csv_out.writerow([f"{y}-03", name, reference["places"][name]["type"], label,
                                      product["name"], unit(product, y), "" if price is None else f"{price/100:.2f}",
                                      sheet, cell, WARNINGS.get((y, name), ""), src["prepared"], src["media"],
                                      src["workbook"], src["sha256"], data["retrieved"], CREDIT, TERMS])


def write_archive(stage, reference):
    data = json.loads(DATA.read_text(encoding="utf-8"))
    validate(data, reference)
    path = ROUTE + ARCHIVE
    root = stage/path
    root.mkdir()
    write_rows(root, data, reference)
    years = data["years"]
    places = reference["places"]
    names = sorted(places, key=lambda name: (places[name]["type"], name))
    choices = []
    for i, p in enumerate(measures(reference)):
        sizes = list(dict.fromkeys(unit(p, y) for y in YEARS))
        label = p["name"] + " · " + (" / ".join(sizes) if len(sizes) == 1 else "size definition changes")
        choices.append(f'<option value="{slug(p["name"]) if i else "basket"}">{escape(label)}</option>')
    summary = []
    workbooks = []
    for key, source in data["sources"].items():
        years_used = ", ".join(yr for yr, edition in years.items() if edition["source"] == key)
        workbooks.append(f'<li>{link(source["workbook"],str(int(key)-1)+"–"+key+" workbook")} · '
                         f'{link(source["media"],"source record")} · prepared {source["prepared"]}. '
                         f'Used for {years_used}.</li>')
    for name in names:
        # Without JavaScript, each row opens the full static breakdown for that area.
        fallback = "../" + HISTORY + ("" if name == "Nunavut" else slug(name) + "/")
        row = [f'<tr><th scope="row">{link(fallback, name)}</th>']
        for y in YEARS:
            values = years[str(y)]["places"].get(name)
            note = WARNINGS.get((y, name))
            row.append('<td>' + (price(values["basket"]) if values else '—') + (' †' if note else '') + '</td>')
        summary.append("".join(row) + "</tr>")
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    title = "Nunavut grocery prices, 2013–2018"
    desc = "Compare six historical March surveys across Nunavut. Explore basket totals and 24 packages, including the ten community columns available for 2013."
    body = f"""<p>Nunavut Food Price Survey · Historical archive · No account or ads</p>
<h1>{title}</h1>
<p>Compare regular shelf prices in Canadian dollars each March. The 2013 comparison covers ten communities. The other five surveys cover all 25. The bureau started a new baseline in <a href="../">March 2025</a>.</p>
<div id="history" class="guide-card" hidden>
<div class="archive-controls">
<label>Basket or package<select id="history-item">{''.join(choices)}</select></label>
<label>First area<select id="history-a">{options(places,"Iqaluit")}</select></label>
<label>Second area<select id="history-b">{options(places,"Nunavut")}</select></label>
</div>
<p class="archive-presets"><a href="?a=Iqaluit&amp;b=Nunavut&amp;item=eggs-large#history">Try eggs in Iqaluit</a> · <a href="?a=Kugaaruk&amp;b=Rankin+Inlet#history">Compare two baskets</a> · <a id="history-share" href="#history">Link to selection</a></p>
<h2 id="history-heading"></h2>
<p id="history-result" role="status"></p>
<p id="history-warning" class="edition-warning" hidden></p>
<div id="history-chart"></div>
<p class="support">Bars start at zero. Select a year for its workbook or a price to check the source cell below.</p>
<p id="history-source" class="archive-proof" aria-live="polite"></p>
<p><a href="#matrix">All areas for this selection</a> · <a href="#sources">Sources and CSV</a></p>
</div>
<noscript><p>The table shows all published basket totals. The CSV also includes each package.</p></noscript>
<section id="matrix">
<h2>All areas by March survey</h2>
<p id="measure-name">Published basket total · 24 items</p>
<p>A dash means no price is available for this selection. See <a href="#notes">notes on entries marked †</a>.</p>
<div tabindex="0" class="archive-grid" role="region" aria-label="Scroll across for every survey year">
<table><thead><tr><th scope="col">Area</th>{''.join(f'<th scope="col">{y}</th>' for y in YEARS)}</tr></thead>
<tbody>{''.join(summary)}</tbody></table></div></section>
<section id="notes"><h2>How to read these prices</h2>
<p>Each basket includes one package of each of 24 foods. The bureau averaged regular prices from reporting stores without separating brands. It estimated some missing prices and adjusted some package sizes. Average prices are subject to revision. Frozen pizza was listed per unit through 2016. The 2017–18 workbook specifies a unit over 799 g. Read the two definitions separately.</p>
<p>March 2013 has ten community columns and a Nunavut average in the basket workbook. The revised survey report describes a broader 11-community pilot. The 2013 values cannot represent all 25 communities. We use the bureau’s own regional and territorial totals, which need not equal an average of these community figures.</p>
<p>The earlier tables use Cape Dorset for Kinngait, Hall Beach for Sanirajak, {link("https://www.gov.nu.ca/en/communities/naujaat","Repulse Bay for Naujaat")} and Baffin for Qikiqtaaluk. The export keeps the original labels.</p>
<details><summary>† Six differences to check in the source sheets</summary>
<p>We use summary totals as published. We round each package price separately to the nearest cent.</p>
<ul>{''.join(f'<li>{escape(name)}, {y} · {escape(note)}</li>' for (y,name),note in WARNINGS.items())}</ul></details>
<p>The {link(BULLETIN,"July 2017 bulletin")} gives $170.01 for the territory. The September 2018 workbook gives $171.01 for March 2017. We use that workbook for both 2017 and 2018. The early 2018 bulletin also differs from the later workbook.</p>
<p>The bureau published no 2021 results. We leave the gap after 2018 unfilled and keep the revised 2025 survey separate because its method changed. These observations cannot measure annual inflation.</p></section>
<section id="sources"><h2>Original workbooks and download</h2>
<p>{link(FILE,"Download all six March surveys (CSV)")} · Prices, package sizes, source labels, worksheets and cell references.</p>
<p>We retrieved these files on {data["retrieved"]}. We used the workbook dates printed by the Nunavut Bureau of Statistics. Where years overlap we checked the shared values and kept one observation per area and measure. The second workbook has more places for 2014. We use the 2016 edition for the shared 2015 values.</p>
<ul>{''.join(workbooks)}</ul>
<p>{link(REPORT+"#page=8","Pilot coverage")} · {link(REPORT+"#page=11","Why 2025 starts a new baseline")} · <a href="../2018-and-2025/">Compare the 2018 and 2025 snapshots</a></p>
{NOTICE}</section><script type="application/json" id="history-data">{payload}</script>
<script type="module" src="/priceatlas/nunavut-archive.mjs"></script>"""
    page = record_shell(title, desc, path, body).replace("</head>", '<link rel="stylesheet" href="/priceatlas/nunavut-archive.css"></head>')
    (root/"index.html").write_text(page, encoding="utf-8")
    return BASE + path
