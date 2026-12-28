"""Reproduce the family-budget shelf from the Statistics Canada archived table."""
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import sys

SOURCE = "https://www65.statcan.gc.ca/acyb02/1927/acyb02_19270793008-eng.htm"
OUTPUT = Path(__file__).resolve().parents[1] / 'web/data/family.json'
YEARS = ['1913'] + [str(y) for y in range(1920, 1928)]
# Local identifier, printed row, label, unit. A lowercase l stands for 1
# in many of the archived quantity cells.
FOODS = [
    ('bread', 'Bread, plain white', 'White bread', 'lb'),
    ('eggs', 'Eggs, fresh', 'Fresh eggs', 'dozen'),
    ('tea', 'Tea, black', 'Black tea', 'lb'),
    ('milk', 'Milk', 'Milk', 'quart'),
    ('steak', 'Beef, sirloin steak', 'Sirloin', 'lb'),
    ('butter', 'Butter, creamery', 'Creamery butter', 'lb'),
    ('coffee', 'Coffee', 'Coffee', 'lb'),
    ('cheese', 'Cheese, old', 'Aged cheese', 'lb'),
    ('potatoes', 'Potatoes', 'Potatoes', 'peck'),
    ('flour', 'Flour, family', 'Flour', 'lb'),
    ('sugar', 'Sugar, granulated', 'Granulated sugar', 'lb'),
    ('bacon', 'Bacon, breakfast', 'Bacon', 'lb'),
]
BUDGET = {'food': 'All foods, weekly budget', 'total': 'Grand total, weekly budget',
          'monthlyRent': 'Rent, 1 month'}


class Table(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':
            self.rows.append([])
        if tag in ('td', 'th'):
            self.cell = ''

    def handle_data(self, data):
        if self.cell is not None:
            self.cell += data

    def handle_endtag(self, tag):
        if tag in ('td', 'th'):
            self.rows[-1].append(' '.join(self.cell.split()))
            self.cell = None


def parse(text):
    table = Table()
    table.feed(text)
    if sum(row[1:] == ['Quantity', *YEARS] for row in table.rows) != 1:
        raise ValueError('Unexpected year columns')

    def get(label, unit):
        row, = (r for r in table.rows if r and r[0] == label)
        expected = {'lb': '1 lb.', 'quart': '1 qt', 'peck': '1 pk', 'dozen': '1 dozen', '$': '$'}
        if len(row) != len(YEARS) + 2 or re.sub('^l ', '1 ', row[1]) != expected[unit]:
            raise ValueError('Check units or missing columns for ' + label)
        if not all(re.fullmatch(r'[0-9]+\.[0-9]{1,3}', n) and Decimal(n) > 0 for n in row[2:]):
            raise ValueError('Check published value for ' + label)
        return [int(Decimal(n)*1000) for n in row[2:]]

    prices = {key: get(label, unit) for key, label, _, unit in FOODS}
    amounts = {key: get(label, '$') for key, label in BUDGET.items()}
    if any(food >= total for food, total in zip(amounts['food'], amounts['total'])):
        raise ValueError('Check the food and weekly total rows')
    return dict(title='The family budget · 1913 and 1920–1927',
                detail='Canada Year Book 1927/28 • 60 cities. Selected food prices only. Compare years within this table. CPI starts in 1914.',
                source=SOURCE,
                items={key: [name, unit] for key, _, name, unit in FOODS},
                rows={key: label for key, label, _, _ in FOODS},
                budget={y: {k: v[i] for k, v in amounts.items()} for i, y in enumerate(YEARS)},
                periods={y: {k: [v[i]] for k, v in prices.items()} for i, y in enumerate(YEARS)})


if __name__ == '__main__':
    data = parse(Path(sys.argv[1]).read_text(encoding='utf8'))
    OUTPUT.write_text(json.dumps(data, indent=2, ensure_ascii=False)+'\n')
