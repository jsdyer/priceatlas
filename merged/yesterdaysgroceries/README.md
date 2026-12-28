# Yesterday’s Groceries

[Open Yesterday’s Groceries](https://coolcode.ca/priceatlas/yesterdaysgroceries/) · By Jeffrey Dyer

Shop at historical Canadian prices. Print a receipt, guess the year or see how far $22 goes in the 1927 household budget game.

<!-- coolcode:guide -->
Build a period receipt or play Guess the year. In the Year Book collection one of each matched package totals $3.15 in 1935 and $55.04 in 2008. The supermarket offers 51 groceries from January 1995 to February 2022.
Open a compatible receipt in Pantry Prices to check each item’s change. For the 1935 Year Book basket, compare the $55.04 grocery bill in 2008 with $49.57 of equivalent buying power in Inflation Basket.
Open a reconstructed receipt to compare exact units, follow a price into the source table or change the basket. The annual CPI and monthly-average estimates use different precision.
Try the 1927 household budget game. After $21.201 for food, rent, fuel and lighting, which two extras use the last 79.9¢ of your $22? Replay all nine years or send your picks to the receipt builder.
<!-- /coolcode:guide -->

### Follow a receipt

Pantry Prices can break down both dates for shared historical packages. The link appears only for a complete basket that fits a single Pantry Prices table. That excludes dates spanning its two urban tables, 1914–1959 and 1960–1970. The earlier retail survey uses exact Statistics Canada vector IDs. Dates, shelf and package counts travel in the URL fragment. Incoming baskets from Pantry Prices must match every item at both dates.

Inflation Basket receives only the first total in thousandths of a dollar and the two years in a URL fragment. When both dates fall in one year it opens the latest published month as the comparison. The destination uses historical all-items CPI. Keep `web/connections.mjs` in sync with the two receiving tools and check `node --test tests/connections.test.mjs` after extending the shared package list.

## Sources and interpretation

The independent historical edition uses Canadian dollars. The annual urban and Year Book files reuse the [Pantry Prices transcriptions](https://github.com/jsdyer/pantryprices/tree/b21878b31022372c0b6f56b13dea88f694e053ef/sources) of Dominion Bureau of Statistics and Statistics Canada publications. Each row links to its physical PDF page. The older urban series covers five goods in 1914–1970. The Year Book compares the ten matching Table 25.b packages. The discontinued [monthly national retail survey](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810000201) provides the supermarket. No interpolation bridges the collections. Adapted under the Statistics Canada Open Licence.

Prices are integer thousandths of a dollar. Totals round once. A missing selected price prevents a total. Purchasing power uses [annual Canadian CPI](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810000501), vector v41693271, through 2025. Quiz rounds sample a collection with four or more years, then a period, five available goods and three distractor years. Scores are local to the tab.

## The $22 household budget game

[Play 1927](https://coolcode.ca/priceatlas/yesterdaysgroceries/#budget=1927) or select another round from 1913 and 1920–27. The [1927/28 Canada Year Book](https://www65.statcan.gc.ca/acyb02/1927/acyb02_19270793008-eng.htm) reports prices across 60 Canadian cities, a weekly family food budget and a weekly grand total. The combined cost of rent, fuel and lighting equals the grand total minus food. For 1927 that is $21.201 − $11.001 = $10.200. The monthly rent row is shown separately as context. The published totals already include rent. These observations belong to this table alone. No annual CPI conversion is available in our series for 1913.

The cash in each round and the extra shopping trip are game rules. They do not represent reported wages or the source basket’s quantities. Choose two different packages. One star means both fit, two means within five cents of the best affordable pair and three means the most that can be spent. Ties count. The game ranks every pair in thousandths of a dollar before any rounding. For example, two items costing 71.6¢ and 8.3¢ use all 79.9¢ left in 1927. A shared fragment restores the year and selected items. Completion markers stay in memory. Reprice the extras on the Family budget shelf, which is also available in Guess the year.

[Compare the web table and printed page](https://coolcode.ca/priceatlas/yesterdaysgroceries/#budget=1924&check=oats). Table 8 starts on [printed page 793](https://www66.statcan.gc.ca/eng/1927-28/192708350793_p.%20793.pdf) and continues on [page 794](https://www66.statcan.gc.ca/eng/1927-28/192708360794_p.%20794.pdf). The online table lists $0.560 per pound for rolled oats in 1924. The scan shows $0.056. For medium prunes, compare $0.016 and $0.015 online in 1926 and 1927 to $0.158 and $0.148 in print. These foods are outside the playable selection. We use the HTML edition throughout the playable shelf and preserve published totals. Recheck both versions before changing the fixed comparison in web/index.html.

## Historical comparisons

The offline build runs `scripts/receipts.py` before the final navigation pass. Each `RECEIPTS` entry supplies the two dates, an ordered list of package keys from one collection, and interpretation specific to that basket. Keep all intervening years complete and use like months in the supermarket. Check referenced physical PDF pages and vector IDs after transcription changes. The 1935 and 2008 calculator note uses the average of each year’s 12 monthly indexes in Inflation Basket, web/data/dollars.json, based on table 18-10-0004-01. Compare that note with the annual series after revisions. Do not substitute rounded cents before adding amounts. Build and test as below and register any new path as a use case in the hub.

## Expand or customize

Run python3 scripts/import_prices.py PANTRY_SOURCES_DIR 18100002-eng.zip 18100005-eng.zip using the pinned CSV directory above and Statistics Canada table downloads. Inspect changes before committing. In web/data/settings.json adjust the default collection, package limit and each shelf’s label, opening period and product IDs. New shelves need a matching JSON file with title, detail, items and periods following urban.json. Include direct source URLs for every non-survey price. Keep original editions separate. This is a fixed historical collection without scheduled checks.

For the fixed family-budget edition, save the original English HTML linked above and run `python3 scripts/import_budget.py /path/to/yearbook.html`. Review the prices, units and three budget rows in `web/data/family.json` against the named rows of each source column. The script checks the year order, row uniqueness, units and positive decimal values before writing. Extend the FOODS list with a unique key, published row, display name and unit, and add a matching local illustration in `web/goods/`. Set game cash amounts (in thousandths of a dollar) and the initial year in `web/data/settings.json` under budgetGame. Test that every round has at least one affordable and one unaffordable pair. Keep the CPI coverage check and replay examples in sync with any change in years. The original twelve illustrations are part of this tool.

## Build, test and publish

Use Python 3.12 and Node 24. The ordinary build requires no network. Install browser test support once with `python3 -m pip install -r tests/browser-requirements.txt` and `python3 -m playwright install chromium`.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Commit changes in this section to the Price Atlas repository. Run `python3 scripts/build.py` from the Price Atlas root and verify `dist/yesterdaysgroceries/` and all four `receipts/` pages. The section manifest preserves the original identity used by its offline builder. The parent rewrites canonical and repository URLs at publication and adds the section to its sitemap. Only the parent Pages workflow publishes. Update the Price Atlas guide and catalogue when the feature changes.

## Privacy

No account, ads or saved profiles. Controls run in the browser. A shared link can include selections in its fragment. The shared counter receives aggregate tool events without the entered values. Following a source or related search opens its destination.
