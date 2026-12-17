"""Read 22 monthly all-industry employee hourly wage vectors in one request."""
import json
from datetime import date
from math import isfinite
from pathlib import Path
from urllib.request import Request, urlopen

# 14-10-0063-01, both full- and part-time employees, total gender, ages 15+.
# Province code maps to (geography dimension, average vector, median vector).
VECTORS = {
    "CA": (1, 2132579, 2132581), "NL": (2, 2135999, 2136001),
    "PE": (3, 2139419, 2139421), "NS": (4, 2142839, 2142841),
    "NB": (5, 2146259, 2146261), "QC": (6, 2149679, 2149681),
    "ON": (7, 2153099, 2153101), "MB": (8, 2156519, 2156521),
    "SK": (9, 2159939, 2159941), "AB": (10, 2163359, 2163361),
    "BC": (11, 2166779, 2166781)
}
URL = "https://www150.statcan.gc.ca/t1/wds/rest/getDataFromVectorsAndLatestNPeriods"
WINDOW = 160
SEED = Path(__file__).resolve().parents[1] / "data/hourly.json"


def normalize(rows):
    indexed = {}
    for row in rows:
        if row["status"] != "SUCCESS":
            raise ValueError("Wage service returned an unsuccessful series")
        item = row["object"]
        vector = item["vectorId"]
        if vector in indexed:
            raise ValueError("Duplicate wage vector")
        indexed[vector] = item
    if set(indexed) != {v for group in VECTORS.values() for v in group[1:]}:
        raise ValueError("Wage definition or set of vectors changed")
    release = None
    result = {"checked": date.today().isoformat(), "areas": {}}
    for code, (geo, avg, med) in VECTORS.items():
        area = result["areas"][code] = {}
        for field, dimension, vector in [("average", 2, avg), ("median", 4, med)]:
            rec = indexed[vector]
            if rec["productId"] != 14100063 or rec["coordinate"] != f"{geo}.{dimension}.1.1.1.1.0.0.0.0":
                raise ValueError("Wage definition changed")
            data = {}
            periods = set()
            for point in rec["vectorDataPoint"]:
                period = date.fromisoformat(point["refPer"])
                key = period.isoformat()[:7]
                if point["frequencyCode"] != 6 or period.day != 1 or point["scalarFactorCode"] != 0 or key in periods:
                    raise ValueError("Unexpected wage unit or period")
                periods.add(key)
                val = point["value"]
                if val is None or point["statusCode"] != 0 or point["symbolCode"] != 0:
                    continue
                if type(val) not in (int, float) or not isfinite(val) or val <= 0:
                    raise ValueError("Invalid hourly wage")
                data[key] = val
            # Require every source month even if its value is suppressed. All
            # vectors in this table are requested in one rolling window.
            month_ids = [int(k[:4]) * 12 + int(k[5:]) for k in periods]
            if (len(periods) != WINDOW or max(month_ids) - min(month_ids) != WINDOW - 1
                    or (release is not None and periods != release)):
                raise ValueError("Incomplete or misaligned wage months")
            release = periods
            if len(data) < 60:
                raise ValueError("Incomplete wage series")
            area[field] = {"vector": vector, "rates": data}
    return result


def fetch():
    payload = [{"vectorId": v, "latestN": WINDOW} for group in VECTORS.values() for v in group[1:]]
    req = Request(URL, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json",
                  "User-Agent": "CoolCode Canadian Price Atlas (+https://coolcode.ca/priceatlas/)"})
    with urlopen(req, timeout=50) as stream:
        return normalize(json.load(stream))


def publish(stage, online):
    snapshot = json.loads(SEED.read_text())
    if online:
        try:
            latest = fetch()
            for code, area in snapshot["areas"].items():
                for key, series in area.items():
                    if max(latest["areas"][code][key]["rates"]) < max(series["rates"]):
                        raise ValueError("Wage coverage regressed")
            snapshot = latest
        except (OSError, ValueError, KeyError, TypeError) as exc:
            print(f"::warning::Using the dated hourly wage snapshot ({type(exc).__name__})")
            snapshot["fallback"] = True
    (stage / "work-time/hourly.json").write_text(json.dumps(snapshot, separators=(",", ":")))
    return "https://coolcode.ca/priceatlas/work-time/"


if __name__ == "__main__":
    SEED.write_text(json.dumps(fetch(), indent=2) + "\n")
