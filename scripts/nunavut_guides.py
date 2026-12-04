"""Publish community prices from the separately dated Nunavut food basket survey."""
import csv
from html import escape
import json
from pathlib import Path
import re

from grocery_guides import BASE, link, record_shell

ROUTE = "nunavut-food-price-survey/"
DATA = Path(__file__).resolve().parents[1] / "data/nunavut-2025.json"


def price(cents):
    return "Unavailable" if cents is None else f"${cents / 100:,.2f}"


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def difference(a, b):
    if a is None or b is None:
        return "Unavailable"
    return ("+" if a > b else "−" if a < b else "") + price(abs(a-b))


def row(label, a, b):
    return (f'<tr><th scope="row">{escape(label)}</th><td>{price(a)}</td><td>{price(b)}</td>'
            f'<td>{difference(a,b)}</td></tr>')


def options(places, picked):
    labels = []
    for kind in ("community", "region", "territory"):
        labels.append(f'<optgroup label="{kind.title()}">')
        for name in sorted(n for n, v in places.items() if v["type"] == kind):
            selected = " selected" if name == picked else ""
            labels.append(f'<option{selected}>{escape(name)}</option>')
        labels.append("</optgroup>")
    return "".join(labels)


def write_nunavut(stage):
    data = json.loads(DATA.read_text())
    places, items = data["places"], data["products"]
    communities = sorted(n for n,v in places.items() if v["type"] == "community")
    root = stage / ROUTE
    root.mkdir()
    (root / "survey.json").write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
    with (root / "nunavut-prices-march-2025.csv").open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["survey_month","geography","geography_type","region","measure","survey_size","price_cad","source_workbook"])
        for name, place in places.items():
            rows = [("Published basket total","24 items",place["basket"])]
            rows.extend((item["name"], item["unit"], cents) for item, cents in zip(items, place["prices"], strict=True))
            for label, unit, cents in rows:
                writer.writerow([data["period"],name,place["type"],place["region"],label,unit,
                                 "" if cents is None else f"{cents/100:.2f}",data["source"]])
    listing = []
    for name in communities:
        place = places[name]
        listing.append(f'<tr><th scope="row">{link(slug(name)+"/",name)}</th><td>{escape(place["region"])}</td>'
                       f'<td>{price(place["basket"])}</td></tr>')
    directory = ('<section id="community-baskets"><h2>Food baskets in all 25 communities</h2><table><thead><tr><th>Community</th>'
                 '<th>Region</th><th>24-item basket</th></tr></thead><tbody>'+''.join(listing)+'</tbody></table></section>')
    totals = [places[name]["basket"] for name in communities]
    territory = places["Nunavut"]["basket"]
    urls = []
    for community in [None, *communities]:
        a, b = (community, "Nunavut") if community else ("Iqaluit", "Arviat")
        prefix = "../" if community else "./"
        path = ROUTE + (slug(community)+"/" if community else "")
        destination = stage/path
        destination.mkdir(exist_ok=True)
        if community:
            title = f"{community} grocery prices and food basket in March 2025"
            total = places[a]["basket"]
            gap = total - territory
            comparison = (f'{price(abs(gap))} {"above" if gap > 0 else "below"}' if gap else 'the same as')
            desc = (f'The 24-item basket in {community} was {price(total)}, {comparison} the Nunavut figure '
                    f'of {price(territory)}. Compare prices item by item.')
            browse = link("../#community-baskets", "See all 25 community totals")
        else:
            title = "Nunavut grocery prices in 25 communities · March 2025"
            desc = (f'The cost of the same 24 groceries ranged from {price(min(totals))} to {price(max(totals))} across Nunavut. '
                    f'The territorial basket was {price(territory)}. Compare individual items or whole baskets.')
            browse = link("#community-baskets", "Jump to all 25 community totals")
        first, second = places[a], places[b]
        rows = "".join(row(item["name"]+" · "+item["unit"], x, y)
                       for item,x,y in zip(items,first["prices"],second["prices"],strict=True))
        summary = (f'<p id="survey-result" aria-live="polite">{escape(a)} {price(first["basket"])} · '
                   f'{escape(b)} {price(second["basket"])} · difference {difference(first["basket"],second["basket"])}.</p>')
        controls = (f'<div id="survey-controls" class="survey-controls" hidden data-source="{prefix}survey.json">'
                    f'<label>First place<select id="survey-a">{options(places,a)}</select></label>'
                    f'<label>Second place<select id="survey-b">{options(places,b)}</select></label></div>')
        body = (f'<p>Nunavummit Kiglisiniartiit · March 2025 survey</p><h1>{escape(title)}</h1><p>{escape(desc)}</p><p>Some prices were estimated. {browse}</p>'
                '<section><h2>Compare two survey areas</h2>'+controls+summary+
                '<p>All prices are in Canadian dollars. The difference column subtracts the second price from the first.</p>'
                '<div class="survey-table"><table><thead><tr><th scope="col">Item and published size</th>'
                f'<th scope="col" id="survey-first">{escape(a)}</th><th scope="col" id="survey-second">{escape(b)}</th>'
                '<th scope="col">Difference</th></tr></thead><tbody id="survey-items">'+rows+'</tbody></table></div></section>'
                + (f'<p>{link("../","All 25 Nunavut communities and basket totals")}</p>' if community else directory)
                +'<section><h2>About the survey</h2><p>Nunavummit Kiglisiniartiit collected regular shelf prices in March 2025. '
                'The revised workbook reports average prices for the listed packages, including size adjustments. '
                'Its notes say some unavailable community prices were estimated. These are published survey estimates. '
                'The basket total comes directly from the workbook and can differ from the sum of displayed rounded item prices.</p>'
                '<p>The bureau identifies 2025 as a new baseline. The monthly Statistics Canada series uses a different method and '
                'does not cover Nunavut. '+link("/priceatlas/","Explore the Statistics Canada monthly series")+'.</p>'
                '<p>'+link(data["source"],"Revised Government of Nunavut workbook")+' · '+link(data["report"],"Revised survey report")
                +' · '+link(prefix+"nunavut-prices-march-2025.csv","Download survey prices and basket totals (CSV)")+'</p></section>'
                '<script type="module" src="/priceatlas/nunavut.mjs"></script>')
        (destination/"index.html").write_text(record_shell(title,desc,path,body),encoding="utf-8")
        urls.append(BASE + path)
    return urls
