"""Read 22 monthly all-industry employee hourly wage vectors in one request."""
import json
import time
from datetime import date, datetime, timezone
from http.client import HTTPException
from math import isfinite
from pathlib import Path
from urllib.error import HTTPError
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
HOME = "https://coolcode.ca/priceatlas/work-time/"
WINDOW = 160
SEED = Path(__file__).resolve().parents[1] / "data/hourly.json"
SOURCE_ERRORS = (OSError, HTTPException, ValueError, KeyError, TypeError, OverflowError)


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
    result = {"checked": datetime.now(timezone.utc).date().isoformat(), "areas": {}}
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
    for attempt in range(2):
        try:
            with urlopen(req, timeout=50) as stream:
                return normalize(json.load(stream))
        except (OSError, HTTPException) as exc:
            if attempt or (isinstance(exc, HTTPError) and exc.code < 500):
                raise
            time.sleep(3)


def validate_snapshot(snapshot, baseline):
    """Check the compact published format, which omits suppressed observations."""
    checked = date.fromisoformat(snapshot["checked"])
    if (checked.isoformat() != snapshot["checked"] or checked > datetime.now(timezone.utc).date()
            or snapshot["checked"] < baseline["checked"]):
        raise ValueError("Invalid or regressed wage check date")
    if set(snapshot["areas"]) != set(VECTORS) or set(snapshot) - {"areas", "checked", "fallback"}:
        raise ValueError("Unexpected wage snapshot")
    months = set()
    for code, (_, avg, med) in VECTORS.items():
        area = snapshot["areas"][code]
        if set(area) != {"average", "median"}:
            raise ValueError("Missing wage measure")
        for key, vector in (("average", avg), ("median", med)):
            series = area[key]
            if set(series) != {"rates", "vector"} or series["vector"] != vector:
                raise ValueError("Wage vector changed")
            rates = series["rates"]
            if not isinstance(rates, dict) or not 60 <= len(rates) <= WINDOW:
                raise ValueError("Incomplete wage series")
            if max(rates) < max(baseline["areas"][code][key]["rates"]):
                raise ValueError("Wage coverage regressed")
            for key_month, val in rates.items():
                month = date.fromisoformat(key_month + "-01")
                if month.isoformat()[:7] != key_month or month > checked:
                    raise ValueError("Unexpected wage month")
                months.add(month.year * 12 + month.month)
                if type(val) not in (int, float) or not isfinite(val) or val <= 0:
                    raise ValueError("Invalid hourly wage")
    if max(months) - min(months) >= WINDOW:
        raise ValueError("Misaligned wage months")
    return snapshot


def update(seed):
    # Pages builds start from the committed seed, even after newer deployments.
    req = Request(HOME + "hourly.json", headers={"Cache-Control": "no-cache"})
    try:
        with urlopen(req, timeout=15) as stream:
            saved = json.loads(stream.read(512_000))
        # A separately refreshed local capture can legitimately be newer than Pages.
        # Verify both against the older edition before deciding which to keep.
        if isinstance(saved, dict) and isinstance(saved.get("checked"), str) and saved["checked"] < seed["checked"]:
            previous = validate_snapshot(seed, validate_snapshot(saved, saved))
        else:
            previous = validate_snapshot(saved, seed)
    except SOURCE_ERRORS as exc:
        print(f"::warning::Could not verify published hourly wages ({type(exc).__name__})")
        previous = None
    try:
        return validate_snapshot(fetch(), previous or seed)
    except SOURCE_ERRORS as exc:
        if previous is None:
            raise RuntimeError("Neither current nor published hourly wages could be verified") from exc
        print(f"::warning::Wage update failed ({type(exc).__name__}). Keeping wages checked {previous['checked']}.")
        return dict(previous, fallback=True)


def publish(stage, online):
    snapshot = json.loads(SEED.read_text())
    if online:
        snapshot = update(snapshot)
    (stage / "work-time/hourly.json").write_text(json.dumps(snapshot, separators=(",", ":")))
    return HOME


if __name__ == "__main__":
    SEED.write_text(json.dumps(fetch(), indent=2) + "\n")
