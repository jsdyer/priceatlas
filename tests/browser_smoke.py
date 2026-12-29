"""Exercise the real built snapshot at the Pages subpath with all geographies."""
import csv
from decimal import Decimal
from market_shelf import check_shelf
from market_browser import check_market
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
import json
import re
import os
import shutil
import tempfile
import threading
from playwright.sync_api import expect, sync_playwright
from month_browser import check_month
from shrink_browser import check_shrink
from deals_browser import check_deals

ROOT = Path(__file__).resolve().parents[1]

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_historical_groceries(page, home):
    section = home + "yesterdaysgroceries/"
    page.goto(home+"?product=v1353834290&areas=CA,BC#plot")
    jump = page.locator("#archive-link")
    expect(jump).to_have_text("Eggs in 1914")
    jump.focus()
    page.keyboard.press("Enter")
    expect(page.locator("#period")).to_have_value("1914")
    expect(page.get_by_text("Data files on GitHub", exact=True)).to_have_attribute(
        "href", "https://github.com/jsdyer/priceatlas/tree/main/merged/yesterdaysgroceries/web/data")
    expect(page.locator("#receipt")).to_contain_text("35.7¢")
    assert page.locator("body").get_attribute("data-tool-id") == "yesterdaysgroceries"
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator(".current-charts a").click()
    expect(page.locator("#product")).to_have_value("v1353834290")
    query = parse_qs(urlsplit(page.url).query)
    assert query['areas'] == ['CA'] and query['product'] == ['v1353834290']
    assert 'via' not in query and 'q' not in query

    page.goto(section+"receipts/1935-vs-2008/")
    expect(page.locator(".intro")).to_contain_text("$55.04")
    expect(page.locator('link[rel="canonical"]')).to_have_attribute(
        "href", "https://coolcode.ca/priceatlas/yesterdaysgroceries/receipts/1935-vs-2008/")
    page.locator(".reopen").first.click()
    expect(page.locator("#receipt")).to_contain_text("$3.15")
    page.goto(section+"?via=check&k=1&k=2#budget=1924&check=oats")
    expect(page.locator("#budgetYear")).to_have_value("1924")
    assert page.locator("#archiveCheck").evaluate("node => node.open")
    assert urlsplit(page.url).query == "via=check&k=1&k=2"


def check_meal(page, home):
    page.goto(home+'?product=v1353834290&areas=CA,BC&from=2024-01&through=2024-06&month=2024-04#plot')
    expect(page.locator('#meal-link')).to_contain_text('British Columbia')
    page.click('#inspect-before')
    expect(page.locator('#meal-link')).to_have_attribute('href', './mealreceipt/?product=v1353834290&area=BC&month=2024-03')
    page.click('#meal-link')
    expect(page.locator('#meal')).to_have_value('atlas')
    expect(page.locator('#area')).to_have_value('BC')
    expect(page.locator('#month')).to_have_value('2024-03')
    expect(page.locator('#rows legend')).to_have_text('Eggs')
    fields = page.locator('#rows input')
    fields.nth(2).fill('6')
    expect(page.locator('#checkout')).to_have_text('$6.00')
    expect(page.locator('#used')).to_have_text('$1.00')
    fields.nth(1).fill('2')
    expect(page.locator('#checkout')).to_have_text('$0.00')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.click('#atlas')
    expect(page.locator('#meal-link')).to_have_attribute('href', './mealreceipt/?product=v1353834290&area=BC&month=2024-03')
    assert 'pantry' not in page.url and 'price=' not in page.url


def check_nunavut_editions(page, reader, base, screenshots):
    survey = base+'nunavut-food-price-survey/'
    home = survey+'2018-and-2025/'
    page.goto(survey)
    page.locator('#survey-a').select_option('Cambridge Bay')
    expect(page.locator('#survey-warning')).to_contain_text('$202.34')
    page.locator('#survey-a').select_option('Iqaluit')
    expect(page.locator('#survey-warning')).to_be_hidden()
    page.get_by_role('link', name='Compare March 2018 and March 2025').click()
    assert page.url == home
    for width in (320, 1280):
        page.set_viewport_size({'width':width, 'height':850})
        page.goto(home)
        expect(page.locator('.edition-summary')).to_contain_text('+$23.82')
        expect(page.locator('#places tbody tr')).to_have_count(25)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        expect(page.locator('#edition-counts')).to_contain_text('21 higher · 4 lower')
        page.locator('#edition-item').select_option('bananas')
        expect(page.locator('#edition-counts')).to_contain_text('9 higher · 15 lower · 24 of 25')
        link = page.locator('#edition-link').get_attribute('href')
        assert link == home+'?item=bananas#places'
        page.goto(link)
        page.reload()
        expect(page.locator('#edition-item')).to_have_value('bananas')
        row = page.locator('#places tbody tr').filter(has_text='Sanirajak')
        expect(row.locator('td').first).to_have_text('Unavailable')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=screenshots/f'nunavut-{width}.png')
        row.locator('a').click()
        assert page.url == home+'sanirajak/#item-bananas'
        expect(page.locator('#item-bananas td').last).to_have_text('Unavailable')
        expect(page.locator('main')).to_contain_text('Hall Beach')
        expect(page.locator('#packages tbody tr')).to_have_count(24)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.goto(home+'?item=unknown#places')
        expect(page.locator('#edition-item')).to_have_value('basket')
        page.goto(survey+'iqaluit/')
        page.get_by_role('link', name='Compare March 2018 and March 2025').click()
        expect(page.locator('.edition-summary')).to_contain_text('+$26.00')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=screenshots/f'nunavut-iqaluit-{width}.png')
        page.get_by_role('link', name='Earlier surveys, 2013–2018').click()
        archive = survey + '2013-to-2018/'
        assert page.url.startswith(archive)
        expect(page.locator('#history-a')).to_have_value('Iqaluit')
        expect(page.locator('#history-b')).to_have_value('Nunavut')
        expect(page.locator('#matrix tbody tr')).to_have_count(29)
        expect(page.locator('#history-result')).to_contain_text('6 of 6')
        buttons = page.locator('#history-chart button')
        expect(buttons).to_have_count(12)
        page.select_option('#history-item', 'eggs-large')
        buttons.first.click()
        expect(page.locator('#history-source')).to_contain_text('F7')
        expect(page.locator('#history-source')).to_contain_text('$4.16')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=screenshots/f'nunavut-archive-{width}.png')
        link = page.locator('#history-share').get_attribute('href')
        page.goto(link)
        page.reload()
        expect(page.locator('#history-item')).to_have_value('eggs-large')
        page.select_option('#history-a', 'Sanirajak')
        page.select_option('#history-item', 'bananas')
        expect(page.locator('#history-result')).to_contain_text('4 of 6')
        expect(buttons.first).to_have_text('No price')
        expect(buttons.nth(10)).to_have_text('No price')
        expect(page.locator('#history-source')).to_contain_text('Source zero')
        page.select_option('#history-item', 'frozen-pizza')
        expect(page.locator('#history-warning')).to_be_visible()
        page.goto(archive+'?a=unknown&b=unknown&item=unknown#history')
        expect(page.locator('#history-a')).to_have_value('Iqaluit')
        expect(page.locator('#history-b')).to_have_value('Nunavut')
        expect(page.locator('#history-item')).to_have_value('basket')
        page.locator('#matrix').get_by_role('link', name='Qikiqtarjuaq', exact=True).click()
        expect(page.locator('#history-a')).to_have_value('Qikiqtarjuaq')
        buttons.nth(8).click()
        expect(page.locator('#history-source')).to_contain_text('$180.04')
        expect(page.locator('#history-source')).to_contain_text('$174.42')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    reader.goto(archive)
    expect(reader.locator('#matrix tbody tr')).to_have_count(29)
    expect(reader.locator('#matrix')).to_contain_text('$155.66')
    assert reader.evaluate('document.documentElement.scrollWidth <= innerWidth')
    reader.locator('#matrix').get_by_role('link', name='Iqaluit', exact=True).click()
    expect(reader.locator('#packages tbody tr')).to_have_count(24)
    reader.goto(home)
    reader.get_by_role('link',name='Cambridge Bay',exact=True).click()
    expect(reader.locator('.edition-warning')).to_contain_text('$202.34')
    expect(reader.locator('#packages tbody tr')).to_have_count(24)
    assert reader.evaluate('document.documentElement.scrollWidth <= innerWidth')


