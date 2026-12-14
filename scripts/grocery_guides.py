"""Publish shopping-size comparisons for staple foods from the existing StatCan snapshot."""
import json
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from html import escape
from urllib.parse import urlencode
from xml.etree import ElementTree as ET

BASE = "https://coolcode.ca/priceatlas/"
METHODOLOGY = "https://www150.statcan.gc.ca/n1/pub/62f0014m/62f0014m2022007-eng.htm"
CPI = "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810000401"
CENT = Decimal(".01")

# Keep the canonical route stable. Each conversion explicitly names its source package
# and shopping quantity, so overlapping milk sizes are never treated as one series.
# (published product, route, title, size to compare, conversion multiplier)
STAPLES = (
    ("Eggs, 1 dozen", "eggs", "Eggs", "18 eggs", Decimal(18) / 12),
    ("Milk, 4 litres", "milk-4-litres", "Milk (4 L)", "1 litre", Decimal(1) / 4),
    ("Milk, 2 litres", "milk-2-litres", "Milk (2 L)", "1 litre", Decimal(1) / 2),
    ("Butter, 454 grams", "butter", "Butter", "100 g", Decimal(100) / 454),
    ("White bread, 675 grams", "white-bread", "White bread", "100 g", Decimal(100) / 675),
    ("Ground beef, per kilogram", "ground-beef", "Ground beef", "1 lb", Decimal(".45359237")),
    ("Chicken breasts, per kilogram", "chicken-breasts", "Chicken breasts", "1 lb", Decimal(".45359237")),
    ("Roasted or ground coffee, 340 grams", "coffee", "Roasted or ground coffee", "100 g", Decimal(100) / 340),
    ("Block cheese, 500 grams", "block-cheese", "Block cheese", "100 g", Decimal(1) / 5),
    ("Potatoes, 4.54 kilograms", "potatoes-10-lb-bag", "Bagged potatoes", "1 kilogram", Decimal(1) / Decimal("4.54")),
    ("Bananas, per kilogram", "bananas", "Bananas", "1 lb", Decimal(".45359237")),
    ("White rice, 2 kilograms", "white-rice", "White rice", "1 kilogram", Decimal(1) / 2),
    ("Infant formula, 900 grams", "infant-formula", "Infant formula", "100 g", Decimal(1) / 9),
)


def amount(value):
    return f"${Decimal(str(value)).quantize(CENT, rounding=ROUND_HALF_UP):,.2f}"


def month(key):
    return date.fromisoformat(key + "-01").strftime("%B %Y")


def link(url, label):
    return f'<a href="{escape(url, quote=True)}">{escape(label)}</a>'


def place(snapshot, code):
    return snapshot["coverage"][code]["source_name"]


def path_for(slug, name, code):
    if code == "CA":
        return f"records/{slug}/"
    city_or_province = name.split(",")[0]
    return f"records/{slug}/{city_or_province.lower().replace(' ', '-')}/"


