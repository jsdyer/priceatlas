"""Build the six grocery series with their original package sizes for Cart Flip."""
import json

URL = "https://coolcode.ca/priceatlas/cart-flip/"
PROVINCES = ("BC", "AB", "SK", "MB", "ON", "QC", "NB", "NS", "PE", "NL")
GOODS = (
    ("v1353834291", "apples", "Apples, per kilogram", "1 kg"),
    ("v1353834294", "bananas", "Bananas, per kilogram", "1 kg"),
    ("v1353834287", "butter", "Butter, 454 grams", "454 g"),
    ("v1353834290", "eggs", "Eggs, 1 dozen", "1 dozen"),
    ("v1353834283", "milk", "Milk, 1 litre", "1 L"),
    ("v1353834326", "bread", "White bread, 675 grams", "675 g"),
)


def write_cart_flip(stage, snapshot):
    groups = {code: snapshot["groups"][code] for code in PROVINCES if code in snapshot["groups"]}
    by_id = {p["id"]: p for p in snapshot["products"]}
    products = []
    for key, icon, name, size in GOODS:
        item = by_id.get(key)
        if not item:  # Earlier editions may predate a series.
            continue
        if item["name"] != name:
            raise ValueError(f"Check Cart Flip package for {key}: {item['name']}")
        regions = {k: v for k, v in item["regions"].items() if k in groups}
        products.append(dict(id=key, icon=icon, name=name.split(",")[0], size=size, regions=regions))
    data = dict(months=snapshot["months"], groups=groups, products=products)
    page = stage / "cart-flip/index.html"
    body = json.dumps(data, separators=(",", ":")).replace("<", r"\u003c")
    page.write_text(page.read_text().replace("<!-- cart-data -->", body))
    return URL
