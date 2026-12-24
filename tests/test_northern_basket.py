from copy import deepcopy
import csv
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import northern_basket as nb


class Weekly(unittest.TestCase):
    def setUp(self):
        self.rows=json.loads(nb.DATA.read_bytes())

    def test_release(self):
        records=nb.checked(self.rows)
        links=nb.rate_links(records)
        self.assertEqual(len(set(links.values())),124)
        self.assertEqual(links['kinngait'],'kinngait')
        self.assertEqual(links['old-crow'],'old-crow-yukon')
        self.assertEqual(links['sanirajak'],'sanirajak')
        self.assertEqual(len([r for r in records[1:] if r['costs'][-1] is not None]),87)
        self.assertEqual(len([r for r in records[1:] if r['costs'][0] is not None]),63)
        self.assertIsNone(nb.as_int('not availablen/a'))
        with self.assertRaises(ValueError):
            nb.as_int('')

    def test_tamper(self):
        self.assertEqual(nb.digest(self.rows),nb.digest(self.rows[::-1]))
        for mutate in [lambda r:r.pop(),lambda r:r.__setitem__(2,r[1]),
                       lambda r:r[1].update(coverage=101),
                       lambda r:r[1]['costs'].__setitem__(-1,522)]:
            rows=deepcopy(self.rows)
            mutate(rows)
            with self.assertRaises(ValueError):
                nb.checked(rows)

    def test_parser_rejects_partial_and_reordered_headers(self):
        with self.assertRaisesRegex(ValueError,'regional tables'):
            nb.transform(b'<table><tr><td>12</td></tr></table>')
        with self.assertRaisesRegex(ValueError,'month order'):
            nb.transform(b'<table><tr><td>April 2026</td></tr></table>'*15)

    def test_static_data_and_export(self):
        with TemporaryDirectory() as d:
            stage=Path(d)
            url=nb.publish(stage)
            page=(stage/nb.PATH/'index.html').read_text()
            self.assertIn(url,page)
            self.assertIn(nb.SOURCE,page)
            self.assertIn('"@type": "Dataset"',page)
            self.assertIn(nb.BASE+nb.PATH+'weekly-costs.csv',page)
            with (stage/nb.PATH/'weekly-costs.csv').open(encoding='utf-8-sig',newline='') as f:
                rows=list(csv.DictReader(f))
            self.assertEqual(len(rows),125)
            values={r['Community or program average']:r['March 2026 weekly CAD'] for r in rows}
            self.assertEqual(values['Iqaluit'],'591')
            self.assertEqual(values['Old Crow'],'778')
            self.assertEqual(values['Fox Lake'],'')
