"""Create a static regional price snapshot from Statistics Canada table 18-10-0245-01."""
from html import escape

from grocery_guides import write_guides
from grocery_watch import publish as write_watch
from north import publish as write_north
from northern_basket import publish as write_weekly_basket
from nunavut_guides import write_nunavut
from wages import publish as write_wages
from receipt import write_receipt
from cart_flip import write_cart_flip
from price_audit import review_price_rows
import argparse
from collections import defaultdict
import csv
from datetime import date, datetime, timezone
import io
import hashlib
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
from urllib.error import URLError
from urllib.request import Request, urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://www150.statcan.gc.ca/n1/tbl/csv/18100245-eng.zip"
TABLE = "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810024501"
# Geography labels remain faithful to the published coverage: the two northern
# series are cities, never territory-wide averages. NU is visible but unpublished.
AREAS = {
    "CA": ("Canada", "Canada", "national"),
    "NL": ("Newfoundland and Labrador", "Newfoundland and Labrador", "province"),
    "PE": ("Prince Edward Island", "Prince Edward Island", "province"),
    "NS": ("Nova Scotia", "Nova Scotia", "province"),
    "NB": ("New Brunswick", "New Brunswick", "province"),
    "QC": ("Quebec", "Quebec", "province"),
    "ON": ("Ontario", "Ontario", "province"),
    "MB": ("Manitoba", "Manitoba", "province"),
    "SK": ("Saskatchewan", "Saskatchewan", "province"),
    "AB": ("Alberta", "Alberta", "province"),
    "BC": ("British Columbia", "British Columbia", "province"),
    "YT": ("Yukon — Whitehorse only", "Whitehorse, Yukon", "city"),
    "NT": ("Northwest Territories — Yellowknife only", "Yellowknife, Northwest Territories", "city"),
    "NU": ("Nunavut", None, "unavailable"),
}
GEOGRAPHIES = {source: code for code, (_, source, _) in AREAS.items() if source}
NUNAVUT_SOURCE = "https://www.gov.nu.ca/en/nunavummit-kiglisiniartiit-nunavut-bureau-statistics/prices-and-cost-living-statistics"
LIMIT = 15 * 1024 * 1024
SIZE = re.compile(r", (?:(per)|(\d+(?:\.\d+)?))\s*(kilograms?|grams?|litres?|millilitres?)$", re.I)
CONVERSIONS = {
    "kilogram": (1, "kg"),
    "gram": (.001, "kg"),
    "litre": (1, "L"),
    "millilitre": (.001, "L"),
}


def fetch():
    request = Request(SOURCE, headers={"User-Agent": "CoolCode Canadian Price Atlas build (https://coolcode.ca/priceatlas/)"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=60) as connection:
                payload = connection.read(LIMIT + 1)
            if len(payload) > LIMIT:
                raise ValueError("Source ZIP exceeded the size limit.")
            return payload
        except (URLError, TimeoutError, OSError) as error:
            if attempt == 2:
                raise RuntimeError(f"Could not fetch the StatCan table: {error}") from error
            time.sleep(2 ** attempt)


def unit_size(name):
    found = SIZE.search(name)
    if not found:
        return None
    _, amount, raw_unit = found.groups()
    multiplier, unit = CONVERSIONS[raw_unit.lower().removesuffix("s")]
    quantity = round(float(amount or 1) * multiplier, 9)
    if not math.isfinite(quantity) or quantity <= 0:
        raise ValueError(f"Invalid package size in {name!r}.")
    return {"quantity": quantity, "unit": unit}


def month_range(first, last):
    year, month = map(int, first.split("-"))
    result = []
    while True:
        key = f"{year:04d}-{month:02d}"
        result.append(key)
        if key == last:
            return result
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)