def record_shell(title, description, path, content, product_label=None):
    url = BASE + path
    trail = [("Canadian Price Atlas", BASE)]
    parts = path.strip("/").split("/")
    if len(parts) > 1:
        section = "Grocery price guides" if parts[0] == "records" else "Nunavut food price survey"
        trail.append((section, BASE + parts[0] + "/"))
    if len(parts) > 2 and product_label:
        trail.append((product_label, BASE + "/".join(parts[:2]) + "/"))
    trail.append((title, url))
    crumbs = " / ".join(link(href, label) for label, href in trail[:-1])
    schema = json.dumps({"@context": "https://schema.org", "@type": "BreadcrumbList",
                         "itemListElement": [{"@type": "ListItem", "position": n, "name": label, "item": href}
                                             for n, (label, href) in enumerate(trail, 1)]}).replace("<", r"\u003c")
    return f"""<!doctype html>
<html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} · Canadian Price Atlas</title><meta name="description" content="{escape(description, quote=True)}">
<link rel="canonical" href="{url}"><meta property="og:title" content="{escape(title, quote=True)}">
<meta property="og:description" content="{escape(description, quote=True)}"><meta property="og:url" content="{url}">
<link rel="icon" href="/priceatlas/basket.png">
<meta property="og:type" content="article"><meta property="og:image" content="{BASE}basket.webp">
<script type="application/ld+json">{schema}</script>
<link rel="stylesheet" href="/priceatlas/style.css"><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body><header class="dark"><nav class="wrap" aria-label="Main"><a class="brand" href="/priceatlas/"><img class="mini-basket" src="/priceatlas/basket.webp" width="40" height="40" alt="">Canadian Price Atlas</a>
<a href="/priceatlas/records/">Grocery price guides</a><a href="/">CoolCode.ca</a></nav></header>
<main class="wrap price-guide"><nav class="crumbs" aria-label="Breadcrumb">{crumbs}</nav>{content}</main></body></html>"""


def shelf_check(price, quantity, ratio, basis, name, period, label, key, history):
    # Multipliers express each selectable unit in the same base as the example.
    count, unit = quantity.split(" ", 1)
    if unit == "eggs":
        units = {"eggs": 1, "dozen": 12}
    elif unit == "litre":
        units = {"L": 1000, "mL": 1}
        unit = "L"
    else:
        units = {"g": 1, "kg": 1000, "lb": Decimal("453.59237")}
        if unit == "kilogram":
            unit = "kg"
    # Recover the source package size once, including 454 g and 4.54 kg packages.
    package = (Decimal(count) * units[unit] / ratio).quantize(Decimal(".00001"))
    options = "".join(f'<option value="{factor}"{" selected" if key==unit else ""}>{key}</option>'
                      for key, factor in units.items())
    return f"""<div id="shelf" hidden data-product="{escape(label)}" data-area="{escape(name)}" data-month="{key}" data-package="{package}" data-price="{price}" data-basis="{escape(basis)}">
<div class="shelf-fields">
<label>Package size<input id="size" type="number" inputmode="decimal" min="0.00001" step="any" value="{count}"></label>
<label>Unit<select id="size-unit">{options}</select></label>
<label>Store price (CAD)<input id="shelf-price" type="number" inputmode="decimal" min="0" step=".01" placeholder="Optional"></label>
</div>
<p class="shelf-result"><b>{escape(name)} · {escape(period)}</b><br><output id="shelf-result" for="size size-unit shelf-price"></output></p>
<div class="check-history" id="shelf-history" data-history="{escape(json.dumps(history))}"></div>
<small>Enter the total for one package. Brand, grade and flyer date may differ from this monthly average.</small>
<p>Check a multi-buy in <a href="/basketmath/">Basket Math</a>. Only the second button carries your price and size. Both transfers stay in this tab.</p>
<div class="quick"><button id="shelf-average" type="button">Open with average only</button>
<button id="shelf-send" type="button" disabled>Send my offer + average</button></div>
</div><script type="module" src="/priceatlas/shelf.mjs"></script>"""