def check_pack_choice(page, home):
    page.goto(home+'?product=unknown&areas=CA,XX&through=1900-01')
    expect(page.locator('#status')).to_contain_text('Choose a product')
    expect(page.locator('#plot')).to_be_hidden()
    expect(page.locator('#link-warning')).to_contain_text('Check the dates')
    page.select_option('#product','v1353834285')
    expect(page.locator('#plot')).to_be_visible()
    page.fill('#search', '1L milk')
    expect(page.locator('#product option')).to_have_count(1)
    expect(page.locator('#product')).to_have_value('v1353834283')
    expect(page.locator('#plot')).to_be_visible()
    page.fill('#search', 'milk 8L')
    expect(page.locator('#product')).to_be_disabled()
    expect(page.locator('#status')).to_contain_text('without its size')
    page.fill('#search', 'milk 1 liter')
    expect(page.locator('#product')).to_have_value('v1353834283')
    page.goto(home+'?product=v1353834285&areas=CA,BC&from=2025-10&through=2026-10')
    expect(page.locator('#chart-date')).to_contain_text('Oct 2026')
    expect(page.locator('#annual-gap')).to_contain_text('$0.19 more')
    expect(page.locator('#legend li').nth(1)).to_have_attribute('data-value', '$6.28')
    expect(page.locator('#check-area')).to_have_value('BC')
    expect(page.locator('#work-link')).to_have_attribute('href', re.compile('area=BC'))
    page.locator('#jump-packs').click()
    options=page.locator('#size-options button')
    expect(options).to_have_count(3)
    expect(options.last).to_contain_text('$1.57 / L')
    expect(options.last).to_contain_text('Lowest unit price')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    options.nth(1).click()
    expect(page.locator('#product')).to_have_value('v1353834284')
    expect(page.locator('#check-size')).to_have_value('2')
    expect(page.locator('#check-unit')).to_have_value('L')
    expect(page.locator('#check-result')).to_contain_text('average for 2 L')
    expect(page.locator('#check-area')).to_have_value('BC')
    page.locator('#quick-add').click()
    page.locator('#basket-items input').fill('2')
    page.locator('#basket-items input').blur()
    work=page.locator('#basket-work').evaluate('a=>a.href')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#basket-receipt').click()
    expect(page.locator('#rt-total-left')).to_have_text('$11.34')
    page.goto(work)
    expect(page.locator('#place')).to_have_value('BC')
    expect(page.locator('#lines')).to_contain_text('Milk, 2 litres')
    expect(page.locator('#lines')).to_contain_text('$11.34')
    expect(page.locator('#a')).to_have_value('2025-10')
    expect(page.locator('#b')).to_have_value('2026-10')