def normalize(table, historical=False):
    fields = {"REF_DATE", "GEO", "Products", "UOM", "SCALAR_FACTOR", "VECTOR", "VALUE", "STATUS"}
    headers = table.fieldnames or []
    if not fields.issubset(headers) or len(set(headers)) != len(headers):
        raise ValueError("Statistics Canada CSV headers changed.")
    identities = {}
    vectors = defaultdict(dict)
    values = defaultdict(lambda: defaultdict(dict))
    groups = set()
    dates = set()
    for row in table:
        if None in row or None in row.values():
            raise ValueError("Statistics Canada CSV row has the wrong number of columns.")
        geography = GEOGRAPHIES.get(row["GEO"])
        if not geography:
            raise ValueError(f"Unreviewed source geography: {row['GEO']!r}.")
        month = row["REF_DATE"]
        parsed = date.fromisoformat(month + "-01")
        if parsed.isoformat()[:7] != month or not 2010 <= parsed.year <= datetime.now(timezone.utc).year:
            raise ValueError(f"Invalid observation month: {month}")
        if row["UOM"] != "Dollars" or row["SCALAR_FACTOR"] != "units":
            raise ValueError(f"Unexpected measurement unit: {row['UOM']} ({row['SCALAR_FACTOR']}).")
        name = row["Products"].strip()
        if not name:
            raise ValueError("Missing product label.")
        seen = values[name][geography]
        if month in seen:
            raise ValueError(f"Duplicate observation for {name!r}, {geography}, {month}.")
        status = row["STATUS"]
        if status not in {"", "x", "F", "..", "...", "E", "p", "r"}:
            raise ValueError(f"Review unrecognized price status {status!r}.")
        if any(field in row and row[field] != value for field, value in
               (("UOM_ID", "81"), ("SCALAR_ID", "0"), ("DECIMALS", "2"))):
            raise ValueError("Unexpected measurement code or price precision.")
        if not historical and not row["VALUE"] and status not in {"x", "F", "..", "..."}:
            raise ValueError(f"Unexplained blank price for {name!r}, {geography}, {month}.")
        amount = float(row["VALUE"]) if row["VALUE"] and status not in {"x", "F", "..", "..."} else None
        if amount is not None and (not math.isfinite(amount) or amount <= 0):
            raise ValueError(f"Invalid price for {name!r}, {geography}, {month}.")
        source_id = row["VECTOR"]
        if not re.fullmatch(r"v\d+", source_id):
            raise ValueError(f"Invalid vector: {source_id}.")
        if geography in vectors[name] and vectors[name][geography] != source_id:
            raise ValueError(f"StatCan vector changed for {name!r}, {geography}.")
        if identities.setdefault(source_id, (name, geography)) != (name, geography):
            raise ValueError(f"StatCan vector {source_id} identifies multiple product or area series.")
        vectors[name][geography] = source_id
        seen[month] = round(amount, 2) if amount is not None else None
        dates.add(month)
        if amount is not None:
            groups.add(geography)
    expected = {"CA", "BC", "NS"} if historical else set(GEOGRAPHIES.values())
    if not expected.issubset(groups) or len(dates) < 36 or len(values) < 50:
        raise ValueError("Snapshot is smaller than expected or is missing required published areas.")
    axis = month_range(min(dates), max(dates))
    # The full table includes rows even when a price is suppressed. New series
    # can start later, but a missing row after that point needs review.
    for name, regions in values.items():
        if not historical and "CA" not in regions:
            raise ValueError(f"Missing national product identifier for {name!r}.")
        for code, series in regions.items():
            first = min(series)
            for month in axis:
                if month >= first and month not in series:
                    raise ValueError(f"Missing observation row for {name!r}, {code}, {month}.")
    return {
        "source": TABLE,
        "built": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "months": axis,
        "groups": {code: label for code, (label, _, _) in AREAS.items()},
        "coverage": {
            code: {
                "scope": scope, "source_name": source,
                "status": "published" if code in groups else "unavailable",
                "first": min((month for regions in values.values() for month, value in regions.get(code, {}).items() if value is not None), default=None),
                "last": max((month for regions in values.values() for month, value in regions.get(code, {}).items() if value is not None), default=None),
                "products": sum(any(value is not None for value in regions.get(code, {}).values()) for regions in values.values()),
                "source": NUNAVUT_SOURCE if code == "NU" else TABLE,
            }
            for code, (_, source, scope) in AREAS.items()
        },
        "products": [
            {
                "id": vectors[name].get("CA", next(iter(vectors[name].values()))),
                "name": name,
                "unit": unit_size(name),
                "vectors": vectors[name],
                "regions": {
                    code: [values[name][code].get(month) for month in axis] for code in AREAS
                },
            }
            for name in sorted(values, key=str.casefold)
            if any(any(value is not None for value in series.values()) for series in values[name].values())
        ],
    }


