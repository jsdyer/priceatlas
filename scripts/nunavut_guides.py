"""Publish community prices from the separately dated Nunavut food basket survey."""
import csv
from html import escape
import json
from pathlib import Path
from urllib.parse import urlencode

from grocery_guides import BASE, link, record_shell
from nunavut_archive import archive_link, write_archive
from nunavut_common import HISTORY, NOTICE, ROUTE, options, price, slug
from import_nunavut import CREDIT, TERMS

DATA = Path(__file__).resolve().parents[1] / "data/nunavut-2025.json"


def difference(a, b):
    if a is None or b is None:
        return "Unavailable"
    return ("+" if a > b else "−" if a < b else "") + price(abs(a-b))


def row(label, a, b):
    return (f'<tr><th scope="row">{escape(label)}</th><td>{price(a)}</td><td>{price(b)}</td>'
            f'<td>{difference(a,b)}</td></tr>')


EXPORT = "nunavut-march-2018-and-2025.csv"
PREVIOUS = DATA.with_name("nunavut-2018.json")
JULY = "https://www.gov.nu.ca/sites/default/files/documents/2022-11/food_price_survey_-_comparison_of_24_select_food_items_statsupdate_2018%20-.pdf"


def compare_editions(earlier, revised):
    """Align by explicit name and size, never by spreadsheet row or column order."""
    if (earlier["period"], revised["period"]) != ("2018-03", "2025-03"):
        raise ValueError("Unexpected survey editions")
    names = set(revised["places"])
    if names != set(earlier["places"]) or len(names) != 29:
        raise ValueError("Incomplete survey geographies")

    def keys(data):
        labels = [(p["name"], p["unit"]) for p in data["products"]]
        if len(labels) != 24 or len(set(labels)) != 24 or len({slug(n) for n, _ in labels}) != 24:
            raise ValueError("Incomplete or duplicated package list")
        return labels

    old, new = keys(earlier), keys(revised)
    if set(old) != set(new):
        raise ValueError("Check package and size definitions before comparing editions")
    pairs = {}
    for name in sorted(names):
        a, b = earlier["places"][name], revised["places"][name]
        if (a["type"], a["region"]) != (b["type"], b["region"]):
            raise ValueError("Changed geography for " + name)
        for place in (a, b):
            if len(place["prices"]) != 24 or type(place["basket"]) is not int or place["basket"] <= 0:
                raise ValueError("Incomplete basket for " + name)
            if any(v is not None and (type(v) is not int or v <= 0) for v in place["prices"]):
                raise ValueError("Invalid price for " + name)
        prior = dict(zip(old, a["prices"], strict=True))
        pairs[name] = [(a["basket"], b["basket"])] + [(prior[k], v) for k, v in zip(new, b["prices"], strict=True)]
    return pairs


def discrepancy(place, year):
    if "zeroItem" in place:
        return (f'The {year} sheet shows zero for {place["zeroItem"]}. We leave that price and gap '
                'unavailable and retain the published basket total.')
    if "detailBasket" in place:
        return (f'In {year} the {place["region"]} Food Basket sheet lists {price(place["detailBasket"])}, '
                f'while the summary lists {price(place["basket"])}. We use the summary in the comparison.')
    # Rounding 24 prices individually can account for a difference of at most 12 cents.
    if None not in place["prices"] and abs(sum(place["prices"]) - place["basket"]) > 12:
        if year != 2018 or place.get("sourceLabel") not in {"Arviat", "Baker Lake"}:
            raise ValueError("Unreviewed difference between the summary and the displayed item sum")
        return (f'In {year} the displayed items add to {price(sum(place["prices"]))}, '
                f'but the summary lists {price(place["basket"])}. The sheet stores one price as decimal-comma text. '
                'We show that item and keep the published summary total.')
    return ""


def history_table(label, content):
    return (f'<div class="survey-table edition-table"><table><thead><tr><th scope="col">{label}</th>'
            '<th scope="col">Mar 2018</th><th scope="col">Mar 2025</th><th scope="col">Gap</th>'
            '</tr></thead><tbody>' + content + '</tbody></table></div>')


