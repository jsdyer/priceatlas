"""Verify StatCan monthly assignments independently of the area/time arrays."""
import csv
from decimal import Decimal
import hashlib
import io
import json
from pathlib import Path


def review_price_rows(raw, snapshot, reference):
    """Read the input a second time and match each observation against the serialized output."""
    periods = {m: i for i, m in enumerate(snapshot['months'])}
    vectors = {}
    for product in snapshot['products']:
        for code, vector in product['vectors'].items():
            if vector in vectors:
                raise ValueError('Price output contains a duplicate StatCan vector')
            vectors[vector] = (product['name'], snapshot['coverage'][code]['source_name'],
                               product['regions'][code])
    cutoff = reference['through'] if reference else snapshot['months'][-1]
    if cutoff not in periods:
        raise ValueError(f'The price source rolled back or is missing the reviewed month {cutoff}')
    seen = set()
    reviewed = []
    observed = 0
    with io.TextIOWrapper(io.BytesIO(raw), encoding='utf-8-sig', newline='') as file:
        reader = csv.reader(file, strict=True)
        fields = next(reader)
        keys = [fields.index(k) for k in ('VECTOR', 'REF_DATE', 'GEO', 'Products', 'VALUE', 'STATUS')]
        for row in reader:
            if not row:
                continue
            vector, month, area, label, value, status = (row[i] for i in keys)
            if vector not in vectors or month not in periods or (vector, month) in seen:
                raise ValueError(f'Unmatched or duplicate price row at line {reader.line_num}')
            seen.add((vector, month))
            product, place, prices = vectors[vector]
            if (product, place) != (label.strip(), area):
                raise ValueError(f'Product or geography mismatch for {vector} in {month}')
            actual = prices[periods[month]]
            if status in {'..', '...', 'F', 'x'} or not value:
                if actual is not None:
                    raise ValueError(f'Unavailable price filled for {vector} in {month}')
                amount = None
            else:
                if actual is None or Decimal(value) != Decimal(str(actual)):
                    raise ValueError(f'Price mismatch for {vector} in {month}')
                amount = int(Decimal(value) * 100)
                observed += 1
            if month <= cutoff:
                reviewed.append((vector, month, area, label, status, amount))
    output_count = sum(price is not None for p in snapshot['products']
                       for series in p['regions'].values() for price in series)
    if output_count != observed or {vector for vector, _ in seen} != set(vectors):
        raise ValueError('Price output and source do not reconcile')
    canonical = json.dumps(sorted(reviewed), ensure_ascii=False, separators=(',', ':')).encode()
    review = {'through': cutoff, 'sourceRows': len(reviewed), 'sha256': hashlib.sha256(canonical).hexdigest()}
    if reference and reference != review:
        raise ValueError(f'StatCan observations through {cutoff} changed. Review source revisions before updating price-reference.json.')
    return {'sourceRows': len(seen), 'observedRows': observed, 'unavailableRows': len(seen) - observed,
            'seriesCount': len(vectors), 'csvSha256': hashlib.sha256(raw).hexdigest(),
            'latestMonth': snapshot['months'][-1]}, review


def main():
    """Print a candidate for human review from an offline build and corresponding source."""
    import argparse
    from zipfile import ZipFile
    parser = argparse.ArgumentParser(description=main.__doc__)
    parser.add_argument('archive', type=Path)
    args = parser.parse_args()
    with ZipFile(args.archive) as archive:
        raw = archive.read('18100245.csv')
    snapshot = json.loads((Path(__file__).resolve().parents[1] / 'dist/snapshot.json').read_bytes())
    totals, review = review_price_rows(raw, snapshot, None)
    print(json.dumps(totals))
    print(json.dumps(review, indent=2))


if __name__ == '__main__':
    main()