def detail(snapshot, product, spec, code, paths):
    _, slug, label, quantity, ratio = spec
    series = product["regions"][code]
    latest = max(index for index, v in enumerate(series) if v is not None)
    key = snapshot["months"][latest]
    period = month(key)
    name = place(snapshot, code)
    price = series[latest]
    size = product["name"].split(", ", 1)[1]
    basis = size if size.startswith("per ") else "for " + size
    title = f"Price of {label[:1].lower() + label[1:]} in {name}"
    lead = f"{amount(price)} {basis} was the average retail price in {name} in {period}."
    equivalent = amount(Decimal(str(price)) * ratio)
    units = f'per kg · <strong>{equivalent}</strong> per lb' if quantity == "1 lb" else escape(basis)
    content = f'<h1>{escape(title)}</h1><p class="guide-answer"><strong>{amount(price)}</strong> {units} · {escape(period)} · CAD</p>'
    content += f'<p>Statistics Canada’s monthly average for {escape(product["name"])} in {escape(name)}.</p>'
    if key != snapshot["months"][-1]:
        content += f'<p>The latest table month is {month(snapshot["months"][-1])}. The last price published for this item here is from {period}.</p>'
    if snapshot["coverage"][code]["scope"] == "city":
        content += f'<p>This figure covers the city of {escape(name.split(",")[0])} only.</p>'

    search_title = title
    if quantity == "1 lb":
        search_title = f"{label} price in {name} per kg and per lb · {period}"
        lead = (f"{label} averaged {amount(price)} per kg in {name} in {period}, or about {equivalent} per lb. "
                "Check a shelf price against Statistics Canada’s monthly figures.")
    else:
        lead += f" That works out to {equivalent} for {quantity}. See monthly prices from Statistics Canada."
    prior_key = str(int(key[:4]) - 1) + key[4:]
    if prior_key in snapshot["months"]:
        prior = series[snapshot["months"].index(prior_key)]
        if prior is not None:
            change = Decimal(str(price)) - Decimal(str(prior))
            comparison = (f'{amount(abs(change))} {"higher" if change > 0 else "lower"}' if change else 'unchanged')
            percent = f' ({100*abs(change)/Decimal(str(prior)):.1f}%)' if prior and change else ''
            content += (f'<p>One year earlier, in {month(prior_key)}, the average {escape(basis)} was {amount(prior)}. '
                        f'The {period} average was {comparison}{percent}. The mix of products can change.</p>')

    areas = code + ",CA" if code != "CA" else "CA,BC,ON,NS"
    areas = ",".join(a for a in areas.split(",") if snapshot["coverage"][a]["status"] == "published")
    query = urlencode({"product": product["id"], "areas": areas, "from": snapshot["months"][max(0, latest - 35)], "through": key})
    start = max(0, latest - 11)
    history = list(zip(snapshot["months"][start:latest + 1], series[start:latest + 1]))
    content += (f'<section class="guide-card"><h2>Is your shelf price higher or lower?</h2><p id="shelf-static">At this average, '
                f'<strong>{escape(quantity)} works out to {equivalent}</strong>. Compare a shelf or flyer price for the same quantity. '
                'A different package size or brand can have a different unit price.</p>'
                f'{shelf_check(price, quantity, ratio, basis, name, period, label, key, history)}'
                f'<p>{link("/priceatlas/?" + query, "Open this item in the price chart and basket")}</p></section>')

    if slug == "eggs":
        content += f'<p>{link("/field-notes/comparing-egg-carton-prices/", "When is an 18-pack cheaper than a dozen?")} Compare the prices on two shelf labels.</p>'

    if code == "CA":
        rows = []
        for area, route in paths.items():
            if area == "CA":
                continue
            value = product["regions"][area][latest]
            rows.append(f'<tr><th scope="row">{link("/priceatlas/" + route, place(snapshot, area))}</th>'
                        f'<td>{amount(value) if value is not None else "Unpublished"}</td></tr>')
        if rows:
            content += (f'<section><h2>Compare places in {period}</h2><p>These averages use the same published package. '
                        'The brands and retailers represented can vary by place.</p><table><thead><tr><th>Place</th>'
                        '<th>Average (CAD)</th></tr></thead><tbody>' + "".join(rows) + '</tbody></table></section>')
    else:
        national = product["regions"]["CA"][latest]
        if national is not None:
            content += (f'<section><h2>How does the Canadian average compare?</h2><p>In {period}, '
                        f'the Canadian average {escape(basis)} was <strong>{amount(national)}</strong>, '
                        f'compared with <strong>{amount(price)}</strong> in {escape(name)}. Brands and retailers can differ between places.</p></section>')
        if "CA" in paths:
            content += f'<p>{link("/priceatlas/" + paths["CA"], "Compare this item across Canada")}</p>'

    rows = []
    start = max(0, latest - 12)
    maximum = max(v for v in series[start:latest+1] if v is not None) or 1
    for index in range(latest, start - 1, -1):
        value = series[index]
        cell = "Unpublished" if value is None else (
            f'{amount(value)}<span class="month-bar" aria-hidden="true" style="width:{100*value/maximum:.3f}%"></span>')
        rows.append(f'<tr><th scope="row">{month(snapshot["months"][index])}</th><td>{cell}</td></tr>')
    content += ('<section><h2>Recent published averages</h2><p>Use these monthly amounts for shopping context. '
                f'Brand mix, promotions and package sizes can change. Use the {link(CPI, "Consumer Price Index")} to measure inflation.</p>'
                f'<table><caption>CAD {escape(basis)} · bars start at zero</caption><thead><tr><th>Month</th><th>Average (CAD)</th></tr></thead><tbody>'
                + "".join(rows) + '</tbody></table></section>')
    content += (f'<section><h2>Source and coverage</h2><p>{link(snapshot["source"], "Statistics Canada table 18-10-0245-01")}, '
                f'vector {escape(product["vectors"][code])}. Source snapshot prepared {escape(snapshot["built"][:10])} UTC. '
                f'{link(METHODOLOGY, "How Statistics Canada calculates the average")}.</p>'
                f'<p>{link("/priceatlas/records/", "Browse more grocery prices")} · '
                f'{link("/pantryprices/", "Compare grocery baskets in Pantry Prices")}</p></section>')
    return record_shell(search_title, lead, paths[code], content, label if "CA" in paths else None)