def edition_cells(old, new):
    return f'<td>{price(old)}</td><td>{price(new)}</td><td>{difference(new, old)}</td>'


def history_directory(data, pairs, notes):
    # Embed the same paired values as the CSV. No third-party request on selection.
    choices = ''.join(f'<option value="{slug(p["name"])}">{escape(p["name"]+" · "+p["unit"])}</option>'
                      for p in data["products"])
    rows = []
    for name, values in pairs.items():
        if data["places"][name]["type"] != "community":
            continue
        warning = '<sup>†</sup>' if notes[name] else ''
        rows.append(f'<tr data-values="{json.dumps(values, separators=(",", ":"))}"><th scope="row">'
                    f'{link(slug(name)+"/",name)}{warning}</th>{edition_cells(*values[0])}</tr>')
    regions = ' · '.join(link(slug(n)+"/",n) for n in pairs if data["places"][n]["type"] == "region")
    return ('<section id="places"><h2>Compare all 25 communities</h2>'
            '<p>March 2025 is a new baseline. Each gap shows the March 2025 price minus the March 2018 price in Canadian dollars.</p>'
            '<div id="edition-controls" hidden><label>Basket or package<select id="edition-item">'
            '<option value="basket">Published basket total · 24 items</option>'+choices+'</select></label>'
            '<a id="edition-link" href="#places">Link to these prices</a></div>'
            '<p id="edition-counts" role="status" hidden></p>'
            '<noscript>The table shows published basket totals. Open a community for its 24 prices.</noscript>'
            '<p>† Open these communities for notes about missing prices or conflicting totals.</p>'
            + history_table('Community', ''.join(rows)) + '<p>Regional tables · '+regions+'</p></section>'
            '<script type="module" src="/priceatlas/nunavut-editions.mjs"></script>')


