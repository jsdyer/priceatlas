"""Whole bundles, stale clipping protection and private handoff on both layouts."""
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect


def check_deals(page, home):
    page.goto(home+'?product=v1353834288&areas=BC&through=2026-10#price-check')
    page.fill('#check-price','3.47')
    link=page.locator('#flyer-shelf')
    assert parse_qs(urlsplit(link.get_attribute('href')).query)=={
        'product':['v1353834288'],'area':['BC'],'through':['2026-10']}
    link.click()
    expect(page.locator('#a-price')).to_have_value('')
    page.click('#example')
    expect(page.locator('#winner')).to_contain_text('B saves $2.51')
    expect(page.locator('#contrast')).to_contain_text('A costs less per 100 g')
    expect(page.locator('#source')).to_contain_text('British Columbia')
    expect(page.locator('#histories button')).to_have_count(2)
    page.locator('#histories summary').first.click()
    expect(page.locator('#histories ol').first.locator('li')).to_have_count(12)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.fill('#need','550')
    expect(page.locator('#result')).to_be_hidden()
    page.click('#compare')
    expect(page.locator('#winner')).to_contain_text('A saves $2.98')
    page.click('#clear')

    page.fill('#need','450')
    page.fill('#limit','500')
    card=page.locator('fieldset').first
    card.locator('.paste').click()
    card.locator('textarea').fill('PrivateBrand 400 g 2 for $8 members only')
    card.locator('.parse').click()
    expect(card.locator('.extract p')).to_contain_text('loyalty')
    expect(page.locator('#a-packs')).to_have_value('2')
    page.fill('#b-price','5.49')
    page.fill('#b-size','500')
    page.click('#compare')
    expect(page.locator('#error')).to_contain_text('Confirm')
    card.locator('input[type=checkbox]').check()
    page.click('#compare')
    expect(page.locator('#waste')).to_contain_text('Offer B')
    expect(page.locator('#totals')).to_contain_text('300 g')
    assert 'PrivateBrand' not in page.url and '5.49' not in page.url
    assert page.evaluate("!JSON.stringify([localStorage,sessionStorage]).includes('PrivateBrand')")
    page.fill('#a-price','8.99')
    expect(card.locator('input[type=checkbox]')).not_to_be_checked()
    card.locator('textarea').fill('no offer visible')
    expect(page.locator('#a-price')).to_have_value('')
    expect(page.locator('#result')).to_be_hidden()
    card.locator('.parse').click()
    expect(page.locator('#a-size')).to_have_value('')
    page.click('#clear')
    expect(card.locator('textarea')).to_have_value('')

    # Remove a published end price in a local copy to exercise disclosure and
    # transfer gating even if the source later fills every gap in a release.
    def suppress(route):
        raw=route.fetch().json()
        product=next(p for p in raw['products'] if p['id']=='v1353834288')
        product['regions']['BC'][raw['months'].index('2026-10')]=None
        route.fulfill(json=raw)
    page.route('**/priceatlas/snapshot.json*',suppress)
    page.reload()
    page.click('#example')
    expect(page.locator('#source')).to_contain_text('No price for this month')
    expect(page.locator('#histories button')).to_have_count(0)
    expect(page.locator('#histories')).to_contain_text('Missing months are excluded')
    page.unroute('**/priceatlas/snapshot.json*',suppress)
    page.select_option('#area','CA')
    page.route('**/basketmath/',lambda route:route.fulfill(body='Basket Math'))
    page.locator('#histories button').first.click()
    page.wait_for_url('**/basketmath/#priceatlas')
    record=page.evaluate("JSON.parse(sessionStorage.getItem('coolcode:basketmath:priceatlas:v1'))")
    assert record['offer']=={'unit':'g','price':'8','quantity':'800'}
    page.evaluate("sessionStorage.removeItem('coolcode:basketmath:priceatlas:v1')")
    page.unroute('**/basketmath/')