def quick_prices(snapshot):
    """Expose the same exact month and product IDs as the full comparison."""
    groups = {code: label for code, label in snapshot["groups"].items()
              if snapshot["coverage"][code]["status"] == "published"}
    return {
        "month": snapshot["months"][-1],
        "groups": groups,
        "products": [
            {"id": row["id"], "name": row["name"],
             "prices": {code: row["regions"][code][-1] for code in groups}}
            for row in snapshot["products"]
        ],
    }


def version_assets(stage):
    """Give the whole local asset graph one deterministic cache version."""
    digest = hashlib.sha256()
    for path in sorted(stage.rglob("*")):
        if path.is_file():
            digest.update(path.relative_to(stage).as_posix().encode())
            digest.update(b"\0")
            digest.update(path.read_bytes())
    version = digest.hexdigest()[:16]

    def local_reference(match, parent):
        quote, relative = match.group(1), match.group(2)
        target = parent / relative
        if target.is_file() and target.suffix in {".mjs", ".css", ".json"}:
            return f"{quote}{relative}?v={version}{quote}"
        return match.group(0)

    # Version imports and config fetches together, so an updated app never imports
    # a still-fresh cached module from the previous release.
    references = re.compile(r"([\"'])((?:\.\./|\./)[^\"'?]+)\1")
    for path in [*stage.glob("cart-flip/*.html"), *stage.glob("cart-flip/*.mjs"), *stage.glob("mealreceipt/*.html"), *stage.glob("mealreceipt/*.mjs"), *stage.glob("flyer-deals/*.html"), *stage.glob("flyer-deals/*.mjs"), *stage.glob("shrinkflation/*.html"), *stage.glob("shrinkflation/*.mjs"), *stage.glob("work-time/*.html"), *stage.glob("work-time/*.mjs"), *stage.glob("grocery-watch/*.html"), *stage.glob("grocery-watch/*.mjs"), *stage.glob("nutrition-north/*.html"), *stage.glob("northern-food-basket/*.html"), *stage.glob("northern-food-basket/*.mjs"), stage / "index.html", *stage.glob("*.mjs"), *stage.glob("receipt-time-machine/*.mjs"), stage / "receipt-time-machine/index.html"]:
        path.write_text(references.sub(lambda match: local_reference(match, path.parent), path.read_text(encoding="utf-8")), encoding="utf-8")
    # Generated staple pages use site-root asset links. Keep the embedded
    # package history and its reader on the same version as the main chart.
    for page in [*stage.glob("records/**/*.html"), *stage.glob("nunavut-food-price-survey/**/*.html")]:
        text = page.read_text(encoding="utf-8")
        for asset in ("shelf.mjs", "style.css", "nunavut.mjs", "nunavut-editions.mjs", "nunavut-archive.mjs", "nunavut-archive.css"):
            text = text.replace(f'"/priceatlas/{asset}"', f'"/priceatlas/{asset}?v={version}"')
        page.write_text(text, encoding="utf-8")
    return version


def opening_wage_example(snapshot, wages):
    """A dated comparison that's readable before any scripts or data downloads."""
    staples = ["Eggs, 1 dozen", "White bread, 675 grams", "Milk, 4 litres", "Butter, 454 grams"]
    items = {p["name"]: p["regions"]["CA"] for p in snapshot["products"] if p["name"] in staples}
    rates = wages["areas"]["CA"]["median"]["rates"]
    rows = []
    for month in ["2022-10", "2026-10"]:
        if len(items) != len(staples) or month not in snapshot["months"] or not rates.get(month):
            return ""
        i = snapshot["months"].index(month)
        if any(series[i] is None for series in items.values()):
            return ""
        cents = sum(round(series[i] * 100) for series in items.values())
        rows.append((month, cents, rates[month], cents * .6 / rates[month]))
    delta = rows[1][3] - rows[0][3]
    change = rows[1][1] - rows[0][1]
    headline = (f'{abs(delta):.1f} min {"less" if delta < 0 else "more"} in Oct 2026'
                if abs(delta) >= .05 else 'Within 0.05 min')
    price = f'${abs(change)/100:.2f} {"less" if change < 0 else "more"}' if change else 'the same'
    output = ['<section class="clock" id="sample" data-first="2022-10" data-last="2026-10">',
              '<small>Canada · Example at median pay before taxes</small>',
              '<p>Butter, eggs, milk and white bread</p>',
              f'<h2>{headline}</h2>']
    for key, total, rate, minutes in rows:
        output.append(f'<p><b>Oct {key[:4]} · {minutes:.1f} min</b><br>${total/100:.2f} at ${rate:.2f}/hour</p>')
    output.append(f'<p>The same basket cost {price} in Oct 2026.</p></section>')
    return "".join(output)