def write_history(stage, revised):
    earlier = json.loads(PREVIOUS.read_text())
    pairs = compare_editions(earlier, revised)
    root = stage / ROUTE / HISTORY
    root.mkdir()
    notes = {}
    for name in pairs:
        notes[name] = ' '.join(filter(None, (discrepancy(earlier["places"][name], 2018),
                                               discrepancy(revised["places"][name], 2025))))
    products = [(p["name"], p["unit"]) for p in revised["products"]]
    with (root / EXPORT).open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["geography", "geography_type", "2018_column", "measure", "survey_size",
                         "march_2018_cad", "march_2025_cad", "2025_minus_2018_cad", "basket_note",
                         "comparison_limit", "2018_workbook", "2025_workbook", "copyright", "terms"])
        for name, values in pairs.items():
            labels = [("Published basket total", "24 items"), *products]
            for i, ((item, size), (x, y)) in enumerate(zip(labels, values, strict=True)):
                delta = None if x is None or y is None else y - x
                writer.writerow([name, revised["places"][name]["type"], earlier["places"][name]["sourceLabel"],
                                 item, size, *("" if v is None else f"{v/100:.2f}" for v in (x,y,delta)),
                                 notes[name] if i == 0 or x is None else "", "Two snapshots. March 2025 is a new baseline.",
                                 earlier["source"], revised["source"], CREDIT, TERMS])
    urls = []
    for name, values in pairs.items():
        old, new = earlier["places"][name], revised["places"][name]
        territorial = name == "Nunavut"
        path = ROUTE + HISTORY + ("" if territorial else slug(name)+"/")
        prefix = "./" if territorial else "../"
        destination = stage / path
        destination.mkdir(exist_ok=True)
        title = f"{name} grocery prices · March 2018 and March 2025"
        x, y = values[0]
        desc = (f'The published 24-item basket in {name} was {price(x)} in March 2018 and {price(y)} in March 2025. '
                'Compare the two surveys by package. March 2025 starts a new baseline.')
        sheet = (old["region"] or "Qikiqtaaluk") + " Food Basket"
        current_sheet = sheet if new["type"] == "community" else "Nunavut Basket"
        alias = (f' The 2018 column is labelled {escape(old["sourceLabel"])}.'
                 if new["type"] == "community" and old["sourceLabel"] != name else "")
        warning = f'<p class="edition-warning"><strong>Check the total.</strong> {escape(notes[name])}</p>' if notes[name] else ''
        bars = ''.join(
            f'<a href="{escape(source)}">March {year}<strong>{price(value)}</strong>'
            f'<span class="survey-bar" aria-hidden="true"><i class="{colour}" style="width:{100*value/max(x,y):.2f}%"></i></span></a>'
            for year, value, source, colour in [(2018, x, earlier["source"], "first"), (2025, y, revised["source"], "second")])
        rows = []
        for (item, unit), (a, b) in zip(products, values[1:], strict=True):
            key = slug(item)
            rows.append(f'<tr id="item-{key}"><th scope="row">{link(prefix+"?item="+key+"#places",item)}'
                        f'<small>{escape(unit)}</small></th>{edition_cells(a,b)}</tr>')
        local = (slug(name)+"/" if new["type"] == "community" else "?a="+name+"&amp;b=Nunavut#compare")
        same_year = prefix + "../" + ("" if territorial else local)
        body = f"""<h1>{escape(name)} grocery prices</h1>
<div class="guide-card edition-summary"><h2>24-item basket · CAD</h2>{bars}
<strong>Difference &nbsp; {difference(y,x)}</strong></div>
{warning}
<p><strong>March 2025 starts a new baseline.</strong> The bureau standardized package conversions and added checks. Some prices were estimated. The gap between these two surveys cannot measure annual inflation.{alias}</p>
<p><a href="{prefix}#places">Compare 25 communities</a> · <a href="#packages">See all 24 packages</a> · <a href="#sources">Sources and CSV</a></p>
<p>{archive_link(prefix+"../",name)} · <a href="{same_year}">Compare places in 2025</a></p>
{history_directory(revised, pairs, notes) if territorial else ''}
<section id="packages"><h2>{escape(name)} · prices by package</h2>
<p>Choose a package to check it across Nunavut. We match the item and listed size in both surveys. Brands and available sizes could vary.</p>
{history_table("Item and size", "".join(rows))}
</section>
<section id="sources"><h2>Sources and CSV</h2>
<p>Each gap is the March 2025 figure minus the March 2018 figure. Select a bar to open its workbook.</p>
<p>{link(prefix+EXPORT, 'Download both surveys with gaps and source notes (CSV)')}</p>
<p>Nunavummit Kiglisiniartiit (Nunavut Bureau of Statistics) reports regular shelf prices. The published totals come from the summary sheets. Individual prices are rounded to cents before subtraction and may not add to those totals.</p>
<ul><li>{link(earlier['source'], 'September 2018 workbook')} · Food Basket Comparisons, 2018 column. For items use {sheet}, {escape(old['sourceLabel'])}, Mar-2018.</li>
<li>{link(revised['source'], 'Revised 2025 workbook')} · Food Basket - Community Summary. For items use {current_sheet}, {escape(name)}{' Average' if new['type'] != 'community' else ''}.</li>
<li>{link(revised['report']+'#page=11', 'Revised report, printed page 10')} · The bureau did not publish 2021 results and cautions against treating this gap as a trend.</li></ul>
<details><summary>Why do some totals differ?</summary>
<p>The September 2018 workbook reports $174.13 for Nunavut. The earlier {link(JULY, 'July 2018 bulletin')} gave $170.01. We use the later workbook for every area.</p>
<p>Iqaluit and Sanirajak have zero entries. Arviat and Baker Lake have decimal-comma entries in 2018. A separate 2018 Kitikmeot regional total and five 2025 community totals in Kitikmeot differ between worksheets. The affected pages and CSV show the discrepancies.</p></details>{NOTICE}</section>"""
        page = record_shell(title, desc, path, body, None if territorial else "2018 and 2025")
        (destination / "index.html").write_text(page, encoding="utf-8")
        urls.append(BASE + path)
    return urls


