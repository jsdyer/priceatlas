"""Review the federal map separately from the monthly retail price series."""
from pathlib import Path
from decimal import Decimal
from html import escape
import json
from urllib.request import urlopen
from grocery_guides import BASE, record_shell
from northern_basket import basket_id
from nunavut_guides import slug, DATA

PATH = 'nutrition-north/'
FILE = DATA.with_name('nutrition-north.json')
MAP = 'https://services.sac-isc.gc.ca/geomatics/rest/services/NNCIM_PRD/NNCIM_COMMUNITY_ELIGIBILITY_E/FeatureServer/0'
QUERY = MAP+'/query?where=1%3D1&outFields=*&returnGeometry=false&f=json'
FIELDS = ['HIGH_SUBSIDY_LEVEL','MEDIUM_SUBSIDY_LEVEL','LOW_SUBSIDY_LEVEL','SEASONAL_SURFACE_TRANSPORT']

def rates(raw):
    if raw.get('exceededTransferLimit'):
        raise ValueError('Map query truncated')
    rows=[]
    for f in raw['features']:
        a=f['attributes']
        values=[]
        for field in FIELDS:
            if a[field] is None and field==FIELDS[-1]:
                values.append(None)
                continue
            n=Decimal(str(a[field]))*100
            if n!=int(n) or n<=0:
                raise ValueError('Review rate')
            values.append(int(n))
        rows.append([a['PROV_TERR_EN'],a['COMMUNITY'],*values])
    if not rows or len({tuple(r[:2]) for r in rows})!=len(rows):
        raise ValueError('Empty or duplicate community')
    return sorted(rows)

def review():
    try:
        with urlopen(QUERY,timeout=35) as response:
            if rates(json.load(response))==json.loads(FILE.read_text())['rows']:
                print('Federal map amounts match the dated copy.')
                return
    except Exception as error:
        print(error)
    print('::warning::Review Nutrition North rates. Keeping the dated copy until verified.')

def publish(stage):
    data=json.loads(FILE.read_text())
    survey=json.loads(DATA.read_text())['places']
    options=[]; table=[]; seen=set()
    for region,name,*values in data['rows']:
        short=name.split(' (')[0]
        key=slug(name+' '+region)
        survey_path=''
        if region=='Nunavut':
            local={'Cape Dorset':'Kinngait','Hall Beach':'Sanirajak'}.get(short,short)
            seen.add(local)
            key=slug(local)
            survey_path='../nunavut-food-price-survey/'+key+'/'
        code=escape(key)
        label=escape(name+' · '+region)
        numbers=','.join('' if n is None else str(n) for n in values)
        options.append(f'<option value="{code}" data-cents="{numbers}" data-survey="{survey_path}" data-basket="{basket_id(short)}">{label}</option>')
        cells=''.join('<td>'+('—' if n is None else f'${n/100:.2f}')+'</td>' for n in values)
        table.append(f'<tr><th scope="row">{label}</th>{cells}</tr>')
    if seen!={k for k,v in survey.items() if v['type']=='community'} or len({o.split(' data-cents')[0] for o in options})!=len(data['rows']):
        raise ValueError('Review Nunavut links and community names')
    rows=data['rows']
    title='How much does Nutrition North pay to subsidize groceries?'
    desc=f'Compare federal grocery subsidies per kilogram in {len(rows)} northern communities. Try fresh, frozen and canned fruit, then switch from air to seasonal surface shipping.'
    body=f'''<p class="stamp">Northern groceries · Canadian dollars · Map reviewed {escape(data['reviewed'])}</p>
<h1>{title}</h1><p>{desc}</p>
<p>Fly 100 kg of eligible frozen fruit to Arctic Bay and the listed subsidy comes to <strong>$1,210</strong>. Send the same weight to Iqaluit and it comes to <strong>$375</strong>. A registered business must pass the full benefit on to shoppers.</p>
<section id="freight" hidden><h2>Send the same shipment to two places</h2>
<div class="dest">{''.join(f'<label>Destination {letter}<select id="{letter}">'+''.join(options)+'</select></label>' for letter in 'AB')}</div>
<div class="loads"><label>Eligible weight (kg)<input type="number" id="kg" min="0.01" max="1000000" step=".01" value="100"></label>
<div class="picks" role="group" aria-label="Shipment weight">{''.join(f'<button data-kg="{n}">{n:,} kg</button>' for n in [1,100,1000])}</div></div>
<p>Choose a shipment. The bars show the subsidy for the same weight in every category.</p>
<div class="picks" role="group" aria-label="Shipment">{''.join(f'<button data-kind="{i}">{s}</button>' for i,s in enumerate(['Frozen fruit','Fresh fruit','Canned fruit','Seasonal surface']))}</div>
<div aria-live="polite" aria-atomic="true" id="result"></div><a id="share">Link to this shipment</a></section>
<p><a id="weekly-link" href="../northern-food-basket/">Compare weekly food costs for these communities →</a> The federal basket measures a separate grocery estimate for a family of four.</p>
<h2>Why does the packaging matter?</h2>
<p>For air freight, frozen fruit gets the high rate, fresh fruit the medium rate and canned fruit the low rate. Even the juice container matters. An individual carton of unsweetened juice up to 250 mL gets the medium rate. A can or a larger container gets the low rate.</p>
<p>Eligible shipments by seasonal winter road, barge or sealift use a separate community rate. A dash means the map lists no surface rate. Confirm the route and item with the program. Country food and local production can have separate rules.</p>
<h2>Who receives the money?</h2><p>Registered recipients claim eligible kilograms at the destination rate. The calculation multiplies that rate by your shipment weight and rounds to cents. It cannot tell us a store’s freight cost, profit, actual claim or shelf price. The <a href="../nunavut-food-price-survey/">March 2025 Nunavut price survey</a> measures shelf prices separately. Subtracting the subsidy again could count the saving twice.</p>
<details><summary>All {len(rows)} community rates in dollars per kg</summary><div class="scroll" tabindex="0" role="region" aria-label="Community rates"><table><thead><tr><th>Destination</th><th>Air high</th><th>Air medium</th><th>Air low</th><th>Surface</th></tr></thead><tbody>{''.join(table)}</tbody></table></div></details>
<h2>Check the federal sources</h2><p>Rates are a dated copy of the <a href="https://geo.sac-isc.gc.ca/NNCIM-CINNC/index-eng.html">Nutrition North Canada map</a> and its <a href="{MAP}">community data</a>. Check the current map before budgeting. The weekly grocery price release has a separate date.</p>
<p><a href="https://www.nutritionnorthcanada.gc.ca/eng/1415548276694/1415548329309">Eligible products and transport rules</a> · <a href="https://www.nutritionnorthcanada.gc.ca/eng/1415538638170/1415538670874">Claims and pass-through rules</a> · <a href="/connections/company-costs/">Try the business quiz</a></p>
<script type="module" src="./shipment.mjs"></script>'''
    html=record_shell(title,desc,PATH,body).replace('</head>','<link rel="stylesheet" href="./shipment.css"></head>')
    (stage/PATH/'index.html').write_text(html)
    return BASE+PATH

if __name__=='__main__':
    review()