def opening_chart(snapshot, product):
    """Draw the default 36-month view before the full comparison data loads."""
    months = snapshot["months"][-36:]
    areas = [code for code in snapshot["groups"] if code in {"CA", "BC", "NS"}]
    tracks = [product["regions"][code][-len(months):] for code in areas]
    prices = [v for track in tracks for v in track if v is not None]
    if not prices:
        return ""
    low, high = min(prices), max(prices)
    padding = (high - low or high * .12 or 1) * .12
    low, high = low - padding, high + padding
    svg = []
    for row in range(5):
        y = 18 + row * 38
        label = high - (high - low) * row / 4
        svg.append(f'<path class="gridline" d="M62 {y}H590"/><text x="54" y="{y+4}" text-anchor="end">${label:.2f}</text>')
    for index, track in enumerate(tracks):
        line, points = [], []
        move = True
        for month, value in enumerate(track):
            if value is None:
                move = True
                continue
            x = 62 + 528 * month / max(1, len(months) - 1)
            y = 18 + 152 * (high - value) / (high - low)
            line.append(f'{"M" if move else "L"}{x:.1f},{y:.1f}')
            points.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2"/>')
            move = False
        svg.append(f'<g class="track-{index}"><path d="{" ".join(line)}"/>{"".join(points)}</g>')
    labels = "".join(f'<li class="series-{index}">{escape(snapshot["groups"][code])}</li>' for index, code in enumerate(areas))
    span = f'{months[0]} to {months[-1]}'
    return (f'<article class="frame" id="opening-observation"><div class="head"><h2>{escape(product["name"])}</h2>'
            f'<a href="{TABLE}">Statistics Canada ↗</a></div><p class="support">Canadian dollars per published package · {span}</p>'
            f'<svg class="opening-lines" viewBox="0 0 605 205" role="img" aria-label="Monthly average price trends for {escape(product["name"], quote=True)}, {span}">'
            f'{"".join(svg)}<text x="62" y="196">{months[0]}</text><text x="590" y="196" text-anchor="end">{months[-1]}</text></svg>'
            f'<ul class="legend">{labels}</ul></article>')


def write_default_overview(stage, snapshot):
    """Put the existing initial comparison in the first HTML response as well."""
    product = next((row for row in snapshot["products"] if row["name"] == "Eggs, 1 dozen"), snapshot["products"][0])
    items = []
    for code in snapshot["groups"]:
        if code not in {"CA", "BC", "NS"}:
            continue
        value = product["regions"][code][-1]
        price = "Not published" if value is None else f"${value:.2f}"
        items.append(f"<div><dt>{escape(snapshot['groups'][code])}</dt><dd>{price}</dd></div>")
    page = stage / "index.html"
    source = page.read_text(encoding="utf-8")
    source = source.replace("<!-- opening-history -->", opening_chart(snapshot, product))
    source = source.replace('id="overview-product">Latest published observation', 'id="overview-product">' + escape(product["name"]))
    source = source.replace('<dl id="overview-values"></dl>', '<dl id="overview-values">' + "".join(items) + '</dl>')
    source = source.replace('Loading the Statistics Canada snapshot…', 'Published month ' + escape(snapshot["months"][-1]) + ' · Statistics Canada')
    guide = '<a href="./records/">Browse grocery price guides</a>'
    source = source.replace("<!-- grocery-guides -->", guide if snapshot.get("price_guides") else "")
    staples = []
    for row in snapshot["products"]:
        route = snapshot.get("price_guides", {}).get(row["id"], {}).get("CA")
        if route:
            staples.append(f'<li><a href="./{escape(route)}">{escape(row["name"])}</a></li>')
    links = ('<section class="section"><h2>Grocery prices by product</h2>'
             '<p>Open a guide to compare the same package across provinces and check a price from a flyer.</p>'
             '<ul class="guide-areas">' + "".join(staples) + '</ul></section>') if staples else ""
    source = source.replace("<!-- staple-links -->", links)
    page.write_text(source, encoding="utf-8")



