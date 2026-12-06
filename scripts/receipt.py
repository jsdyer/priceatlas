"""Render the latest standard receipt using the same edition as the browser controls."""
from datetime import date
from decimal import Decimal
from html import escape

URL = "https://coolcode.ca/priceatlas/receipt-time-machine/"
# Exact source package, key label, printed unit, starting quantity.
QUICK_KEYS = (
    ("Eggs, 1 dozen", "Eggs", "1 dozen", 1),
    ("Milk, 4 litres", "Milk", "4 L", 1),
    ("White bread, 675 grams", "White bread", "675 g", 1),
    ("Butter, 454 grams", "Butter", "454 g", 1),
    ("Bananas, per kilogram", "Bananas", "1 kg", 0),
    ("Roasted or ground coffee, 340 grams", "Coffee", "340 g", 0),
)


def amount(value):
    return "No price" if value is None else f"${value:,.2f}"


def write_receipt(stage, snapshot):
    page = stage / "receipt-time-machine/index.html"
    products = {p["name"]: p for p in snapshot["products"]}
    keys = [(products[name], label, unit, quantity) for name, label, unit, quantity in QUICK_KEYS if name in products]
    if not any(key[3] for key in keys):
        first = snapshot["products"][0]
        keys = [(first, first["name"], "published unit", 1)] + [key for key in keys if key[0]["id"] != first["id"]]
    month = snapshot["months"][-1]
    totals = [Decimal(0), Decimal(0)]
    gaps = []
    controls, rows = [], []
    for product, label, unit, quantity in keys:
        controls.append(f'<div class="rt-key" data-product="{escape(product["id"], quote=True)}" data-label="{escape(label, quote=True)}" data-unit="{escape(unit, quote=True)}" data-initial="{quantity}"></div>')
        if not quantity:
            continue
        values = []
        for ix, area in enumerate(("BC", "NS")):
            price = product["regions"][area][-1]
            value = None if price is None else quantity * Decimal(str(price))
            values.append(value)
            totals[ix] = None if value is None or totals[ix] is None else totals[ix] + value
        rows.append(f'<tr><th scope="row">{escape(label)}<small>{quantity} × {escape(unit)}</small></th><td>{amount(values[0])}</td><td>{amount(values[1])}</td></tr>')
        if None not in values:
            gaps.append((label, values[1]-values[0]))
    if None in totals:
        difference, driver = "Comparison unavailable", "A selected package has an unpublished price in this month."
    else:
        gap = totals[1]-totals[0]
        difference = f'{amount(abs(gap))} more in {"Nova Scotia" if gap > 0 else "British Columbia"}' if gap else "Same total in both areas"
        largest = max((abs(value) for _, value in gaps), default=Decimal(0))
        drivers = [f'{label} costs {amount(largest)} more in {"NS" if value > 0 else "BC"}' for label, value in gaps if largest and abs(value) == largest]
        driver = ("Largest line difference · " + " · ".join(drivers) + ".") if drivers else "All selected lines have the same price in both areas."
    replacements = {"MONTH":month, "MONTH_LABEL":date.fromisoformat(month + "-01").strftime("%b %Y"),
                    "LEFT":"Incomplete" if totals[0] is None else amount(totals[0]), "RIGHT":"Incomplete" if totals[1] is None else amount(totals[1]), "LINES":"".join(rows), "KEYS":"".join(controls),
                    "DELTA":escape(difference), "DRIVER":escape(driver)}
    html = page.read_text()
    for key, value in replacements.items():
        html = html.replace("@@" + key + "@@", value)
    page.write_text(html)
    return URL