def write_guides(stage, snapshot, extra_urls=()):
    products = {product["name"]: product for product in snapshot["products"]}
    locations = list(extra_urls)
    directory = []
    mapping = {}

    def publish(path, markup):
        folder = stage / path
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text(markup, encoding="utf-8")
        locations.append(BASE + path)

    for spec in STAPLES:
        source_name, slug, label, _, _ = spec
        product = products.get(source_name)
        if not product:
            continue
        paths = {code: path_for(slug, place(snapshot, code), code)
                 for code, prices in product["regions"].items()
                 if snapshot["coverage"][code]["status"] == "published" and any(value is not None for value in prices)}
        if not paths:
            continue
        mapping[product["id"]] = paths
        for code, path in paths.items():
            publish(path, detail(snapshot, product, spec, code, paths))
        links = [link("/priceatlas/" + path, place(snapshot, code)) for code, path in paths.items()]
        directory.append(f'<section id="{slug}"><h2>{escape(source_name)}</h2><ul class="guide-areas">'
                         + "".join(f'<li>{item}</li>' for item in links) + '</ul></section>')

    if directory:
        title = "Grocery prices by product and province"
        description = "Find a Canadian grocery staple, check the price of its published package in your area, and compare it with the price on a shelf or flyer."
        jump = [link("#" + item[1], item[2]) for item in STAPLES if products.get(item[0], {}).get("id") in mapping]
        content = (f'<h1>{title}</h1><p>{description}</p><ul class="guide-areas">'
                   + "".join(f'<li>{item}</li>' for item in jump) + '</ul>' + "".join(directory)
                   + ('<p><a href="../nunavut-food-price-survey/">March 2025 Nunavut community survey</a></p>' if extra_urls else "")
                   + f'<p>{link(snapshot["source"], "Source: Statistics Canada monthly retail prices")}</p>')
        publish("records/", record_shell(title, description, "records/", content))
    if locations:
        sitemap = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
        for url in sorted(locations):
            ET.SubElement(ET.SubElement(sitemap, "url"), "loc").text = url
        ET.ElementTree(sitemap).write(stage / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    return mapping
