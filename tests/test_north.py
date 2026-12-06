import json,sys,unittest
from tempfile import TemporaryDirectory
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import north

class NorthTest(unittest.TestCase):
    def test_review(self):
        a=dict(COMMUNITY='Test',PROV_TERR_EN='Nunavut',**dict(zip(north.FIELDS,[12.1,11,8.5,None])))
        data=dict(features=[dict(attributes=a)])
        self.assertEqual(north.rates(data)[0][2:],[1210,1100,850,None])
        with self.assertRaises(ValueError):
            north.rates(dict(data,exceededTransferLimit=True))
        a[north.FIELDS[0]]=1.011
        with self.assertRaises(ValueError):
            north.rates(data)

    def test_edition(self):
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/north.PATH).mkdir()
            url=north.publish(root)
            page=(root/north.PATH/'index.html').read_text()
            self.assertIn(url,page)
            self.assertIn('kinngait/',page)
            self.assertIn('sanirajak/',page)
            self.assertEqual(page.count('<option '),248)
            self.assertEqual(page.count('data-survey="../'),50)
            self.assertIn('data-cents="1210,1100,850,265"',page)
