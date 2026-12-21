"""Exercise the public low-price example and private shelf comparison."""

from playwright.sync_api import expect


def check_shelf(page, home):
    page.goto(home + '?product=v1353834285&areas=BC&through=2026-10#price-check')
    page.click('#check-example')
    expect(page.locator('.shelf-months > span')).to_have_count(12)
    expect(page.locator('.shelf-months [data-level=lower]')).to_have_count(0)
    expect(page.locator('.shelf-months [data-level=equal]').first).to_be_visible()
    page.click('#check-result summary')
    page.fill('#check-size', '')
    expect(page.locator('.shelf-months')).to_have_count(0)
    expect(page.locator('#check-transfer')).to_be_hidden()
    page.fill('#check-size', '3.55')
    page.fill('#check-price', '123.23')
    expect(page.locator('#check-result details')).to_have_js_property('open', True)
    expect(page.locator('.shelf-months [data-level=lower]')).to_have_count(
        page.locator('#check-result li[data-side=below]').count()
    )
    assert '123.23' not in page.url
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.click('#check-reset')
    expect(page.locator('#check-price')).to_have_value('')
    expect(page.locator('#check-size')).to_have_value('4')
    expect(page.locator('#check-unit')).to_have_value('L')
    expect(page.locator('#check-area')).to_have_value('BC')
    expect(page.locator('#check-transfer')).to_be_hidden()
    expect(page.locator('#check-example')).to_be_visible()
    expect(page.locator('.shelf-months')).to_have_count(0)
