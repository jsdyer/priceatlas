import csv
import io
import unittest
from test_build import FIELDS, fixture, normalize, table, unit_size
from price_audit import review_price_rows


def raw(rows):
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=FIELDS)
    writer.writeheader()
    writer.writerows(rows)
    return stream.getvalue().encode()


class Audit(unittest.TestCase):
    def test_counts_and_order_independent_history(self):
        rows = fixture()
        rows[0].update(VALUE='', STATUS='..')
        snapshot = normalize(table(rows))
        report, reference = review_price_rows(raw(rows), snapshot, None)
        self.assertEqual(report['sourceRows'], len(rows))
        self.assertEqual(report['observedRows'], len(rows)-1)
        self.assertEqual(report['unavailableRows'], 1)
        self.assertEqual(report['seriesCount'], len({r['VECTOR'] for r in rows}))
        review_price_rows(raw(reversed(rows)), snapshot, reference)
        # A new month can be added without changing the reviewed history.
        rows.extend([{**row, 'REF_DATE': '2026-10'} for row in rows if row['REF_DATE'] == '2026-09'])
        review_price_rows(raw(rows), normalize(table(rows)), reference)

    def test_missing_first_row_or_whole_series_and_switch(self):
        rows = fixture()
        _, reference = review_price_rows(raw(rows), normalize(table(rows)), None)
        for changed in (rows[1:], [r for r in rows if r['VECTOR'] != 'v1100'],
                        [{**r, 'VECTOR': {'v1100': 'v1101', 'v1101': 'v1100'}.get(r['VECTOR'], r['VECTOR'])} for r in rows]):
            with self.assertRaisesRegex(ValueError, 'Review source revisions'):
                review_price_rows(raw(changed), normalize(table(changed)), reference)

    def test_check_output_against_input_and_status(self):
        rows = fixture()
        snapshot = normalize(table(rows))
        snapshot['products'][0]['regions']['CA'][0] = 99
        with self.assertRaisesRegex(ValueError, 'Price mismatch'):
            review_price_rows(raw(rows), snapshot, None)
        for invalid in ({'VALUE': ''}, {'VALUE': '', 'STATUS': 'r'}, {'STATUS': '???'}):
            with self.assertRaises(ValueError):
                normalize(table([{**rows[0], **invalid}, *rows[1:]]))
        with self.assertRaises(ValueError):
            unit_size('Milk, 0 litres')
