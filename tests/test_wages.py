import json
from pathlib import Path
import unittest
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import wages


class TestWages(unittest.TestCase):
    def test_saved_wages(self):
        data = json.loads(wages.SEED.read_text())
        self.assertEqual(set(data["areas"]), set(wages.VECTORS))
        for area, (_, avg, med) in wages.VECTORS.items():
            for name, vector in (("average",avg),("median",med)):
                item=data['areas'][area][name]
                self.assertEqual(item['vector'],vector)
                self.assertGreater(len(item['rates']),60)
                self.assertTrue(all(value>0 for value in item['rates'].values()))

    def series(self):
        rows = []
        for geo, avg, med in wages.VECTORS.values():
            for vector, dim in ((avg, 2), (med, 4)):
                points = [dict(refPer=f"{2010 + n // 12}-{1 + n % 12:02}-01", frequencyCode=6,
                               scalarFactorCode=0, statusCode=0, symbolCode=0, value=21.5)
                          for n in range(wages.WINDOW)]
                rows.append(dict(status='SUCCESS', object=dict(vectorId=vector, productId=14100063,
                    coordinate=f'{geo}.{dim}.1.1.1.1.0.0.0.0', vectorDataPoint=points)))
        return rows

    def test_damaged_window_never_looks_like_a_fresh_wage_release(self):
        rows = self.series()
        points = rows[0]['object']['vectorDataPoint']
        points[6]['value'] = None
        self.assertNotIn('2010-07', wages.normalize(rows)['areas']['CA']['average']['rates'])
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            wages.normalize(rows + [rows[0]])
        points.append(points[6])
        with self.assertRaisesRegex(ValueError, 'period'):
            wages.normalize(rows)
        points.pop()
        points[7]['value'] = True
        with self.assertRaisesRegex(ValueError, 'hourly wage'):
            wages.normalize(rows)
        points.pop(7)
        with self.assertRaisesRegex(ValueError, 'months'):
            wages.normalize(rows)
        points.append(dict(points[-1], refPer='2026-01-01'))
        with self.assertRaisesRegex(ValueError, 'months'):
            wages.normalize(rows)

    def test_reject_wrong_coordinate(self):
        rows = self.series()
        rows[0]['object']['coordinate'] = "1.3.1.1.1.1.0.0.0.0"
        with self.assertRaisesRegex(ValueError,"definition"):
            wages.normalize(rows)
