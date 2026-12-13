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

    def test_reject_wrong_coordinate(self):
        row = {"status":"SUCCESS","object":{"vectorId":2132579, "coordinate":"1.3.1.1.1.1.0.0.0.0","productId":14100063}}
        with self.assertRaisesRegex(ValueError,"definition"):
            wages.normalize([row])