def check_basket_timeline(page, home, screenshots):
    page.goto(home)
    page.get_by_role('link', name='Which item flipped the total?', exact=False).click()
    root = page.locator('#basket-timeline')
    result = root.locator('.flip-result')
    expect(root.locator('.flip-months button')).to_have_count(5)
    page.reload()
    expect(root).to_contain_text('1 leader change')
    expect(root.locator('[data-month="2026-06"]')).to_contain_text('White bread')
    expect(root.locator('[data-month="2026-07"]')).to_contain_text('New leader')
    expect(root.locator('[data-month="2026-07"]')).to_contain_text('Apples')
    expect(result).to_contain_text('BC $25.01')
    expect(result).to_contain_text('NS $25.94')
    expect(result).to_contain_text('$0.98 more in NS')
    expect(result).to_contain_text('$0.05 more in BC')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    width = page.viewport_size['width']
    root.screenshot(path=str(screenshots / f'basket-timeline-{width}.png'))
    full = result.get_by_role('link',name='Open this month in Receipt time machine').evaluate('a => a.href')
    result.get_by_role('link',name='Open this shorter receipt').click()
    expect(page.locator('#rt-total-left')).to_have_text('$20.59')
    expect(page.locator('#rt-total-right')).to_have_text('$20.54')
    expect(page.locator('#rt-delta')).to_have_text('$0.05 more in British Columbia')
    page.goto(full)
    expect(page.locator('#rt-total-left')).to_have_text('$25.01')
    root.locator('[data-month="2026-06"]').click()
    expect(page.locator('#rt-total-left')).to_have_text('$27.67')
    expect(page.locator('#rt-total-right')).to_have_text('$27.64')
    expect(root.locator('[data-month="2026-06"]')).to_have_attribute('aria-pressed','true')
    expect(result).to_contain_text('White bread')
    page.reload()
    expect(root.locator('.flip-months button')).to_have_count(5)
    expect(page.locator('#rt-total-left')).to_have_text('$27.67')
    expect(root.locator('[data-month="2026-06"]')).to_have_attribute('aria-pressed','true')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    basket = parse_qs(urlsplit(full).query)['basket'][0]
    page.goto(home+'receipt-time-machine/?left=BC&right=NS&month=2023-06&a=2023-05&basket='+basket+'#basket-timeline')
    expect(result).to_contain_text('Tied for the largest gap')
    expect(result).to_contain_text('$0.50 more in BC')
    expect(result).to_contain_text('$0.50 more in NS')
    page.locator('#rt-right').select_option('YT')
    expect(result).to_contain_text('No complete comparison')
    expect(root.locator('.flip-months li').first).to_contain_text('Missing prices')
    expect(root.locator('.flip-reversal')).to_have_count(0)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def check_receipt_trip(page, home):
    # Two dozen eggs and a loaf of bread. The comparison must not drift
    # with new releases or silently replace the second province.
    page.goto(home+'?areas=ON,BC&from=2019-06&through=2020-06')
    page.fill('#search','12 eggs')
    expect(page.locator('#product')).to_have_value('v1353834290')
    page.click('#basket-add')
    page.fill('#basket-items input','2')
    page.locator('#basket-items input').blur()
    page.fill('#search','white bread')
    page.click('#basket-add')
    page.click('#basket-receipt')
    expect(page.locator('#rt-total-left')).to_have_text('$9.62')
    expect(page.locator('#rt-total-right')).to_have_text('$11.58')
    page.click('#rt-work')
    expect(page.locator('#place')).to_have_value('ON')
    expect(page.locator('#a')).to_have_value('2019-06')
    expect(page.locator('#b')).to_have_value('2020-06')
    expect(page.locator('#bars')).to_contain_text('$8.82')
    expect(page.locator('#bars')).to_contain_text('$9.62')
    page.select_option('#basis','custom')
    page.fill('#rate-a','91.37')
    page.fill('#rate-b','87.39')
    for selector in ['#till-link','#share','#chart-link']:
        href = page.locator(selector).evaluate('a=>a.href')
        assert '91.37' not in href and '87.39' not in href
    page.select_option('#basis','average')
    page.click('#till-link')
    expect(page.locator('#rt-left')).to_have_value('ON')
    expect(page.locator('#rt-right')).to_have_value('BC')
    expect(page.locator('#rt-total-right')).to_have_text('$11.58')
    assert 'basis=average' in page.locator('#rt-work').get_attribute('href')
    page.click('#rt-chart')
    expect(page.locator('#basket-items input')).to_have_count(2)
    expect(page.locator('#basket-items input').first).to_have_value('2')
    expect(page.locator('#basket-totals')).to_contain_text('$11.58')
    expect(page.locator('#basket-totals')).to_contain_text('$9.62')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    for start, months in [('2019-06', 2), ('2020-06', 1)]:
        page.fill('#from',start)
        page.dispatch_event('#from','change')
        expect(page.locator('#basket-head th')).to_have_count(4 if months==2 else 2)
        with page.expect_download() as download:
            page.click('#basket-export')
        with download.value.path().open(encoding='utf-8-sig', newline='') as stream:
            rows = list(csv.DictReader(stream))
        assert len(rows)==2*2*months
        assert len({(r['month'],r['area'],r['StatCan vector']) for r in rows})==len(rows)
        assert sum(int(r['packages'])*Decimal(r['published package price (CAD)']) for r in rows
                   if r['month']=='2020-06' and r['area']=='Ontario')==Decimal('9.62')
    page.goto(home+'work-time/?area=NU&product=absent&a=2000-01&b=2020-06')
    expect(page.locator('#notice')).to_contain_text('starting basket')
    expect(page.locator('#notice')).to_contain_text('Showing Canada')
    expect(page.locator('#a')).to_have_value('2019-06')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.goto(home+'?basket=v1353834290:2,absent:1#basket')
    expect(page.locator('#link-warning')).to_contain_text('No packages were added')
    expect(page.locator('#basket')).to_be_hidden()


def check_weekly_basket(page,base,screenshots):
    home=base+'northern-food-basket/'
    for width in (320,390,768,1280):
        page.set_viewport_size({'width':width,'height':920})
        page.goto(base)
        page.locator('#north-links a[href="./northern-food-basket/"]').click()
        expect(page.locator('#gap')).to_contain_text('$187 more per week')
        expect(page.locator('#cost-a')).to_contain_text('87%')
        expect(page.locator('#cost-b')).to_contain_text('52%')
        expect(page.locator('#directory-rows button')).to_have_count(124)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if width in (390,1280):
            page.screenshot(path=screenshots/f'weekly-{width}.png',full_page=True)
        page.locator('#timeline button').first.click()
        expect(page.locator('#gap')).to_contain_text('March 2025')
        expect(page.locator('#gap')).to_contain_text('$182')
        page.select_option('#first','fox-lake')
        expect(page.locator('#gap')).to_contain_text('No comparison')
        expect(page.locator('#cost-a')).to_contain_text('No estimate')
        page.fill('#query','Kinngait')
        expect(page.locator('#directory-rows button')).to_have_count(1)
        page.locator('#directory-rows button').click()
        expect(page.locator('#first')).to_have_value('kinngait')
        page.select_option('#month','0')
        expect(page.locator('#cost-a')).to_contain_text('No 2011 coverage')
        page.goto(page.locator('#permalink').get_attribute('href'))
        page.reload()
        expect(page.locator('#first')).to_have_value('kinngait')
        expect(page.locator('#month')).to_have_value('0')
        page.click('#example')
        page.click('#shipment')
        expect(page.locator('#A')).to_have_value('iqaluit')
        expect(page.locator('#B')).to_have_value('old-crow-yukon')
        page.select_option('#A','sanirajak')
        page.click('#weekly-link')
        expect(page.locator('#first')).to_have_value('sanirajak')
        expect(page.locator('#second')).to_have_value('old-crow')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.goto(home+'?a=average&b=old-crow&month=2026-03')
    expect(page.locator('#gap')).to_contain_text('$178 more per week')


def check_north(page,base):
    page.goto(base+'nunavut-food-price-survey/arctic-bay/')
    page.get_by_role('link',name='How much does Nutrition North pay per kilogram here?').click()
    page.wait_for_selector('#freight')
    assert '$835.00 more' in page.inner_text('#result')
    page.click('[data-kind="2"]')
    assert '$850.00' in page.inner_text('.cargo strong >> nth=0')
    page.fill('#kg','0')
    assert page.is_hidden('#share')
    page.fill('#kg','2.5')
    page.click('[data-kind="3"]')
    page.goto(page.locator('#share').get_attribute('href'))
    page.reload()
    page.wait_for_selector('#freight')
    assert '$6.63' in page.inner_text('.cargo strong >> nth=0')
    missing=page.locator('#A option').evaluate_all("opts=>opts.find(o=>o.dataset.cents.endsWith(',')).value")
    page.select_option('#A',missing)
    assert 'No listed rate' in page.inner_text('#result')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.select_option('#A','kinngait')
    page.locator('.cargo a').first.click()
    assert 'kinngait/' in page.url


