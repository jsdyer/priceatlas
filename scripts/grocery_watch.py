"""Build two independent charts using public weekly releases and basket totals only."""

import csv
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from html.parser import HTMLParser
import io
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen

HOME = "https://coolcode.ca/priceatlas/grocery-watch/"
SEED = Path(__file__).resolve().parents[1] / "data/grocery-watch.json"
SOURCES = {
    "index": "https://vynn.ai/index/weekly",
    "week": "https://grocerypulse.ca/free-data/basket-totals.csv",
    "month": "https://grocerypulse.ca/free-data/basket-totals-monthly.csv",
}


def require(ok):
    if not ok:
        raise ValueError("Unexpected grocery chart data")


def day(value):
    result = date.fromisoformat(value)
    require(result.isoformat() == value)
    return value


class Releases(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = {}
        self.cells = None
        self.cell = None
        self.week = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.cells, self.week = [], None
        elif self.cells is not None:
            if tag in ("td", "th"):
                self.cell = ""
            if tag == "a":
                m = re.fullmatch(
                    r"/index/weekly/(\d{4}-\d\d-\d\d)/?", dict(attrs).get("href") or ""
                )
                if m:
                    self.week = day(m[1])

    def handle_data(self, data):
        if self.cell is not None:
            self.cell += data

    def handle_endtag(self, tag):
        if self.cells is None:
            return
        if tag in ("td", "th") and self.cell is not None:
            self.cells.append(self.cell.strip())
            self.cell = None
        if tag == "tr":
            if self.week:
                label, value, change, count = self.cells
                require(self.week not in self.rows and 0 < float(value) < 10000)
                require(change == "—" or re.fullmatch(r"[+−-]?\d+(\.\d+)?%", change))
                n = None if count == "—" else int(count.replace(",", ""))
                require(n is None or n > 0)
                self.rows[self.week] = dict(
                    date=self.week,
                    value=float(value),
                    change=None if change == "—" else change,
                    items=n,
                    setup="setup period" in label.lower(),
                )
            self.cells = None


def releases(text):
    parser = Releases()
    parser.feed(text)
    parser.close()
    require(parser.rows)
    return [parser.rows[d] for d in sorted(parser.rows)]


def baskets(text):
    results = {}
    for r in csv.DictReader(io.StringIO(text.lstrip("\ufeff"))):
        captured, through = day(r["captured_on"]), day(r["prices_through"])
        require(through <= captured and day(r["month"] + "-01"))
        cents = Decimal(r["basket_total_cad"]) * 100
        observed, estimated = int(r["items_observed"]), int(r["items_estimated"])
        require(
            0 < cents < 10000000
            and int(cents) == cents
            and min(observed, estimated) >= 0
            and observed + estimated == 50
        )
        require(
            r["in_lowest_group"] in ("true", "false")
            and r["city_result"] in ("not_compared", "lowest", "too_close_to_call")
        )
        key = (captured, r["city_slug"], r["chain_key"])
        require(
            key not in results
            and all(key)
            and r["city"]
            and r["province"]
            and r["chain"]
        )
        results[key] = dict(
            date=captured,
            month=r["month"],
            through=through,
            slug=r["city_slug"],
            city=r["city"] + ", " + r["province"],
            chain=r["chain"],
            cents=int(cents),
            estimated=estimated,
            observed=observed,
            result=r["city_result"],
            low=r["in_lowest_group"] == "true",
        )
    require(results)
    return [results[key] for key in sorted(results)]


def fetch(url):
    request = Request(
        url,
        headers={
            "User-Agent": "CoolCode Price Atlas (+https://coolcode.ca/priceatlas/)"
        },
    )
    with urlopen(request, timeout=25) as response:
        return response.read(8_000_000).decode("utf-8-sig")


def snapshot(key, raw, accessed):
    return dict(
        source=SOURCES[key],
        accessed=day(accessed),
        rows=(releases if key == "index" else baskets)(raw),
        fallback=False,
    )


def latest(entry):
    return max(day(r["date"]) for r in entry["rows"])


def update(seed, accessed, read=fetch):
    # A failure in one publisher must not roll the other sources back to the starter.
    try:
        previous = json.loads(read(HOME + "data.json"))
        require(isinstance(previous, dict) and previous.get("schema") == 1)
    except (OSError, ValueError):
        previous = {}
    out = {"schema": 1}
    for key, url in SOURCES.items():
        old = seed[key]
        try:
            last = previous[key]
            if last["source"] == url and (latest(last), day(last["accessed"])) >= (
                latest(old),
                old["accessed"],
            ):
                old = last
        except (KeyError, ValueError, TypeError):
            pass
        try:
            new = snapshot(key, read(url), accessed)
            require(latest(new) >= latest(old))
            if key == "index":
                require(
                    {r["date"] for r in old["rows"]} <= {r["date"] for r in new["rows"]}
                )
            out[key] = new
        except (
            OSError,
            ValueError,
            InvalidOperation,
            TypeError,
            KeyError,
            csv.Error,
        ) as err:
            print(
                f"::warning::Could not update {key} ({type(err).__name__}). Keeping observations through {latest(old)}."
            )
            out[key] = dict(old, fallback=True)
    return out


def publish(stage, refresh):
    data = json.loads(SEED.read_text(encoding="utf8"))
    if refresh:
        data = update(data, datetime.now(timezone.utc).date().isoformat())
    (stage / "grocery-watch/data.json").write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
    )
    return HOME
