from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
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

    def snapshot(self, day):
        return dict(wages.normalize(self.series()), checked=f"2023-04-{day}")

    @patch("wages.time.sleep")
    @patch("wages.print", new=lambda *args: None)
    def test_timeout_keeps_last_published_values_and_date_even_after_an_earlier_failure(self, sleep):
        seed, previous = self.snapshot(13), self.snapshot(18)
        previous["areas"]["BC"]["median"]["rates"]["2023-04"] = 26.75
        previous["fallback"] = True
        with patch("wages.urlopen", side_effect=[
            BytesIO(json.dumps(previous).encode()), TimeoutError(), TimeoutError(),
        ]) as read:
            self.assertEqual(wages.update(seed), previous)
        self.assertEqual([call.args[0].get_method() for call in read.call_args_list], ["GET", "POST", "POST"])
        sleep.assert_called_once()

    @patch("wages.time.sleep")
    def test_timeout_then_success_clears_fallback(self, sleep):
        previous = dict(self.snapshot(18), fallback=True)
        rows = self.series()
        with patch("wages.urlopen", side_effect=[
            BytesIO(json.dumps(previous).encode()), TimeoutError(), BytesIO(json.dumps(rows).encode()),
        ]):
            self.assertEqual(wages.update(self.snapshot(13)), wages.normalize(rows))
        sleep.assert_called_once()

    @patch("wages.print", new=lambda *args: None)
    def test_good_published_coverage_beats_regressed_live_response(self):
        seed, previous = self.snapshot(13), self.snapshot(18)
        rates = seed["areas"]["BC"]["median"]["rates"]
        del rates[max(rates)]
        with patch("wages.urlopen", return_value=BytesIO(json.dumps(previous).encode())), \
             patch("wages.fetch", return_value=dict(seed, checked="2023-04-19")):
            self.assertEqual(wages.update(seed), dict(previous, fallback=True))

    @patch("wages.print", new=lambda *args: None)
    def test_corrupt_or_unavailable_published_copy_cannot_replace_live_data(self):
        seed, current = self.snapshot(13), self.snapshot(19)
        broken = self.snapshot(18)
        broken["areas"]["NS"]["median"]["vector"] = 123
        for bad in [broken, dict(seed, checked="9999-01-01"), dict(seed, areas={}), None]:
            with patch("wages.urlopen", return_value=BytesIO(json.dumps(bad).encode())), \
                 patch("wages.fetch", return_value=current):
                self.assertEqual(wages.update(seed), current)
        with patch("wages.urlopen", side_effect=[
            OSError(), HTTPError(wages.URL, 403, "Denied", {}, None),
        ]) as read:
            with self.assertRaisesRegex(RuntimeError, "Neither"):
                wages.update(seed)
        self.assertEqual(read.call_count, 2)

    @patch("wages.print", new=lambda *args: None)
    def test_newer_verified_local_capture_supersedes_older_published_copy(self):
        older, newer = self.snapshot(13), self.snapshot(21)
        with patch("wages.urlopen", return_value=BytesIO(json.dumps(older).encode())), \
             patch("wages.fetch", side_effect=TimeoutError()):
            self.assertEqual(wages.update(newer), dict(newer, fallback=True))

    def test_offline_build_only_uses_seed(self):
        with TemporaryDirectory() as folder, patch("wages.urlopen") as read:
            stage = Path(folder)
            (stage / "work-time").mkdir()
            wages.publish(stage, False)
            self.assertEqual(json.loads((stage / "work-time/hourly.json").read_text()), json.loads(wages.SEED.read_text()))
            read.assert_not_called()