def write_nunavut(stage):
    data = json.loads(DATA.read_text())
    places, items = data["places"], data["products"]
    communities = sorted(n for n,v in places.items() if v["type"] == "community")
    root = stage / ROUTE
    root.mkdir()
    (root / "survey.json").write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
    with (root / "nunavut-prices-march-2025.csv").open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["survey_month","geography","geography_type","region","measure","survey_size","price_cad","source_workbook","copyright","terms"])
        for name, place in places.items():
            rows = [("Published basket total","24 items",place["basket"])]
            rows.extend((item["name"], item["unit"], cents) for item, cents in zip(items, place["prices"], strict=True))
            for label, unit, cents in rows:
                writer.writerow([data["period"],name,place["type"],place["region"],label,unit,
                                 "" if cents is None else f"{cents/100:.2f}",data["source"],CREDIT,TERMS])
    ranked = sorted(communities, key=lambda name: places[name]["basket"])
    lowest, highest = ranked[0], ranked[-1]
    ceiling = places[highest]["basket"]
    listing = []
    for name in ranked:
        place = places[name]
        listing.append(f'<tr><th scope="row">{link(slug(name)+"/",name)}</th><td>{escape(place["region"])}</td>'
                       f'<td>{price(place["basket"])}<span class="survey-bar" aria-hidden="true">'
                       f'<i style="width:{100*place["basket"]/ceiling:.2f}%"></i></span></td></tr>' )
    directory = ('<section id="community-baskets"><h2>Food baskets in all 25 communities</h2><table><thead><tr><th>Community</th>'
                 '<th>Region</th><th>24-item basket</th></tr></thead><tbody>'+''.join(listing)+'</tbody></table></section>')
    territory = places["Nunavut"]["basket"]
    urls = write_history(stage, data)
    urls.append(write_archive(stage, json.loads(PREVIOUS.read_text())))
    for community in [None, *communities]:
        a, b = (community, "Nunavut") if community else ("Iqaluit", "Arviat")
        prefix = "../" if community else "./"
        path = ROUTE + (slug(community)+"/" if community else "")
        destination = stage/path
        destination.mkdir(exist_ok=True)
        if community:
            title = f"{community}, Nunavut grocery prices · March 2025 food basket"
            total = places[a]["basket"]
            gap = total - territory
            comparison = (f'{price(abs(gap))} {"above" if gap > 0 else "below"}' if gap else 'the same as')
            desc = (f'The 24-item basket in {community} was {price(total)}, {comparison} the Nunavut figure '
                    f'of {price(territory)}. Compare prices item by item.')
            cheaper = sum(places[n]["basket"] < total for n in communities)
            dearer = sum(places[n]["basket"] > total for n in communities)
            context = (f'<p class="basket-context">Across the 25 community baskets, {cheaper} cost less than '
                       f'the {escape(community)} basket and {dearer} cost more. '
                       f'The {escape(places[a]["region"])} regional figure was {price(places[places[a]["region"]]["basket"])}.</p>')
            browse = link("../#community-baskets", "See all 25 community totals")
        else:
            title = "Nunavut Food Price Survey · March 2025 grocery prices"
            desc = (f'The 24-item basket cost {price(territory)} across Nunavut. Community totals ranged from '
                    f'{price(places[lowest]["basket"])} in {lowest} to {price(ceiling)} in {highest}. Compare all 25 communities.')
            comparison_url = "?" + urlencode({"a":highest, "b":lowest}) + "#compare"
            context = (f'<p class="basket-context">The same packages cost {price(ceiling-places[lowest]["basket"])} more in '
                       f'{link(slug(highest)+"/",highest)} than in {link(slug(lowest)+"/",lowest)}. '
                       f'{link(comparison_url,"Compare these two baskets")}.</p>')
            browse = link("#community-baskets", "Jump to all 25 community totals")
        first, second = places[a], places[b]
        rows = "".join(row(item["name"]+" · "+item["unit"], x, y)
                       for item,x,y in zip(items,first["prices"],second["prices"],strict=True))
        summary = (f'<p id="survey-result" aria-live="polite">{escape(a)} {price(first["basket"])} · '
                   f'{escape(b)} {price(second["basket"])} · difference {difference(first["basket"],second["basket"])}.</p>')
        controls = (f'<div id="survey-controls" class="survey-controls" hidden data-source="{prefix}survey.json">'
                    f'<label>First place<select id="survey-a">{options(places,a)}</select></label>'
                    f'<label>Second place<select id="survey-b">{options(places,b)}</select></label>'
                    '<div class="survey-actions"><button type="button" id="survey-swap">Swap places</button>'
                    '<a id="survey-link" href="#compare">Link to this comparison</a></div></div>')
        subsidy = "/priceatlas/nutrition-north/" + ("?a="+slug(community) if community else "")
        weekly = "/priceatlas/northern-food-basket/" + ("?a="+slug(community) if community else "")
        history = link(prefix+HISTORY+(slug(community)+"/" if community else ""), "Compare March 2018 and March 2025")
        total_note = escape(discrepancy(first, 2025))
        heading = f"{community} grocery prices" if community else "Nunavut Food Price Survey"
        basket = places[community]["basket"] if community else territory
        gap_note = (f'{comparison} the Nunavut figure of {price(territory)}.' if community else
                    f'From {price(places[lowest]["basket"])} in {lowest} to {price(ceiling)} in {highest}.')
        body = (f'<h1>{escape(heading)}</h1>'
                f'<p class="guide-answer"><strong>{price(basket)}</strong> 24-item basket</p>'
                f'<p class="guide-meta">March 2025 · CAD · Some prices estimated</p>'
                f'<p>{escape(gap_note)} {total_note}</p>'
                f'<div class="guide-links"><a href="#compare">Compare two places in 2025</a>{browse}</div>'
                '<section id="compare"><h2>Compare places</h2>'+controls+summary+
                '<p id="survey-warning" hidden class="edition-warning"></p>'
                + context
                + f'<p>{history} · {archive_link(prefix,a)} · <a href="#survey-source">Source and CSV</a></p>'
                + '<div id="gaps" hidden><h3>Largest price differences by package</h3><p id="gap-note"></p><ol></ol></div>'
                '<h3>All surveyed items</h3>'
                '<p>All prices are in Canadian dollars. The difference column subtracts the second price from the first.</p>'
                '<div class="survey-table" role="region" tabindex="0" aria-label="Prices by item and survey area"><table><thead><tr><th scope="col">Item and published size</th>'
                f'<th scope="col" id="survey-first">{escape(a)}</th><th scope="col" id="survey-second">{escape(b)}</th>'
                '<th scope="col">Difference</th></tr></thead><tbody id="survey-items">'+rows+'</tbody></table></div></section>'
                + (f'<p>{link("../","All 25 Nunavut communities and basket totals")}</p>' if community else directory)
                +f'<p><a href="{subsidy}">How much does Nutrition North pay per kilogram here?</a> Compare air and seasonal shipping subsidies separately from these survey prices. <a href="{weekly}">Compare a week of groceries for four</a> using the federal food basket.</p>'
                +'<section id="survey-source"><h2>About the survey</h2><p>Nunavummit Kiglisiniartiit collected regular shelf prices in March 2025. '
                'The revised workbook reports average prices for the listed packages, including size adjustments. '
                'Its notes say some unavailable community prices were estimated. These are published survey estimates. '
                'The basket total comes directly from the summary sheet. In all five Kitikmeot communities it differs from the regional sheet total. Small rounding gaps also occur elsewhere.</p>'
                '<p>The bureau identifies 2025 as a new baseline. The monthly Statistics Canada series uses a different method and '
                'does not cover Nunavut. '+link("/priceatlas/","Explore the Statistics Canada monthly series")+'.</p>'
                '<p>'+link(data["source"],"Revised Government of Nunavut workbook")+' · '+link(data["report"],"Revised survey report")
                +' · '+link(prefix+"nunavut-prices-march-2025.csv","Download survey prices and basket totals (CSV)")+'</p>'+NOTICE+'</section>'
                '<script type="module" src="/priceatlas/nunavut.mjs"></script>')
        (destination/"index.html").write_text(record_shell(title,desc,path,body),encoding="utf-8")
        urls.append(BASE + path)
    return urls
