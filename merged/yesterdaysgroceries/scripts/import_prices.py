"""Rebuild the fixed historical receipts from published CSV inputs."""
import csv,io,json,sys,zipfile
from decimal import Decimal
from pathlib import Path
DATA=Path(__file__).resolve().parents[1]/'web/data'
def rows(path,name):
    with zipfile.ZipFile(path) as z,io.TextIOWrapper(z.open(name+'.csv'),encoding='utf-8-sig') as f:
        yield from csv.DictReader(f)
def main(directory,survey,cpi):
    data={k:dict(json.loads((DATA/(k+'.json')).read_text()),items={},periods={}) for k in ['urban','yearbook','survey']}
    for name in ['annual-prices','postwar-prices','yearbook-prices']:
        with (Path(directory)/(name+'.csv')).open() as f:
            for r in csv.DictReader(f):
                k=r.get('period',r.get('year'));item=r['item']
                if name=='yearbook-prices' and (k not in ('1935','2008') or item in ('quart','skimmed')):continue
                d=data['yearbook' if name=='yearbook-prices' else 'urban']
                url=r.get('source_url','https://publications.gc.ca/collections/collection_2017/statcan/CS62-514-1960-eng.pdf')+'#page='+r['pdf_page']
                d['items'][item]=[r['label'],r['unit']]
                d['periods'].setdefault(k,{})[item]=[int(Decimal(r['cents'])*10),url]
    vectors=json.loads((DATA/'settings.json').read_text())['surveyVectors']
    d=data['survey']
    for r in rows(survey,'18100002'):
        key=r['VECTOR'];label=r['Products']
        if key not in vectors or not r['VALUE'] or r['GEO']!='Canada':continue
        d['items'][key]=label.rsplit(', ',1) if ', ' in label else [label,'package']
        d['periods'].setdefault(r['REF_DATE'],{})[key]=[int(Decimal(r['VALUE'])*1000)]
    if set(d['items'])!=set(vectors):raise ValueError('Missing survey product')
    index={r['REF_DATE']:float(r['VALUE']) for r in rows(cpi,'18100005') if r['VECTOR']=='v41693271' and r['VALUE']}
    if not all(k[:4] in index for d in data.values() for k in d['periods']):raise ValueError('Missing CPI')
    for k,d in data.items():(DATA/(k+'.json')).write_text(json.dumps(d,ensure_ascii=False,separators=(',',':'))+'\n')
    (DATA/'cpi.json').write_text(json.dumps(index,indent=2)+'\n')
if __name__=='__main__':main(*sys.argv[1:])
