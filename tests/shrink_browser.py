"""Receipt inputs, local JSON, handoff expiry and exact public months."""
import json
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect


def check_shrink(page, home):
    page.goto(home+'shrinkflation/')
    expect(page.locator('#preview #headline')).to_contain_text('33.3% more')
    expect(page.locator('#preview #meaning')).to_contain_text('$6.00 for 500 g → $6.40 for 400 g')
    expect(page.locator('#preview #bars')).to_be_in_viewport(ratio=1)
    expect(page.locator('nav.explore a[rel=noreferrer]')).to_have_count(3)
    assert not page.locator('script[src*="/assets/"]').count()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#clear').click()
    expect(page.locator('#answer')).to_be_hidden()
    expect(page.locator('#preview')).to_be_empty()
    page.goto(home+'?product=v1353834288&areas=BC&through=2026-10#price-check')
    page.locator('#check-price').fill('3.47')
    query=parse_qs(urlsplit(page.locator('#shrink-shelf').get_attribute('href')).query)
    assert query=={'product':['v1353834288'],'area':['BC']}
    page.locator('#shrink-shelf').click()
    expect(page.locator('#state')).to_contain_text('Block cheese')
    assert page.input_value('#a-paid')==''
    page.locator('#example').click()
    expect(page.locator('#headline')).to_contain_text('33.3% more')
    expect(page.locator('#breakdown')).to_contain_text('+$1.60')
    expect(page.locator('#benchmark')).to_contain_text('British Columbia')
    page.locator('#a-barcode').fill('0011180031001')
    expect(page.locator('#analysis')).to_be_hidden()
    page.locator('#confirm').check()
    expect(page.locator('#analysis')).to_be_visible()
    page.locator('#b-barcode').fill('0011180031111')
    expect(page.locator('#confirm')).not_to_be_checked()
    page.locator('#confirm').check()
    page.locator('#b-paid').fill('4.80')
    expect(page.locator('#headline')).to_contain_text('Same unit price')
    assert '001118003' not in page.url and '4.80' not in page.url
    page.select_option('#b-unit','L')
    expect(page.locator('#warning')).to_contain_text('two weights')
    page.click('#clear')
    assert page.input_value('#a-paid')==page.input_value('#b-barcode')==''
    assert '001118003' not in page.content()
    page.click('#open-history')
    record={'date':'2026-01-01','family':'Private oats','unit':'g','quantity':500,'packs':1,
            'paid':4,'basis':'before-tax','confirmed':True}
    payload={'schema':'coolcode-receipt-history-v1','currency':'CAD',
             'records':[record,dict(record,date='2026-02-01',quantity=400)]}
    page.locator('#import').set_input_files({'name':'history.json','mimeType':'application/json',
        'buffer':json.dumps(payload).encode()})
    page.click('#use-pair')
    expect(page.locator('#headline')).to_contain_text('25% more')
    expect(page.locator('#state')).to_contain_text('Private oats')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert page.evaluate("!JSON.stringify(localStorage).includes('Private oats')")
    page.evaluate("sessionStorage.setItem('coolcode:priceatlas:receipt-pair:v1',JSON.stringify({created:1}))")
    page.goto(home+'shrinkflation/#receipt-pair')
    expect(page.locator('#state')).to_contain_text('one-time comparison')
    assert page.evaluate("sessionStorage.getItem('coolcode:priceatlas:receipt-pair:v1')===null")