def build_section(stage, slug):
    """Publish only the built application. Keep the original counter and all subpaths."""
    source = ROOT / "merged" / slug
    subprocess.run([sys.executable, "scripts/build.py"], cwd=source, check=True)
    target = stage / slug
    shutil.copytree(source / "dist", target, ignore=shutil.ignore_patterns(".nojekyll"))
    base = f"https://coolcode.ca/priceatlas/{slug}/"
    urls = []
    for page in sorted(target.rglob("*.html")):
        text = page.read_text(encoding="utf-8")
        text = text.replace(f"https://coolcode.ca/{slug}/", base)
        original = f"https://github.com/jsdyer/{slug}"
        for view in ("tree", "blob"):
            text = text.replace(f"{original}/{view}/main/", f"https://github.com/jsdyer/priceatlas/{view}/main/merged/{slug}/")
        text = text.replace(original, f"https://github.com/jsdyer/priceatlas/tree/main/merged/{slug}")
        text = text.replace(f"/report/?tool={slug}", "/report/?tool=priceatlas")
        page.write_text(text, encoding="utf-8")
        path = page.relative_to(target).as_posix().removesuffix("index.html")
        if (f'rel="canonical" href="{base}{path}"' not in text
                or f'data-tool-id="{slug}"' not in text
                or text.count('src="/assets/tool-metrics.js"') != 1):
            raise ValueError(f"Check section canonical URL and counter for {slug}/{path}")
        urls.append(base + path)
    if base not in urls:
        raise ValueError(f"Missing landing page for {slug}")
    return urls


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, help="Use a saved StatCan source ZIP or uncompressed table CSV.")
    args = parser.parse_args()
    if args.input and args.input.suffix.lower() == ".csv":
        raw = args.input.read_bytes()
    else:
        payload = args.input.read_bytes() if args.input else fetch()
        with ZipFile(io.BytesIO(payload)) as archive:
            if archive.namelist().count("18100245.csv") != 1 or archive.getinfo("18100245.csv").file_size > LIMIT * 8:
                raise ValueError("Review the StatCan price archive contents.")
            raw = archive.read("18100245.csv")
    with io.TextIOWrapper(io.BytesIO(raw), encoding="utf-8-sig", newline="") as source:
        snapshot = normalize(csv.DictReader(source, strict=True), historical=bool(args.input))
    reference = None if args.input else json.loads((ROOT / "data/price-reference.json").read_bytes())
    snapshot["integrity"], _ = review_price_rows(raw, json.loads(json.dumps(snapshot)), reference)
    print("StatCan monthly price check", json.dumps(snapshot["integrity"]))
    root = ROOT / "dist"
    with TemporaryDirectory(dir=ROOT) as temporary:
        staging = Path(temporary) / "dist"
        shutil.copytree(ROOT / "web", staging)
        survey_urls = write_nunavut(staging)
        sections = [url for name in ("mealreceipt", "yesterdaysgroceries")
                    for url in build_section(staging, name)]
        snapshot["price_guides"] = write_guides(staging, snapshot, [*survey_urls, *sections, write_cart_flip(staging, snapshot), "https://coolcode.ca/priceatlas/flyer-deals/", "https://coolcode.ca/priceatlas/shrinkflation/", write_wages(staging, not args.input), write_watch(staging, refresh=not args.input), write_north(staging), write_weekly_basket(staging), write_receipt(staging, snapshot)])
        (staging / "snapshot.json").write_text(json.dumps(snapshot, separators=(",", ":")), encoding="utf-8")
        (staging / "quick.json").write_text(json.dumps(quick_prices(snapshot), separators=(",", ":")), encoding="utf-8")
        work = staging / "work-time/index.html"
        example = opening_wage_example(snapshot, json.loads((work.parent / "hourly.json").read_text()))
        work.write_text(work.read_text().replace("<!-- work-example -->", example))
        write_default_overview(staging, snapshot)
        version_assets(staging)
        (staging / ".nojekyll").touch()
        if root.exists():
            shutil.rmtree(root)
        staging.replace(root)
    print(f"Prepared {len(snapshot['months'])} months for {len(snapshot['products'])} products and {sum(row['status'] == 'published' for row in snapshot['coverage'].values())} published areas (all 13 provinces/territories accounted for).")


if __name__ == "__main__":
    main()