def check_receipt(page, reader, base, snapshot, screenshots):
    products = {item['name']: item for item in snapshot['products']}
    starting_names = ('Eggs, 1 dozen', 'Milk, 4 litres', 'White bread, 675 grams', 'Butter, 454 grams')
    basket = [(products[name], 1) for name in starting_names]
    months = snapshot['months']

    def check_total(view, selector, area, index, purchases):
        values = [(product['regions'][area][index], quantity) for product, quantity in purchases]
        if any(price is None for price, _ in values):
            expected = 'Incomplete'
        else:
            total = sum(Decimal(str(price)) * quantity for price, quantity in values)
            expected = f'${total:,.2f}'
        expect(view.locator(selector)).to_have_text(expected)

    reader.goto(base)
    reader.get_by_role('link', name='Receipt time machine', exact=True).click()
    assert urlsplit(reader.url).path == '/priceatlas/receipt-time-machine/'
    assert reader.locator('link[rel="canonical"]').get_attribute('href') == 'https://coolcode.ca/priceatlas/receipt-time-machine/'
    check_total(reader, '#rt-total-left', 'BC', -1, basket)
    check_total(reader, '#rt-total-right', 'NS', -1, basket)

    page.set_viewport_size({'width': 1280, 'height': 1000})
    page.goto(base)
    page.get_by_role('link', name='Receipt time machine', exact=True).click()
    slider = page.locator('#rt-month')
    expect(page.locator('#rt-left')).to_have_value('BC')
    expect(page.locator('#rt-right')).to_have_value('NS')
    expect(slider).to_have_value(str(len(months) - 1))
    check_total(page, '#rt-total-left', 'BC', -1, basket)
    check_total(page, '#rt-total-right', 'NS', -1, basket)
    if all(item['regions'][area][-1] is not None for item, _ in basket for area in ('BC', 'NS')):
        differences = {
            item['name']: (Decimal(str(item['regions']['NS'][-1])) - Decimal(str(item['regions']['BC'][-1]))) * quantity
            for item, quantity in basket
        }
        gap = sum(differences.values())
        if gap:
            expect(page.locator('#rt-delta')).to_contain_text(f'${abs(gap):,.2f}')
            largest = max(abs(value) for value in differences.values())
            leaders = [name.split(',')[0] for name, value in differences.items() if abs(value) == largest]
            assert any(name in page.locator('#rt-driver').inner_text() for name in leaders)
    page.screenshot(path=str(screenshots / 'receipt-desktop.png'), full_page=True)

    slider.focus()
    slider.press('Home')
    expect(slider).to_have_value('0')
    slider.press('ArrowRight')
    expect(slider).to_have_value('1')
    check_total(page, '#rt-total-left', 'BC', 1, basket)
    plus = page.get_by_role('button', name='Add one Eggs, 1 dozen', exact=True)
    plus.click()
    check_total(page, '#rt-total-right', 'NS', 1, basket + [basket[0]])
    page.get_by_role('button', name='Remove one Eggs, 1 dozen', exact=True).click()

    extra = next(item for item in snapshot['products']
                 if item['name'] not in starting_names and item['regions']['ON'][1] is not None
                 and item['regions']['BC'][1] is not None)
    page.locator('#rt-right').select_option('ON')
    page.locator('#rt-catalogue').select_option(extra['id'])
    page.locator('#rt-ring').click()
    basket.append((extra, 1))
    check_total(page, '#rt-total-left', 'BC', 1, basket)
    check_total(page, '#rt-total-right', 'ON', 1, basket)
    query = parse_qs(urlsplit(page.url).query)
    assert query['month'] == [months[1]] and query['right'] == ['ON']
    assert extra['id'] in query['basket'][0]
    page.reload()
    expect(slider).to_have_value('1')
    expect(page.locator('#rt-right')).to_have_value('ON')
    check_total(page, '#rt-total-right', 'ON', 1, basket)
    page.set_viewport_size({'width': 360, 'height': 780})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(screenshots / 'receipt-mobile.png'), full_page=True)

    gap_month = next(index for index in range(len(months))
                     if all(item['regions']['BC'][index] is not None for item, _ in basket)
                     and any(item['regions']['YT'][index] is None for item, _ in basket))
    page.locator('#rt-right').select_option('YT')
    slider.fill(str(gap_month))
    check_total(page, '#rt-total-right', 'YT', gap_month, basket)
    check_total(page, '#rt-total-left', 'BC', gap_month, basket)
    assert '$' not in page.locator('#rt-delta').inner_text()
    assert 'Whitehorse' in page.locator('#rt-right option:checked').inner_text()
    for item, _ in basket:
        page.get_by_role('button', name='Remove one ' + item['name'], exact=True).click()
    expect(page.locator('#rt-total-left')).to_have_text('$0.00')
    expect(page.locator('#rt-total-right')).to_have_text('$0.00')
    page.reload()
    expect(page.locator('#rt-right')).to_have_value('YT')
    expect(page.locator('#rt-total-left')).to_have_text('$0.00')


