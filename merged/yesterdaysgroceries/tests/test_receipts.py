from html import unescape
import json
from pathlib import Path
import re
import sys
import unittest
from urllib.parse import parse_qs

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build import ROOT, build
from receipts import read_line


class Receipts(unittest.TestCase):
    def test_receipts_and_reopened_inputs(self):
        build()
        root = ROOT / 'dist'
        for slug, totals in [('first-world-war', (842,1397)), ('1935-vs-2008',(3150,55040)),
                             ('1960s',(1581,1712)), ('december-roast',(26330,60510))]:
            path = f'receipts/{slug}/'
            page = unescape((root / path / 'index.html').read_text())
            self.assertIn(f'./{path}', (root / 'index.html').read_text())
            self.assertIn(f'rel="canonical" href="https://coolcode.ca/yesterdaysgroceries/{path}"', page)
            receipt = re.search(r'class="reopen" href="../../#([^"]+)"', page)[1]
            state = {k:v[0] for k,v in parse_qs(receipt).items()}
            shelf = json.loads((root / 'data' / (state['s']+'.json')).read_text())
            for key, expected in zip(('p','c'),totals):
                prices = shelf['periods'][state[key]]
                self.assertEqual(sum(prices[item][0] * int(q) for item,q in
                                     (s.split('.') for s in state['q'].split(','))), expected)
                self.assertIn(f'${expected / 1000:.2f}',page)
            if slug == '1935-vs-2008':
                for value in ['$49.23','$49.57','receipt=3150&from=1935&to=2008']:
                    self.assertIn(value, page)
            if slug == 'first-world-war':
                self.assertIn('$0.842 ×', page)
                self.assertIn('was in 1917',page)
        with self.assertRaises(ValueError):
            read_line({'periods':{'1914':{}}}, '1914','eggs')
