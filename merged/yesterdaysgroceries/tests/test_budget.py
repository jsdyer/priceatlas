from pathlib import Path
import json
import sys
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from import_budget import parse, OUTPUT, YEARS, BUDGET, FOODS


class BudgetImportTests(unittest.TestCase):
    def setUp(self):
        def row(label, unit, values):
            return '<tr><th>' + label + '</th><td>' + unit + '</td>' + ''.join(
                '<td>' + n + '</td>' for n in values) + '</tr>'
        table = row('', 'Quantity', YEARS)
        units = {'lb': 'l lb.', 'quart': 'l qt', 'dozen': '1 dozen', 'peck': '1 pk'}
        for _, label, _, unit in reversed(FOODS):
            table += row(label, units[unit], ['0.308'] * len(YEARS))
        for key, label in BUDGET.items():
            table += row(label, '$', ['21.201' if key=='total' else '11.001'] * len(YEARS))
        self.table = table

    def test_parse_exact_and_match_published_inputs(self):
        data = parse(self.table)
        self.assertEqual(data['periods']['1927']['steak'], [308])
        self.assertEqual(data['budget']['1927']['total'], 21201)
        edition = json.loads(OUTPUT.read_text())
        self.assertEqual(edition['rows'], data['rows'])
        self.assertEqual(edition['source'], data['source'])

    def test_invalid_editions_do_not_parse(self):
        for old, new in [('1913', '1914'), ('0.308', ''), ('0.308', '0.0308'), ('Milk',''),
                         ('l qt','1 lb.'), ('21.201','9.500')]:
            with self.assertRaises(ValueError):
                parse(self.table.replace(old, new, 1))
        with self.assertRaises(ValueError):
            parse(self.table + self.table)