def check_history_and_game(page, home, snapshot):
    pizza = next(p for p in snapshot['products'] if p['name'] == 'Frozen pizza, 390 grams')
    url = home + '?product=' + pizza['id'] + '&areas=CA,BC&from=2023-11&through=2026-10&month=2025-02'
    page.goto(url)
    expect(page.locator('#chart-title')).to_have_text(pizza['name'])
    assert page.evaluate("['filters','basket','sources'].every(id => document.getElementById(id).compareDocumentPosition(document.getElementById('play')) & Node.DOCUMENT_POSITION_FOLLOWING)")
    expect(page.locator('#full-history')).to_contain_text('2017')
    page.locator('#full-history').click()
    expect(page.locator('#from')).to_have_value('2017-01')
    end = next(m for m, ca, bc in reversed(list(zip(snapshot['months'], pizza['regions']['CA'], pizza['regions']['BC'])))
               if ca is not None or bc is not None)
    expect(page.locator('#through')).to_have_value(end)
    assert parse_qs(urlsplit(page.url).query)['from'] == ['2017-01']
    expect(page.locator('#inspect')).to_have_attribute('aria-valuetext', '2025-02')
    page.locator('#inspect').press('Home')
    expect(page.locator('#selection')).to_contain_text('2017-01')
    page.locator("#comparison").select_option("CA,NS")
    expect(page.locator("#back-history")).to_be_visible()
    page.locator('#areas-all').click()
    page.locator('#areas-clear').click()
    expect(page.locator('#back-history')).to_be_visible()
    page.locator('#areas input[value=ON]').check()
    page.reload()
    expect(page.locator('#back-history')).to_contain_text('2023')
    page.locator('#back-history').click()
    expect(page.locator('#areas input[value=ON]')).to_be_checked()
    expect(page.locator('#from')).to_have_value('2023-11')
    expect(page.locator('#through')).to_have_value('2026-10')
    expect(page.locator('#inspect')).to_have_attribute('aria-valuetext', '2025-02')
    page.locator('#basket-add').click()
    expect(page.locator('#basket-items')).to_contain_text(pizza['name'])
    before = page.locator('#basket-totals').inner_text()
    page.locator('.play-link').click()
    page.locator('#till-classic').click()
    page.locator('#till-shelf button').first.click()
    page.locator('#till-clear').click()
    page.locator('#return-basket').click()
    expect(page.locator('#basket-items')).to_contain_text(pizza['name'])
    assert page.locator('#basket-totals').inner_text() == before
    page.locator('#full-history').click()
    assert parse_qs(urlsplit(page.url).query)['shelf'] == ['classic']
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.reload()
    expect(page.locator('#from')).to_have_value('2017-01')
    expect(page.locator('#till-classic')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#return-basket')).to_be_hidden()
    # A Whitehorse-only selection can have much shorter coverage than Canada.
    dates = [m for m, price in zip(snapshot['months'], pizza['regions']['YT']) if price is not None]
    if dates and dates[0] > '2017-02':
        page.goto(home + '?product=' + pizza['id'] + '&areas=YT&from=2017-01&through=2017-02')
        page.locator('#recover-history').click()
        expect(page.locator('#from')).to_have_value(dates[0])
        expect(page.locator('#through')).to_have_value(dates[-1])


def check_checkout(page, base, snapshot, screenshots):
    page.set_viewport_size({'width': 1280, 'height': 950})
    page.goto(base + '#play')
    shelf = page.locator('#till-shelf button')
    expect(shelf).to_have_count(6)
    expect(page.locator('#till-sound')).to_have_attribute('aria-pressed', 'false')
    page.locator('#till-sound').click()
    expect(page.locator('#till-sound')).to_have_attribute('aria-pressed', 'true')
    page.locator('#till-sound').click()
    # Verify the exact opening packages over every area's published history
    # through the audited edition. Later changes must surface in live coverage.
    names = [button.get_attribute('aria-label')[5:] for button in shelf.all()]
    staples = [item for item in snapshot['products'] if item['name'] in names]
    assert len(staples) == 6
    for code, area in snapshot['coverage'].items():
        if area['status'] != 'published':
            continue
        for i, month in enumerate(snapshot['months']):
            if area['first'] <= month <= min(area['last'], '2026-10'):
                assert all(item['regions'][code][i] is not None for item in staples), (code, month)
    page.locator('#till-right').select_option('NT')
    page.locator('#till-first').select_option('2026-10')
    expect(page.locator('#till-stock')).to_contain_text('6 of 6')
    page.locator('#till-six').click()
    expect(page.locator('#till-total-b')).not_to_have_text('Incomplete')
    page.locator('#till-first').select_option(snapshot['months'][0])
    expect(page.locator('#till-total-b')).to_have_text('Incomplete')
    page.locator('#till-latest').click()
    expect(page.locator('#till-total-b')).not_to_have_text('Incomplete')
    page.locator('#till-classic').click()
    expect(page.locator('#till-count')).to_contain_text('6 ITEMS')
    expect(page.locator('#till-lines')).to_contain_text('Cereal')
    page.reload()
    expect(page.locator('#till-classic')).to_have_attribute('aria-pressed','true')
    expect(page.locator('#till-catalogue optgroup').first).to_have_attribute('label',re.compile('Priced in both'))
    expect(page.locator('#till-right option:checked')).to_contain_text('city only')
    page.locator('#till-more summary').click()
    banana = next(p for p in snapshot['products'] if p['name']=='Bananas, per kilogram')
    page.locator('#till-catalogue').select_option(banana['id'])
    expect(page.locator('#till-product-gap')).to_contain_text('areas have a price')
    page.locator('#till-clear').click()
    page.locator('#till-right').select_option('NS')
    expect(page.locator('#till-catalogue')).to_have_value(banana['id'])
    page.locator('#till-first').select_option(snapshot['months'][-1])
    shelf.first.drag_to(page.locator('#till-scanner'))
    expect(page.locator('#till-count')).to_contain_text('1 ITEM')
    shelf.first.press('Enter')
    expect(page.locator('#till-count')).to_contain_text('2 ITEMS')
    eggs = next(p for p in snapshot['products'] if p['name'] == 'Eggs, 1 dozen')
    def check_eggs(side, code, index, quantity):
        price = eggs['regions'][code][index]
        expected = 'Incomplete' if price is None else f'${Decimal(str(price)) * quantity:,.2f}'
        expect(page.locator('#till-total-' + side)).to_have_text(expected)
    check_eggs('a','BC',-1,2)
    check_eggs('b','NS',-1,2)
    page.locator('#till-lines button').click()
    page.locator('#till-year').click()
    check_eggs('b','BC',-13,1)
    page.reload()
    check_eggs('b','BC',-13,1)
    page.locator('#till-right').select_option('YT')
    page.locator('#till-second').select_option(snapshot['months'][0])
    check_eggs('a','BC',-1,1)
    check_eggs('b','YT',0,1)
    expect(page.locator('#till-delta')).to_contain_text('A full total needs every price')
    page.locator('#till-linked').check()
    page.locator('#till-right').select_option('NS')
    page.locator('#till-clear').click()
    page.locator('#till-six').click()
    expect(page.locator('#till-lines li')).to_have_count(6)
    page.locator('#play').screenshot(path=str(screenshots / 'checkout.png'))
    # Use the published rows themselves so new northern coverage can arrive
    # without hard-coding today's list of unavailable products.
    page.locator('#till-right').select_option('YT')
    month = page.locator('#till-first').input_value()
    index = snapshot['months'].index(month)
    names = [button.get_attribute('aria-label')[5:] for button in shelf.all()]
    goods = [p for p in snapshot['products'] if p['name'] in names]
    both = [p for p in goods if all(p['regions'][code][index] is not None for code in ('BC','YT'))]
    bananas = next(p for p in goods if p['name']=='Bananas, per kilogram')
    if not any(x is not None for x in bananas['regions']['YT']):
        expect(page.get_by_role('button',name='Scan Bananas, per kilogram')).to_contain_text('No Whitehorse price')
        expect(page.locator('#till-lines')).to_contain_text('anywhere in this table edition')
        expect(page.locator('#till-total-b')).to_have_text('Incomplete')
        expect(page.locator('#till-lines')).to_contain_text('No price')
    if 0 < len(both) < len(goods):
        summary = page.locator('#till-matched-summary')
        expect(summary).to_contain_text(f'{len(both)} of {len(goods)}')
        for code in ('BC','YT'):
            subtotal = sum(Decimal(str(p['regions'][code][index])) for p in both)
            expect(summary).to_contain_text(f'${subtotal:,.2f}')
        page.locator('#till-clear').click()
        page.locator('#till-matched').click()
        expect(page.locator('#till-lines li')).to_have_count(len(both))
        expect(summary).to_be_hidden()
        page.locator('#till-clear').click()
        page.locator('#till-six').click()
    page.locator('#till-receipt').click()
    expect(page.locator('#rt-items tr')).to_have_count(6)
    page.set_viewport_size({'width':320,'height':820})
    page.goto(base + '?embed=1#play')
    expect(page.locator('#explore')).to_be_hidden()
    page.locator('#till-classic').click()
    shelf.first.click()
    check_eggs('a','BC',-1,1)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    link = page.locator('#till-share').get_attribute('href')
    assert 'embed=' not in link
    page.goto(link)
    expect(page.locator('#explore')).to_be_visible()
    check_eggs('a','BC',-1,1)


def check_cart_flip(page, base, screenshots):
    page.set_viewport_size({'width':320,'height':568})
    page.goto(base+'cart-flip/')
    picks=page.locator('#cart-picks button')
    expect(picks).to_have_count(3)
    assert picks.last.evaluate("el => el.getBoundingClientRect().bottom <= innerHeight")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    expect(page.locator('#gap')).to_contain_text('93¢ more')
    page.screenshot(path=screenshots/'cart-play.png')
    picks.first.click()
    expect(page.locator('#gap')).to_contain_text('$1.24 more')
    page.reload()
    expect(page.locator('#instruction')).to_contain_text('eggs')
    picks.nth(1).press('Enter')
    expect(page.locator('#gap')).to_contain_text('5¢ less')
    assert page.url.endswith('#basket=BC-NS-2026-10&view=answer')
    page.screenshot(path=screenshots/'cart-flip.png')
    page.reload()
    expect(page.locator('#right strong')).to_have_text('$20.54')
    page.click('#peek')
    page.locator('tbody tr button').first.click()
    expect(page.locator('#gap')).to_contain_text('93¢ more')
    page.click('#next')
    assert 'view=play' in page.url and 'BC-NS-2026-10' not in page.url
    page.select_option('#area','ON')
    assert 'ON' in page.locator('#match').input_value()
    page.goto(base+'cart-flip/#basket=BC-NS-2026-10&view=answer')
    page.click('#cart-open')
    expect(page.locator('#basket-timeline')).to_contain_text('BC $20.59 / NS $20.54')
    page.goto(base)
    expect(page.locator('#cart-flip')).to_have_attribute('href','./cart-flip/')



def main():
    snapshot = json.loads((ROOT / 'dist/snapshot.json').read_text())
    published = [code for code, area in snapshot['coverage'].items() if area['status'] == 'published']
    common = next(row for row in snapshot['products'] if all(row['regions'][code][-1] is not None for code in published))
    screenshots = ROOT / 'browser-checks'
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / 'dist', Path(temporary) / 'priceatlas')
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                opts = {'executable_path': os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}
                browser = p.chromium.launch(**opts)
                page = browser.new_page(viewport={'width': 1280, 'height': 1000})
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.route('**/assets/tool-metrics.js', lambda route: route.fulfill(body=''))
                page.route('**/assets/tool-finder.js', lambda route: route.fulfill(body=''))
                home = f'http://127.0.0.1:{server.server_port}/priceatlas/'
                check_cart_flip(page, home, screenshots)
                for width in (320,1200):
                    page.set_viewport_size({"width":width,"height":900})
                    check_historical_groceries(page, home)
                    check_meal(page, home)
                    check_pack_choice(page, home)
                    check_market(page, home)
                    check_shelf(page, home)
                    check_receipt_trip(page, home)
                    check_basket_timeline(page, home, screenshots)
                    check_shrink(page, home)
                    check_deals(page, home)
                    page.goto(home+'#year-changes')
                    page.locator('#year-area').select_option('BC')
                    expect(page.locator('#year-total')).to_contain_text('British Columbia')
                    page.locator('#year-more summary').click()
                    first=page.locator('#year-all button').first
                    product=first.get_attribute('data-product')
                    share=page.locator('#year-share').evaluate('a=>a.href')
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    first.click()
                    expect(page.locator('#product')).to_have_value(product)
                    expect(page.locator('#from')).to_have_value(snapshot['months'][-13])
                    expect(page.locator('#unit')).to_have_value('package')
                    page.goto(share)
                    expect(page.locator('#year-area')).to_have_value('BC')
                    page.locator('#inspect').press('Home')
                    assert snapshot['months'][-13][:4] in page.locator('#year-total').inner_text()
                    check_month(page,home)
                    check_history_and_game(page, home, snapshot)
                page.set_viewport_size({"width":1280,"height":1000})
                quick = page.request.get(home + 'quick.json').json()
                assert quick['month'] == snapshot['months'][-1]
                coffee = next(item for item in quick['products'] if item['name'] == 'Roasted or ground coffee, 340 grams')
                page.goto(home + '?product=' + coffee['id'] + '&areas=CA,BC&month=' + quick['month'])
                expect(page.locator('#chart-title')).to_have_text(coffee['name'])
                expect(page.locator('#legend li')).to_have_text(['Canada', 'British Columbia'])
                if coffee['prices']['BC'] is not None:
                    expect(page.locator('#selection')).to_contain_text(f"${coffee['prices']['BC']:.2f}")
                assert page.locator('.market-name img').evaluate('el => el.naturalWidth > 0')
                page.goto(home)
                page.locator('#plot').wait_for(state='visible')
                assert page.locator('h1').inner_text() == 'Grocery prices in Canada'
                assert page.locator('#overview-product').inner_text() == 'Eggs, 1 dozen'
                assert page.locator('#overview-values dt').all_text_contents() == [snapshot['groups'][code] for code in snapshot['groups'] if code in {'CA', 'BC', 'NS'}]
                for width, height in ((1280, 800), (360, 780)):
                    page.set_viewport_size({'width': width, 'height': height})
                    chart_box = page.locator('#chart').bounding_box()
                    assert chart_box['y'] + chart_box['height'] < height
                    slider = page.get_by_role('slider', name='Inspect a month')
                    assert slider.bounding_box()['y'] + slider.bounding_box()['height'] < height
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                page.locator('#comparison').select_option('CA,ON')
                expect(page.locator('#legend li')).to_have_text([snapshot['groups']['CA'], snapshot['groups']['ON']])
                slider.press('Home')
                assert page.locator('#from').input_value() in page.locator('#selection').inner_text()
                month = page.locator('#from').input_value()
                assert parse_qs(urlsplit(page.url).query)['month'] == [month]
                page.reload()
                expect(slider).to_have_attribute('aria-valuetext',month)
                page.locator('#areas input[value=BC]').check()
                expect(slider).to_have_attribute('aria-valuetext',month)
                page.locator('[data-months="12"]').click()
                expect(slider).to_have_attribute('aria-valuetext',snapshot['months'][-1])
                page.fill('#through','2099-01')
                page.locator('#through').dispatch_event('change')
                expect(page.locator('#export')).to_be_disabled()
                expect(page.locator('#status')).to_contain_text(snapshot['months'][-1])
                expect(page.locator('#comparison')).to_have_value('custom')
                page.set_viewport_size({'width': 1280, 'height': 1000})
                page.goto(f'http://127.0.0.1:{server.server_port}/priceatlas/?product={common["id"]}&areas=CA,ON,AB,YT,NT')
                page.locator('#controls').wait_for(state='visible')
                assert page.locator('[name=area]').count() == 14
                assert page.locator('[name=area]:checked').count() == 5
                assert page.locator('#areas input[value=NU]').is_disabled()
                assert 'Nunavut' in page.locator('#areas').inner_text()
                assert page.locator('#plot').is_visible()
                page.locator('#areas-all').click()
                assert page.locator('#legend li').count() == 13
                assert page.locator('#area-coverage tr').count() == 14
                page.locator('#unit').select_option('index')
                assert 'Index' in page.locator('#chart-description').inner_text()
                assert page.locator('#plot').is_visible()
                with page.expect_download() as download:
                    page.locator('#export').click()
                csv = Path(download.value.path()).read_text()
                assert 'Ontario' in csv and 'Whitehorse only' in csv and 'Yellowknife only' in csv
                assert 'StatCan vector' in csv
                page.locator('#unit').select_option('package')
                page.locator('#basket-add').click()
                assert 'Missing observations' in page.locator('#basket-status').inner_text()
                assert 'Whitehorse' in page.locator('#basket-status').inner_text()
                page.screenshot(path=str(screenshots / 'desktop.png'), full_page=True)
                page.set_viewport_size({'width': 390, 'height': 844})
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.screenshot(path=str(screenshots / 'mobile.png'), full_page=True)
                # A product with no northern prices must not hide valid Ontario data.
                product = next(row for row in snapshot['products'] if not any(v is not None for v in row['regions']['YT']) and any(v is not None for v in row['regions']['ON']))
                page.goto(f'http://127.0.0.1:{server.server_port}/priceatlas/?product={product["id"]}&areas=ON,YT')
                page.locator('#controls').wait_for(state='visible')
                assert page.locator('#plot').is_visible()
                assert 'No published prices' in page.locator('#status').inner_text()
                assert 'Whitehorse' in page.locator('#status').inner_text()
                page.locator('#unit').select_option('index')
                assert not page.locator('#plot').is_visible()
                assert 'No shared observation' in page.locator('#status').inner_text()
                page.locator('#areas-clear').click()
                assert 'Select at least one area' in page.locator('#status').inner_text()
                page.locator('#areas input[value=ON]').check()
                assert page.locator('#plot').is_visible()
                page.reload()
                page.locator('#controls').wait_for(state='visible')
                assert page.locator('#areas input[value=ON]').is_checked()
                assert page.locator('[name=area]:checked').count() == 1
                page.locator('#search').fill('no matching grocery product qqqqq')
                assert 'No products match' in page.locator('#status').inner_text()
                expect(page.locator('#basket-add')).to_be_disabled()
                expect(page.locator('#overview-product')).to_contain_text('Choose a matching product')
                base = f'http://127.0.0.1:{server.server_port}/priceatlas/'
                plain = browser.new_context(java_script_enabled=False, viewport={'width': 320, 'height': 640})
                reader = plain.new_page()
                reader.goto(base+'work-time/')
                expect(reader.locator('#sample')).to_contain_text('3.2 min less')
                assert reader.evaluate('document.documentElement.scrollWidth <= innerWidth')
                page.goto(base+'work-time/')
                page.wait_for_selector('#bars meter')
                expect(page.locator('#delta')).to_contain_text('3.2 min less')
                expect(page.locator('#bars strong')).to_have_text(['42.7 min', '39.5 min'])
                assert page.locator('#show-time').get_attribute('data-coolcode-action') is None
                page.click('#show-bill')
                expect(page.locator('#delta')).to_contain_text('$1.25 more')
                expect(page.locator('#bars strong')).to_have_text(['$19.84', '$21.09'])
                expect(page.locator('#show-bill')).to_have_attribute('aria-pressed', 'true')
                assert page.locator('#show-bill').get_attribute('data-coolcode-action') is None
                assert page.locator('#show-time').get_attribute('data-coolcode-action') == ''
                page.reload()
                expect(page.locator('#delta')).to_contain_text('$1.25 more')
                page.click('#show-time')
                expect(page.locator('#delta')).to_contain_text('3.2 min less')
                page.select_option('#basis','custom')
                page.fill('#rate-a','26.05')
                page.fill('#rate-b','29.15')
                assert '26.05' not in page.url and '29.15' not in page.url
                assert 'min' in page.inner_text('#bars')
                page.select_option('#basis','average')
                assert page.locator('#strip button').count() > 0
                page.goto(base+'?product=v1353834288&areas=BC&through=2026-10#price-check')
                page.set_viewport_size({'width':320,'height':740})
                page.click('#check-example')
                block = next(row for row in snapshot['products'] if row['id']=='v1353834288')
                end = snapshot['months'].index('2026-10')
                costs = [round(Decimal(str(v))*Decimal('0.8'),2) for v in block['regions']['BC'][end-11:end+1] if v is not None]
                lower = sum(c < Decimal('5.89') for c in costs)
                expect(page.locator('#check-result')).to_contain_text(f'${costs[-1]:.2f}')
                expect(page.locator('#check-result')).to_contain_text(f'{lower} of {len(costs)} monthly averages')
                assert '5.89' not in page.url and not page.evaluate("sessionStorage.getItem('coolcode:basketmath:priceatlas:v1')")
                page.click('#check-result summary')
                expect(page.locator('#check-result li[data-side=below]')).to_have_count(lower)
                expect(page.locator('#check-result li').nth(1)).to_contain_text(f'${costs[1]:.2f}')
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                page.fill('#check-size','0')
                expect(page.locator('#check-result')).to_contain_text('positive')
                expect(page.locator('#check-transfer')).to_be_hidden()
                page.select_option('#check-unit','kg')
                page.fill('#check-size','0.4')
                expect(page.locator('#check-result')).to_contain_text(f'${costs[-1]:.2f}')
                page.select_option('#check-area','ON')
                page.select_option('#product','v1353834290')
                expect(page.locator('#check-price')).to_have_value('')
                expect(page.locator('#check-size')).to_have_value('12')
                expect(page.locator('#check-area')).to_have_value('ON')
                page.goto(base+'?product=v1353834288&areas=BC&through=2026-10')
                page.click('#basket-add')
                page.click('#flyer summary')
                flyer = page.locator('#flyer-lines fieldset').first
                flyer.locator('input').first.fill('6.49')
                flyer.locator('input').nth(1).fill('400')
                expect(page.locator('#flyer-total')).to_contain_text('$8.11 equivalent')
                flyer_lower=sum(c < Decimal('6.49') for c in costs)
                expect(flyer.locator('.check-history')).to_contain_text(f'{flyer_lower} of {len(costs)} monthly averages')
                flyer.get_by_text('Add another size').click()
                flyer.locator('input').nth(2).fill('7.00')
                expect(page.locator('#flyer-total')).to_contain_text('$7.00 equivalent')
                flyer.locator('select').nth(1).select_option('L')
                expect(page.locator('#flyer-total')).to_contain_text('$8.11 equivalent')
                assert '6.49' not in page.url and not page.evaluate("sessionStorage.getItem('coolcode:basketmath:priceatlas:v1')")
                expect(flyer.locator('.check-history').nth(1)).to_be_empty()
                page.goto(base+'records/butter/')
                expect(page.locator('#size')).to_have_value('454')
                expect(page.locator('#size-unit')).to_have_value('1')
                page.fill('#shelf-price', '4.50')
                expect(page.locator('#shelf-result')).to_contain_text('$4.50 for 454 grams')
                page.get_by_role('button', name='100 g', exact=True).click()
                expect(page.locator('#size')).to_have_value('100')
                expect(page.locator('#shelf-price')).to_have_value('4.50')
                assert '4.50' not in page.url
                page.goto(base+'records/ground-beef/ontario/')
                page.set_viewport_size({'width':320,'height':740})
                expect(page.locator('#shelf')).to_be_visible()
                page.select_option('#size-unit',label='g')
                page.fill('#size','500')
                page.fill('#shelf-price','1.00')
                expect(page.locator('#shelf-result')).to_contain_text('$2.00 per kilogram')
                expect(page.locator('#shelf-history')).to_contain_text('monthly averages')
                page.fill('#size','0')
                expect(page.locator('#shelf-history')).to_be_empty()
                expect(page.locator('#shelf-result')).to_contain_text('positive')
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                page.goto(base+'records/eggs/ontario/')
                page.fill('#size','12.5')
                expect(page.locator('#shelf-result')).to_contain_text('whole eggs')
                page.fill('#size','18')
                page.fill('#shelf-price','4.50')
                expect(page.locator('#shelf-result')).to_contain_text('$3.00 for 1 dozen')
                reader.goto(base)
                expect(reader.locator('#opening-observation svg')).to_be_visible()
                assert reader.locator('#opening-observation svg circle').count() > 0
                reader.get_by_role('link', name='Browse grocery price guides').click()
                reader.locator('#eggs').get_by_role('link', name='Ontario', exact=True).click()
                assert reader.locator('h1').inner_text() == 'Price of eggs in Ontario'
                assert '18 eggs' in reader.locator('.guide-card').inner_text()
                assert reader.evaluate('document.documentElement.scrollWidth <= innerWidth')
                chart_url = reader.get_by_role('link', name='Open this item in the price chart and basket').get_attribute('href')
                page.goto(f'http://127.0.0.1:{server.server_port}' + chart_url)
                page.locator('#price-guide').wait_for(state='visible')
                assert page.locator('#price-guide').get_attribute('href') == './records/eggs/ontario/'
                assert page.locator('[name=area]:checked').count() == 2
                assert page.locator('#areas input[value=ON]').is_checked()
                assert not errors, errors
                page.goto(base)
                page.get_by_role('link',name='Compare Nunavut communities').click()
                page.locator('#survey-controls').wait_for(state='visible')
                assert '+$27.98' in page.locator('#survey-result').inner_text()
                page.locator('#survey-a').select_option('Clyde River')
                page.locator('#survey-b').select_option('Resolute')
                assert '+$71.85' in page.locator('#survey-result').inner_text()
                assert page.locator('#gaps li').count() >= 5
                page.click('#survey-swap')
                assert '−$71.85' in page.locator('#survey-result').inner_text()
                page.click('#survey-swap')
                page.goto(page.locator('#survey-link').get_attribute('href'))
                page.reload()
                assert page.locator('#survey-a').input_value() == 'Clyde River'
                page.locator('#survey-b').select_option('Nunavut')
                assert '$197.95' in page.locator('#survey-result').inner_text()
                assert 'Clyde River' in page.locator('#survey-first').inner_text()
                page.locator('#survey-b').select_option('Clyde River')
                assert page.locator('#gaps').is_hidden()
                page.goto(base+'nunavut-food-price-survey/arctic-bay/')
                page.wait_for_selector('#gaps li')
                assert '$191.10' in page.locator('#survey-result').inner_text()
                assert '8 cost less' in page.locator('.basket-context').inner_text()
                reader.goto(base+'nunavut-food-price-survey/')
                reader.get_by_role('link',name='Iqaluit',exact=True).click()
                assert '$200.43' in reader.locator('#survey-result').inner_text()
                assert '$7.42' in reader.locator('#survey-items').inner_text()
                assert reader.locator('#survey-items tr').count() == 24
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                assert reader.evaluate("document.documentElement.scrollWidth <= innerWidth")
                check_nunavut_editions(page, reader, base, screenshots)
                check_checkout(page, base, snapshot, screenshots)
                check_receipt(page, reader, base, snapshot, screenshots)
                check_north(page,base)
                check_weekly_basket(page,base,screenshots)
                for width in (320, 1280):
                    page.set_viewport_size({"width":width, "height":840})
                    page.goto(base+'grocery-watch/')
                    page.wait_for_selector('#bars li')
                    page.click('#basket-guide summary')
                    assert page.locator('#basket-guide dl div:visible').count()==50
                    page.fill('#item-filter','eggs')
                    assert page.locator('#basket-guide dl div:visible').count()==1
                    assert '12' in page.inner_text('#basket-guide dl div:visible')
                    page.fill('#item-filter','454g')
                    assert page.locator('#basket-guide dl div:visible').count()==3
                    page.fill('#item-filter','')
                    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                    page.click('#basket-guide summary')
                    assert page.locator('#rows tr').count() >= 38
                    page.locator('#week').press('Home')
                    assert 'Setup week' in page.inner_text('#matches')
                    assert page.locator('#release').get_attribute('href').endswith('2026-03-16')
                    page.select_option('#period','month')
                    assert 'estimated' in page.inner_text('#bars')
                    city = page.input_value('#city')
                    page.reload()
                    page.wait_for_selector('#bars li')
                    assert page.input_value('#city') == city and page.input_value('#period') == 'month'
                    assert page.input_value('#week') == '0'
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    page.screenshot(path=screenshots/f'watch-{width}.png')
                assert not errors, errors
                plain.close()
                browser.close()
            print('Browser checks passed: all regions, city labels, missing observations, shared indexes, basket, CSV, URL restore, product search, receipt totals and mobile layout')
        finally:
            server.shutdown()

if __name__ == '__main__':
    main()
