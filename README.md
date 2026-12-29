# Canadian Price Atlas

<!-- coolcode:guide -->
Play Cart Flip. Take one item out of both shopping carts to switch which province costs less. Check the six prices, pick a province or open the same basket on the monthly chart.

Choose eggs and open Eggs in 1914. One dozen averaged 35.7¢ in the urban price table that year. Move the shopping date, add a pound of butter or return to the modern chart for eggs. The two series have different coverage. In the 1927 game, can you afford two extras after the weekly bills?

Try Minutes of work. Milk, eggs, butter and white bread cost $1.25 more in Canada in October 2026 than in October 2022, yet took 3.2 fewer minutes to earn at the median hourly wage before taxes. Switch between Grocery bill and Minutes of work, then try your province or change the shopping list.

Choose a grocery price and open Price a meal. Enter how much you need per portion, what you have on hand and any local price. Compare the value of the ingredients used with the full packs you need to buy.

Open Compare two flyer deals. Read two cropped specials or type their terms. For 450 g of cheese, one 500 g pack at $5.49 beats two 400 g packs for $8 by $2.51 at checkout. Change the target to 550 g to see the winner flip. Check how each deal compares with 12 months of local averages.

Try Which item flipped the total? for BC and Nova Scotia. White bread had the biggest price gap in June 2026, then apples took the lead in July. The six-item basket cost $25.01 in BC and $25.94 in Nova Scotia in October. Leave out a kilogram of apples and BC costs five cents more. Choose any month to check the line prices or open a shorter receipt.

Try 12 eggs and white bread. Add two cartons and one loaf, then compare Ontario and BC. Follow your basket through Receipt time machine and Minutes of work. Use Canadian Price Atlas at the top to return with your shopping list. A one-month basket download lists each package once per area.

Type 1L milk, milk 1 liter or 1000 mL milk to narrow the chart to a published package size. Try the product name alone to compare available sizes.
Open Did the pack shrink? to compare two receipts privately. In the block cheese example the pack price rises by 40 cents, but buying the old quantity at the new rate costs $2 more. See which part comes from the smaller package and check the same months against the provincial average.

Compare milk prices by the litre, or check loose produce against a bag of potatoes, onions or oranges. Choose a size to see its history. In British Columbia in October 2026, a 4 L container of milk averaged $6.28, or $1.57 per litre. Add the package to your basket and carry your list into the receipt or minutes of work comparison.

Choose a product and open Check a shelf price. Enter a pack size and price to see how many of the last 12 monthly averages were lower in your area. Try $5.89 for 400 g of block cheese in BC through October 2026. Eight months were cheaper even though the October average works out to $5.93. Open the monthly prices or send the comparison to Basket Math to check whole packs.

See which groceries got cheaper or more expensive in a year. Choose an area, inspect a month and open any ranked product on the chart. Only published packages priced in both months count.

Compare a 50-item basket across local chains with GroceryPulse, then move through the weekly Vynn Canadian Grocery Price Index. Each chart shows its own dates.

Compare weekly food costs for four. In March 2026, Iqaluit’s estimate was $591 and Old Crow’s was $778. Retailers supplied 87% and 52% of item prices respectively on average in 2025–26.

Compare federal Nutrition North subsidies for a shipment to two of 124 communities, then check separately dated Nunavut shelf prices. Try the grocery checkout. Drag a box of cereal over the scanner or tap it, then compare your receipt with another place or a year earlier. When a price is missing, compare subtotals for the packages priced on both sides. Look up individual staples in the grocery price guides. Each guide gives the monthly average for its published package and a conversion you can compare with a flyer. Compare all ten provinces and Canada, plus Whitehorse and Yellowknife where monthly prices are published. The northern series cover those cities only. In the Nunavut archive, compare a dozen eggs in Iqaluit and the territory each March from 2013 to 2018. Choose a price for its source cell. Separately, compare March 2018 and March 2025 shelf prices for 24 packages across 25 communities, three regions and the territory. The bureau treats 2025 as a new baseline. The gap shows two observations and cannot measure annual inflation. See which packages have the largest price differences between two places. Add package quantities to a basket and compare exact endpoint months. Ring up the same basket in two places, scrub through the monthly receipt and see which item accounts for the largest line difference. Missing prices remain missing, and CSV exports retain Statistics Canada vector identifiers.

Set From and Through to the same month to rank the selected areas by price. Step through adjacent months with the arrows or open the history ending in that month. On a history chart, inspect any month and choose Compare this month by area.
Open Check my flyer in the basket or try a staple guide. A hypothetical $6.49 for 400 g of block cheese works out to $8.11 for 500 g, $0.70 above British Columbia’s October 2026 monthly average. Send the average alone or add your offer to check whole packs in Basket Math.
<!-- /coolcode:guide -->

## Quick grocery lookup

Choose a staple or search by product and package size. Each match shows the published package price for the inspected month. The preview follows the selected province or city when there is only one alongside Canada. Otherwise it uses the first selected area. The chart keeps its own unit or index setting.

The [grocery guides](https://coolcode.ca/priceatlas/records/) show national prices and link to local records. Start a shelf check with the published package or tap another size. The optional Basket Math transfer uses the same tab and keeps typed prices out of the URL.

## Yesterday’s Groceries

[Open the archive](https://coolcode.ca/priceatlas/yesterdaysgroceries/) or [play the 1927 budget game](https://coolcode.ca/priceatlas/yesterdaysgroceries/#budget=1927). The [source, tests and data refresh instructions](merged/yesterdaysgroceries/) came from [the historical project at 7f45c87](https://github.com/jsdyer/yesterdaysgroceries/tree/7f45c8741dbc6cdc737c625a10887b0f7023c54e). The original Git history and credits remain available there.

Run the checks in the section README, then build Price Atlas and run its normal browser suite. The weekly Pages workflow builds the archive offline alongside Meal Receipt, publishes its four printable comparisons in the same sitemap and retains the `yesterdaysgroceries` measurement ID. The previous path redirects to the section, including receipt paths, query strings and saved selections. The historical tables stay fixed during normal price refreshes.

For a new cross-link, check the product ID and name against `snapshot.json`, then check the shelf, item, unit and both observations against the saved historical tables. Update `merged/yesterdaysgroceries/web/connections.mjs` and its tests. A link opens one documented package or one modern product. It carries no shopper data and never joins the surveys into a price series.

## Meal Receipt

[Open Meal Receipt](https://coolcode.ca/priceatlas/mealreceipt/). Its source, backup data, documentation and tests live in [merged/mealreceipt](merged/mealreceipt/). The main build runs that project’s build and publishes its output under `/priceatlas/mealreceipt/`, keeping the `mealreceipt` metrics ID. Its original source was [jsdyer/mealreceipt at a1fef3c033](https://github.com/jsdyer/mealreceipt/tree/a1fef3c033f7978a4414e6875b2cf4854e17ec27).

Run `node --test tests/*.test.mjs` and `python3 -m unittest discover -s tests` in both directories. After the main build, run `python3 tests/browser_smoke.py` in each. The parent test checks the handoff and the nested test covers the backup data.

## [Cart Flip](https://coolcode.ca/priceatlas/cart-flip/)

[Play the October 2026 round](https://coolcode.ca/priceatlas/cart-flip/#basket=BC-NS-2026-10&view=play) or [check the answer](https://coolcode.ca/priceatlas/cart-flip/#basket=BC-NS-2026-10&view=answer). Taking out 1 kg of apples cuts the B.C. basket from $25.01 to $20.59 and Nova Scotia’s from $25.94 to $20.54. Try the other five rows to check that only one changes the order. Copy link keeps the chosen pair, month and item. The timeline opens the full six-item basket.

The regular build writes the six Table 18-10-0245-01 series directly into the game, so playing does not wait for the full price history. In `scripts/cart_flip.py`, GOODS pairs the six vector IDs with checked package labels and icons. PROVINCES selects provincial series. In `web/cart-flip/model.mjs` the same integer-cent receipt function as the main comparison tests every province pair and month. Play requires all twelve prices and exactly one strict reversal. This is a selection of close examples. It cannot rank general living costs. To swap a product, change its config and matching SVG symbol, review the dated opening example, then run the regular build and tests below.

## Start with a shopping list

[Compare essentials in Nova Scotia and British Columbia](https://coolcode.ca/priceatlas/?areas=NS,BC&from=2025-10&through=2026-10#market-list). Add the six essentials and try changing the quantity of apples. The receipt shows the biggest price difference and what would happen if you left that whole line out. Both totals use the same quantities. If prices are missing, only packages with observations on both sides count towards the matched subtotals.

Choose **Print shopping list** for a checklist with the two sets of monthly averages. The printout excludes your flyer and shelf entries. **Copy chart link** includes only product, areas, date range, unit and inspected month. The basket timeline has its own link for sharing package IDs and counts.

On the chart, choose any combination of published areas, step through months and switch between the history and a single-month ranking. **What got cheaper in a year?** can rank comparable packages by dollars or percent. Search within the list or filter by the direction of the change.

### [Which flyer deal costs less?](https://coolcode.ca/priceatlas/flyer-deals/)

Use one fixed price for a complete offer and the number of packs required. Set a target and, if relevant, how much you can use or store. The smaller checkout total wins. The unit rate and cost after discarding any amount over your limit are separate comparisons. The calculation uses integer cents and fixed-point mass, volume or count, rounds up to whole offers and excludes taxes, deposits and store restrictions. A store that permits a single pack at the sale rate can be checked as a one-pack offer.

Type both deals, paste each clipping or crop a photo. Photo reading uses the local `web/cc-lens/` worker and model on demand. Check all proposed figures and membership or quantity restrictions before comparing. Recognition can miss conditions and numbers. Inputs and photos stay in the tab. Each explicit Basket Math transfer sends a single complete offer as an indivisible package plus the selected monthly reference through the same short-lived tab entry as the shelf checker. The chart carries only the public series, place and month. No new feed or refresh is required.

Edit `web/flyer-deals/model.mjs` and its tests together for quantities or printed terms. The benchmark reuses `web/price-history.mjs` and the latest built snapshot. Products use compatible dimensions and require a shopper-selected match. Missing monthly prices stay missing and a missing end month disables transfer.

### [Did the price rise or the package shrink?](https://coolcode.ca/priceatlas/shrinkflation/)

The direct link opens a fictional cheese example with its unit prices and chart above the editable receipts. Start fresh places the answer below the fields. The local search, facts and bread links load no shared scripts. Check both modes at 320 pixels in `tests/shrink_browser.py`.

Enter two actual line totals after discounts, the number of packs and the size of each pack. Match tax treatment, product and variant. Different or incomplete barcode pairs need confirmation. A resized package alone cannot establish a manufacturer's intent. Mass, volume and item counts stay separate. Imported oz means avoirdupois weight.

All calculations use exact scaled integers before rounding. The first effect changes the pack price at the old size. The second scales the new pack price to the original quantity. This order assigns the interaction to the size effect. Subtracting rounded pack amounts keeps the two displayed effects additive, even for multi-buys. The percentage change uses unrounded ratios. It is unavailable when the older purchase was free.

The public comparison uses table 18-10-0245-01 and the selected product vector in that exact area and both receipt months. Missing endpoints, mismatched dimensions and same-month pairs receive no trend. The benchmark describes an area and a category. It cannot confirm a brand change. No additional feeds or credentials are necessary. The normal build verifies and versions the snapshot and the new page together.

The chart passes the public product and area only. Users can select an exported CAD history from Label Compare or Basket Math, or explicitly send just one pair from either tool through a short-lived tab handoff. Price Atlas reads the transfer only at `#receipt-pair`, removes it immediately, rejects expired pairs and keeps inputs in memory. It does not read companion histories in local storage. No receipt is sent to a server, saved automatically, or embedded in a URL.


### Pick a package and take the same list with you

[Compare British Columbia milk sizes in October 2026](https://coolcode.ca/priceatlas/?product=v1353834285&areas=CA%2CBC&from=2025-10&through=2026-10#price-check). Chart prices follow the inspected month. The annual dollar difference uses the exact month a year earlier for the same package and area. It stays hidden in index and standard-unit modes and when either price is missing. The shelf checker and package choices use the Through month and the area on that checker. Published packages can cover different brands and promotions. The lowest price per litre or kilogram is marked only when there are at least two prices and one has a unique low after rounding to cents. See the reviewed package families in `web/choices.mjs`.

Add one or more products, set package counts, then open the receipt for the Through month or compare the two endpoint months in minutes of work. The links name the selected comparison areas before you follow them. They carry public product IDs and quantities, areas and dates. Typed shelf prices stay out of these URLs. Basket Math can receive the published average by itself or the average plus a valid offer after an explicit button click.

### Check a shelf price

[Try BC block cheese through October 2026](https://coolcode.ca/priceatlas/?product=v1353834288&areas=BC&through=2026-10#price-check) and select **Try $5.89 for 400 g**. The 500 g monthly averages scale to $5.70–$5.97 for 400 g. Eight months came in below this example and four above it. A single month's comparison can give a different impression from the full year.

The checker, individual staple guides and each valid flyer offer use the same 12 calendar months ending with the selected Through month or the guide's dated price. Each Statistics Canada average is scaled to the entered pack size and rounded to cents before counting lower, equal and higher prices. The flyer subtotal still uses the published package as its basis. The two comparisons can differ by rounding. Missing months stay blank and never extend the window. The end month needs its own price for a Basket Math transfer. Prices describe an area and a category. A brand, grade or specific store can differ.

Adjust calendar logic in `web/price-history.mjs`, unit handling in `web/flyer.mjs` and generated guide histories in `scripts/grocery_guides.py`. The guides embed only their own recent observations. The main checker uses the existing monthly snapshot and never sends the typed fields to a server. Only the explicit whole-pack action hands the inputs to Basket Math. There is no new API, collection schedule or data permission.

### Check my flyer

Add chart products to the comparison basket, select a checked area and use the Through month. Enter one pack price and size. Add another size to test alternatives. The list ranks matched lines by dollar difference. Each product contributes its lowest valid equivalent, rounded to cents per published package then multiplied by basket count. Missing prices, unrecognized packages, mismatched dimensions and incomplete offers are excluded from both subtotals. Compare brand, grade and date separately. The original CSV and published totals remain independent.

`web/flyer.mjs` uses the snapshot mass and volume factors plus explicit item and dozen counts. Extend the reference rules and `tests/flyer.test.mjs` together. The staple guides use the same calculations. Only **Send my offer + average** includes typed inputs. Both transfer buttons write one same-tab entry under `coolcode:basketmath:priceatlas:v1` and navigate to `/basketmath/#priceatlas`. Basket Math removes it on arrival and rejects records older than two minutes. If navigation fails the entry can remain until tab closure. Both project paths must share an origin. No flyer feed, new refresh or shopper data in URLs. Keep the schema aligned with Basket Math’s `web/priceatlas.mjs`.

The [annual comparison](https://coolcode.ca/priceatlas/#year-changes) follows the inspected month. It ranks percentage changes across all products in the snapshot, independent of the chart search. When exactly one local area is selected, that area opens first. Change the area independently and share the ranking. Opening a product switches to package prices across both endpoints and keeps the comparison basket. This unweighted count does not estimate household inflation. No extra input or refresh is needed.

The Canadian Grocery Price History by Province page starts with a dozen eggs across Canada, British Columbia and Nova Scotia. The first screen shows actual published prices and their month even before JavaScript loads.

[Open the Canadian Price Atlas](https://coolcode.ca/priceatlas/) to explore published monthly prices for selected goods across Canada, all ten provinces, Whitehorse (Yukon) and Yellowknife (Northwest Territories). All thirteen provinces and territories appear in the monthly area list. The Nunavut entry links to its separately dated survey explorer. Search product descriptions, choose the areas and range, chart published package prices, use per-kilogram or per-litre conversions where the source specifies a weight or volume, and index the series to a shared observation month. Dates, products, units, selected areas and the month highlighted on the chart are shareable in the URL. Drag the slider or select a point, then copy the page address. Changing an area or product keeps the highlighted month. A date range that excludes it opens at the end of the new range. Use “All published areas” to compare every available series, or pick only the areas you need. Coverage tables show actual first/last observation months and available product counts by area, plus coverage of your selected product. Use the chart’s date slider or open the data table, and download the selected rows with Statistics Canada vector identifiers.

Add products to a basket with package quantities to compare complete totals for selected areas and exact endpoint months. Missing prices are listed, and the basket CSV includes the underlying package observations and vectors. The basket lasts for the current page session.

The chart remembers the earlier dates and inspected month when you open full history or compare one month. Use **Back to** to restore those dates while keeping your current product and areas. The return dates travel with the chart URL. Statistics Canada’s [monthly average price method](https://www150.statcan.gc.ca/n1/pub/62f0014m/62f0014m2022007-eng.htm) weights transactions by units sold. Its [scanner data explanation](https://www150.statcan.gc.ca/n1/pub/62f0014m/62f0014m2024003-eng.htm) describes how purchases on promotion enter the data.

The chart and exports run against a static JSON snapshot. Price averages describe published products over a month and geographic area. The site labels missing observations, retains published package prices in exports and distinguishes the chart’s units from source units. A package comparison uses the product’s published unit or size, and range comparisons use the first and last month with data in every selected area.

The shelf calculator on each staple page scales the dated local average to the entered package size. Visitors can enter a store total and see the equivalent cost for the published package. The calculation runs locally and rounds the comparison to cents. The recent table shows up to thirteen monthly values, retaining missing entries without bars. When adding a staple, check the units and conversion in `shelf_check` alongside its entry in `STAPLES`.

The weekly build also produces permanent [grocery price guides](https://coolcode.ca/priceatlas/records/) for selected staples and areas with published values. Where both months have a value, a guide also compares its latest published price with the same month one year earlier. The mix of products can change. Each guide identifies its package, reference month and source vector, converts the published amount to a practical shopping quantity, and links to the preselected chart. National pages compare one month across places. The latest available observation is explicitly dated when a local series lags. Egg guides link to a [worked carton comparison](https://coolcode.ca/field-notes/comparing-egg-carton-prices/) that shows the break-even price for an 18-pack and the checkout cost for the quantity you need.

## City baskets and national changes

[Explore the grocery charts](https://coolcode.ca/priceatlas/grocery-watch/). GroceryPulse permits charts of its dated [weekly and monthly basket totals](https://grocerypulse.ca/free-data) with linked attribution. Keep its decision about ties, the observation dates and the number of estimates. Each month is a snapshot. Vynn.AI. 2026. [Vynn Canadian Grocery Price Index](https://vynn.ai/index) (vynn-cgpi). The chart uses the public weekly releases and credits each selected release. The index and local baskets measure different things. No private grocery API, individual store feed or credentials are used.

The regular Wednesday build requests each public source once. Offline builds with `--input` use the reviewed starter. On a failed check the public build labels the affected chart and keeps the more recent of the previous publication and the starter. Inspect workflow warnings and the three access dates in `grocery-watch/data.json`. Recheck provider terms before adding any fields.

## Expand a price history

The opening chart shows 36 months. **Show full history** beside the chart gives the first and last published month for the selected product across the selected places. At least one place must have a price at each endpoint. Each line keeps its own gaps. The button can restore the previous dates and inspected month. Changing the range also updates the comparison basket endpoints, price table, CSV and link. Use **All table dates** in the filters to include months with no price for that selection.

The optional [checkout game](https://coolcode.ca/priceatlas/#play) follows the comparison basket, guides and sources. Its scans, dates and receipt are independent of the comparison basket. A link in the game takes you back to your basket when it contains items.

## Compare one month

[Compare October 2026 potato prices in ten provinces](https://coolcode.ca/priceatlas/?product=v1353834300&areas=BC,AB,SK,MB,ON,QC,NB,NS,PE,NL&unit=package&from=2026-10&through=2026-10#plot). Equal From and Through dates open horizontal bars starting at zero. The comparison uses displayed cents, including for ties and the percentage above the lowest price. Areas with no price stay visible at the end and never count as zero. The comparison covers the selected areas only. Canada is a national average when included.

Use the arrows to step through months or see up to 12 months ending on the displayed date. The product, areas and package or standard unit stay selected. An index needs multiple months, so switching from an index to one month shows package prices. The table, CSV and shareable address follow the selection. The CSV preserves the published package price alongside the chart value. Adding just `month` to a history link still highlights a point. Add `#plot` to land on the result.

## Homepage price lookup

The weekly build writes `quick.json` alongside the full snapshot. It gives one common
reference month, published area labels and each package’s latest-month CAD prices.
A missing observation stays null even when an earlier month has a price.
Use the product ID and comma-separated area codes to open the full chart, for
example [a dozen eggs in Canada and BC](https://coolcode.ca/priceatlas/?product=v1353834290&areas=CA,BC).
Add `month=YYYY-MM` to highlight the widget month. The main page links directly
to available national guides. Their visible navigation and structured breadcrumbs
are built from the same routes as the sitemap. The generated basket illustration
is stored in two web sizes. Run the regular build and tests below and publish
changes to main through the existing Pages workflow.

## Grocery checkout

[Play grocery checkout](https://coolcode.ca/priceatlas/#play). Tap a package, press Enter on it, or drag it over the scanner. Sound is optional and generated locally. Scan the shelf adds one of each pictured item. The catalogue below the scanner includes every product in the snapshot. Remove one package with the minus key or empty the basket.

The first shelf contains cereal, apple juice, peanut butter, white rice, pasta and coffee. These six packages have prices in every month of each area’s published history through October 2026. Canada and the ten provinces start in January 2017. Whitehorse and Yellowknife start in September 2025 and cover those cities only. Nunavut has a separate survey. Of 110 products, 37 meet that full-history test and 38 have prices across all 13 reporting areas in October 2026 alone.

The shelf checks the chosen months against each new snapshot. When a month has gaps, a shortcut offers the latest month with every shelf price in both places, if one exists. Switch to **Eggs, milk & more** for the original six without changing scanned items. The checkout and monthly receipt group the larger inventory by availability. The main chart menu marks partial and missing coverage for the current dates and areas.

Start with the latest month in BC and Nova Scotia. Change the areas, set separate months, or use **Compare A with a year earlier** for the same area and calendar month. The till multiplies each published package price in cents by its count. The shelf flags missing prices before scanning. Scan just the packages priced on both sides, or scan any package and see why its price is unavailable. The till marks the affected full total incomplete and compares subtotals for matching lines when available. No missing price becomes zero. Share a basket using **Link to this checkout**. For two different places in the same month, open the existing monthly receipt with these quantities. The scanner keeps its own basket separate from the chart export controls.

For the interactive homepage, embed `/priceatlas/?embed=1#play` with scrolling enabled. It uses the same monthly snapshot and opens full links outside the frame. To change the illustrated shelves, match exact Statistics Canada product labels in `web/checkout.mjs` to the matching slots in `web/packages.svg`. Run the normal build, unit and browser checks below and publish to main. No extra retrieval, account or service is required.

## Nutrition North

[Compare a shipment](https://coolcode.ca/priceatlas/nutrition-north/). The federal map supplies four rates in CAD per kg. The dated file stores integer cents, with null for unavailable surface rates. Query parameters a, b, kg and kind reproduce a calculation. All 25 Nunavut pages link both ways. Survey prices and shipment subsidies describe different things and periods.

Each Pages build runs `python scripts/north.py`. A warning retains the reviewed edition if the map differs or is unavailable. To review, fetch QUERY from scripts/north.py, compare rates(json.load(response)) with data/nutrition-north.json rows, verify eligibility, units, package examples and program rules against the linked federal pages, then replace rows and reviewed together. Recheck location aliases, fixed examples, tests and catalogue counts. Review product rules separately since the comparison only covers map data.

## A week of groceries for four in the North

[Compare Iqaluit and Old Crow](https://coolcode.ca/priceatlas/northern-food-basket/?a=iqaluit&b=old-crow&month=2026-03) · [Download all 15 tables](https://coolcode.ca/priceatlas/northern-food-basket/weekly-costs.csv) · [Federal source](https://www.nutritionnorthcanada.gc.ca/eng/1791378570955/1791378626803)

Nutrition North Canada reports the estimated weekly cost in Canadian dollars of a standard nutritious diet for a reference family of four. Its 2025–26 Revised Northern Food Basket tables list 124 communities. We show the 87 with prices from March 2025 to March 2026 alongside the gaps, plus a March 2011 comparison for 63 places. The separately published average is for eligible communities with pricing data. The March 2026 comparison subtracts $591 from $778 for a $187 weekly gap. The paired bars start at zero and use the larger of the two series’ maximum prices as their common scale.

Annual submission coverage averages the share of item prices supplied by retailers during 2025–26. Nutrition North uses substitutes when individual prices are missing. The coverage percentage cannot describe a particular month or the 2011 reference. A dash marks an unpublished price, exported as a blank cell. Each source link identifies the original community name and the report section. The shipment calculator measures a separate subsidy per kilogram. The Nunavut shelf-price survey has a different basket and protocol. These measures should never be summed or subtracted.

### Refresh or extend the weekly basket

This fixed report was last modified October 9, 2026 and checked December 24, 2026. Run `python3 scripts/northern_basket.py` to verify the official download, or supply `--input path/to/report.html`. The importer checks 15 tables, 14 cost columns, coverage, expected community counts and a digest of the reviewed rows. The default build reads the checked local JSON without querying this report. The subsidy page and Nunavut survey link to the same places, preserving Kinngait (Cape Dorset) and Sanirajak (Hall Beach). The build checks a one-to-one mapping to the 124 subsidy destinations.

For a new edition preserve the existing JSON and route, review the federal notes and column labels, and verify missing values and place names against the new source before changing the date and digest constants in `scripts/northern_basket.py`. Refresh the worked comparison, annual coverage notes, metadata, tests and guide. Use the build and publication workflow below. The weekly basket keeps its own fixed date independent of the scheduled retail series.

## Receipt time machine

[Open the itemized receipt](https://coolcode.ca/priceatlas/receipt-time-machine/). Start with eggs, milk, white bread and butter in BC and Nova Scotia. The till also has banana and coffee keys. Add any published package, compare two areas and move through the entire monthly snapshot. A quantity of one uses the exact unit printed on the receipt, including one kilogram where the source publishes a per-kilogram price. The editable URL records both areas, the exact month and all item quantities.

The difference uses the two complete basket totals. The largest line difference uses the absolute extended price difference at the chosen quantity and retains the direction and any ties. Missing prices suppress the affected full total and full comparison. A separate subtotal compares only packages priced on both sides. Whitehorse and Yellowknife are represented as cities. The separately sourced Nunavut community survey has its own route.

Every regular build writes a crawlable default receipt and its canonical sitemap entry from the same Statistics Canada edition as the interactive chart. The browser reads the same versioned monthly snapshot. No secondary collection schedule is needed.

### Which item flipped the total?

[Open the six-item basket from June through October 2026](https://coolcode.ca/priceatlas/?areas=BC,NS&from=2026-06&through=2026-10&basket=v1353834291:1,v1353834294:1,v1353834287:1,v1353834290:1,v1353834283:1,v1353834326:1#basket-timeline). It includes one kilogram each of apples and bananas, 454 g of butter, a dozen eggs, a litre of milk and 675 g of white bread. In October 2026, Nova Scotia cost $0.93 more overall and apples alone cost $0.98 more there. Remove the apples and BC totals $20.59 compared with $20.54 in Nova Scotia.

The basket timeline uses the pair named in the receipt link and the full From–Through range. Select a month to see both totals, every leading line, and each single line whose removal would reverse which area costs more. Follow the package link to its price chart, use the source disclosure for exact Statistics Canada vectors, or open the shorter receipt to check the arithmetic. In Receipt time machine the selected month also updates the printed receipt. The timeline starts with the linked range or the preceding year through the selected month. Moving the slider outside the range extends it. Share the receipt link to preserve the month, range, areas and quantities.

For each line we multiply the published price in cents by the package quantity before comparing the two areas. Bars use the largest absolute line gap in the selected period as the scale. Changing the leading package or tied group counts once between consecutive complete months. A tie retains each line's direction. A missing price withholds that month's leaders and reversals, and the next complete month starts a fresh comparison. Equal prices on every line earn no lead. Offsetting differences can still produce equal totals. Only a strict reversal counts, so removing a line to make the totals level does not qualify.

The timeline reads the existing monthly snapshot in the browser. To verify a change, run the build and tests below. The browser checks replay the example above, the June 2023 tie and the Whitehorse coverage gap at phone and desktop widths. The existing Pages workflow publishes tested changes from main and refreshes the data on its usual schedule.

## Geographic coverage

The full [Statistics Canada table 18-10-0245-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810024501) is imported rather than filtering to BC and Nova Scotia. The 2026-11-25 source check contains 110 products over January 2017–September 2026. The product list, dates and area coverage counts are derived from each download.

| Area | Published coverage in this source check |
| --- | --- |
| Canada and all 10 provinces | January 2017–September 2026; 110 products except Newfoundland and Labrador (109) |
| Yukon | Whitehorse only, September 2025–September 2026; 59 products with a published value |
| Northwest Territories | Yellowknife only, September 2025–September 2026; 39 products with a published value (one additional series is entirely missing) |
| Nunavut | No comparable monthly series in this table; shown explicitly as unavailable |

Whitehorse and Yellowknife are **city observations, not territory-wide averages**. Product availability and missing months differ by area. No observations are filled, interpolated or substituted. Package descriptions, prices and vector IDs remain matched; new products and later source months are included automatically. The latest-price panel uses one clearly stated month for every selected area, even when an area has no observation.

The [Nunavut Bureau of Statistics publishes a separate Food Price Survey](https://www.gov.nu.ca/en/nunavummit-kiglisiniartiit-nunavut-bureau-statistics/prices-and-cost-living-statistics), including a revised 2025 baseline. Its survey dates, package/product definitions and community coverage differ, so the [March 2025 Nunavut survey explorer](https://coolcode.ca/priceatlas/nunavut-food-price-survey/) displays those figures separately. CPI values are not dollar prices and are not used to fill these gaps. The tool’s optional index is calculated from the selected product’s observed prices; it is not CPI.

### Nunavut’s March 2025 reference edition

The revised Government of Nunavut 24-item workbook supplies each published community, regional and territorial total and its package-level averages. The workbook notes that some unavailable community prices were estimated. The explorer keeps the published basket total, rounds each item to cents for display, calculates differences from those displayed amounts, and exports the source workbook link with every CSV row. The directory orders totals from lowest to highest. Each comparison charts the five largest absolute package gaps, including ties and excluding missing or equal prices. These differences describe one published package per item. Each community page compares its total with the published territorial basket. Community pages and the survey directory are generated in the normal build with canonical URLs and sitemap entries. Selections can be shared by URL.

### March 2013–2018 Nunavut archive

[Compare six March surveys](https://coolcode.ca/priceatlas/nunavut-food-price-survey/2013-to-2018/) or [check the price of a dozen eggs in Iqaluit](https://coolcode.ca/priceatlas/nunavut-food-price-survey/2013-to-2018/?a=Iqaluit&b=Nunavut&item=eggs-large#history). Select a price for its source worksheet and cell. The static table and the [CSV](https://coolcode.ca/priceatlas/nunavut-food-price-survey/2013-to-2018/nunavut-food-prices-2013-2018.csv) also work without JavaScript. These historical shelf prices stay separate from the monthly Statistics Canada series, subsidy rates and revised March 2025 survey.

The Nunavut Bureau of Statistics lists package definitions, estimates and methods in the worksheet headers, notes and [survey report](https://www.gov.nu.ca/sites/default/files/documents/2026-08/2025_Nunavut_Food_Price_Survey_Report-Nunavummit_Kiglisiniartiit-Revised_.pdf). The dates below are the preparation dates printed in the source workbooks. All four media records show 7 November 2022 as their web update. We retrieved them on 18 December 2026.

| Workbook | Prepared | Observations kept |
| --- | --- | --- |
| [2013–14](https://www.gov.nu.ca/en/media/1950) | 2015-10-01 | Ten named communities and the territory for March 2013. The report describes an 11-community pilot, but only ten have columns here. |
| [2014–15](https://www.gov.nu.ca/en/media/1945) | 2015-10-01 | Full March 2014 coverage, including [Repulse Bay, now Naujaat](https://www.gov.nu.ca/en/communities/naujaat). |
| [2015–16](https://www.gov.nu.ca/en/media/1937) | 2016-07-21 | March 2015 and March 2016. |
| [2017–18](https://www.gov.nu.ca/en/media/1927) | 2018-09-20 | March 2017 and March 2018. The separate 2016–17 link was unavailable. Both years are covered by adjacent files. |

The importer checks matching years in overlapping workbooks and repeated territorial figures within regional sheets. Each of 156 area-year observations supplies a summary total and 24 package slots. The 3,900 CSV rows retain the original label, size, worksheet, cell, source record, workbook URL, digest and dates. We use 15 significant digits for numeric spreadsheet values before rounding half up to cents. Two 2018 zeroes remain blank, leaving 3,898 prices and totals. The summary total is preserved even where the detail sheet disagrees. For March 2017 the Qikiqtarjuaq summary lists $180.04 and the detail sheet lists $174.42. The [July 2017 bulletin](https://www.gov.nu.ca/sites/default/files/documents/2022-11/food_price_survey_-_comparison_of_24_select_food_items_statsupdate_2017_6.pdf) lists $170.01 for Nunavut. The later workbook lists $171.01 for that March. See the next section for 2018 exceptions.

Some prices were estimated and package sizes could be adjusted. Frozen pizza was listed per unit through 2016 and per unit over 799 g for 2017–18. The changing sample and package definitions limit comparisons. There is no interpolation or annual inflation calculation.

Download all four linked XLSX files with their original names and install openpyxl locally. Run `python3 scripts/import_nunavut_archive.py /path/to/workbook-directory`. The importer checks each file hash, column dates, item labels, place names, known discrepancies, coverage and the previous 2018 extract before it writes `data/nunavut-archive.json`. A source revision requires review. The weekly build uses only the committed data and Python standard library for these surveys.

**Copyright © Government of Nunavut**. The Government of Nunavut is the source for the Nunavut Food Price Survey figures. CoolCode presents these figures independently for non-commercial use. No affiliation or endorsement is implied. [Government of Nunavut reproduction terms](https://www.gov.nu.ca/en/copyright) apply to all survey editions, including their CSV and JSON extracts. Those terms specify no separate retention deadline. Commercial reproduction requires written permission.

### Nunavut in March 2018 and March 2025

[Compare all 25 communities](https://coolcode.ca/priceatlas/nunavut-food-price-survey/2018-and-2025/) or [check a dozen eggs](https://coolcode.ca/priceatlas/nunavut-food-price-survey/2018-and-2025/?item=eggs-large#places). The [September 2018 workbook](https://www.gov.nu.ca/en/media/1927) gives a territorial basket of $174.13. The revised March 2025 survey reports $197.95. Subtracting the former from the latter gives $23.82. The bureau identifies 2025 as a new baseline after changes in data validation and standardization. It did not publish the 2021 cycle. No intervening prices, inflation rate or annual changes are inferred.

Every area has a static page with 24 item rows, linked editions and a shared CSV. The directory lets you choose one package and compare it across communities. The comparison matches exact item names and reported sizes after trimming whitespace and removing source footnote markers. The 2018 tables use Cape Dorset for [Kinngait](https://www.gov.nu.ca/en/communities/kinngait), Hall Beach for [Sanirajak](https://www.gov.nu.ca/en/communities/sanirajak) and Baffin Average for the Qikiqtaaluk regional average. Missing prices and their differences stay blank in the CSV. All dollar gaps subtract March 2018 from March 2025 using the displayed cents.

The tool uses the summary sheets throughout and flags discrepancies beside affected comparisons and in the CSV.

- The July 2018 bulletin gave $170.01 territory-wide. The September workbook gives $174.13. Its Kitikmeot summary gives $181.15 while its regional detail shows $179.61.
- The 2018 Qikiqtaaluk sheet has zeroes in J13 (Iqaluit baked beans) and F23 (Sanirajak bananas). Both count as unavailable, leaving 598 community package pairs. Kivalliq D14 and F12 contain decimal-comma text, read as $3.37 and $5.14. The Arviat and Baker Lake totals differ from the sum of the package rows.
- In the revised 2025 workbook, the five Kitikmeot community totals on the summary sheet (B27:B31) differ from the regional sheet (C30:G30). The comparison displays both and uses the summary values for its gaps.

Rebuild the earlier edition locally with openpyxl by running `python3 scripts/import_nunavut_2018.py /path/to/2018-workbook.xlsx`. It reads only the Mar-2018 columns, checks the repeated territorial values and records the workbook SHA-256 in `data/nunavut-2018.json`. Rerun the tests before accepting any source revision.

The weekly build reads the committed reference editions, including the 2025 data in `data/nunavut-2025.json`. Rebuild that file independently, for a reviewed revision, by downloading the revised 24-item workbook linked in the explorer, installing openpyxl in a development environment, and running `python3 scripts/import_nunavut.py /path/to/workbook.xlsx`. The import records the SHA-256 digest. No additional dependency or live territorial fetch runs in the existing weekly build. A later cycle needs its own dated route and reviewed workbook mapping. The monthly Statistics Canada check date does not describe a new Nunavut survey.

## Customize the grocery comparison

Edit the quick choices in `web/market.mjs` and the starter lists in `web/market-list.mjs`. Use exact package names from the snapshot. A starter appears only when every named package exists in that edition. The shopper can still see missing prices for individual areas or months. The illustration and the OFL-licensed DM Sans and Bricolage Grotesque fonts are served from this project.

## Build

```sh
python3 -m unittest discover -s tests -v
node --test tests/*.test.mjs
python3 scripts/build.py
python3 -m http.server 8080 --directory dist
```

The Python 3.11+ build uses only the standard library and validates the source schema, dates, units and expected coverage before publishing the snapshot. Use `--input FILE` to build from a previously downloaded source ZIP or the original StatCan table CSV. Historical imports keep their original date/product coverage and can omit newer areas; absent areas are shown as unavailable. A normal scheduled download requires all thirteen currently published national/provincial/city areas and fails if an unreviewed geography or incompatible unit appears. Failed collection does not publish a replacement site. Local CSS, modules and snapshot requests share a content version so an updated page cannot reuse an incompatible cached module or dataset. The generated site uses relative paths for the CoolCode GitHub Pages subdirectory.

Each StatCan vector must identify a single product and area, and scheduled downloads require a national identifier for every product. A series may start later than others. From its first month through the end of the table, a missing row stops the build for review. An explicit unpublished or suppressed row still shows as unavailable.

The build independently reads the original price CSV a second time and checks every vector, product, place, month and price against a JSON round trip. The `integrity` field records the CSV SHA-256, latest month, series count, source rows, prices and unavailable rows. The source section shows these counts. After three calendar months the main chart also shows a reminder of the latest available period.

For scheduled downloads, `data/price-reference.json` pins the reviewed history through its stated month. Its canonical digest uses sorted vector, month, geography, label, status and cent values. New months and row reordering are allowed. A history change or rollback stops publication. To investigate, keep the current reference, save the provider ZIP and build locally with `python3 scripts/build.py --input /path/to/archive.zip`. This offline path allows older editions and skips the history pin. Run `python3 scripts/price_audit.py /path/to/archive.zip` against that same build to print the counts and a candidate reference. Compare the affected series and months against the last good snapshot and Statistics Canada’s revision notes. Only after confirming the revisions, update the reference with the reviewed digest and run the standard build and tests. Never copy the candidate automatically.

Browser checks run after the real data build in the Pages workflow. Locally, install `tests/browser-requirements.txt`, then run `CHROMIUM_PATH=/path/to/chrome python3 tests/browser_smoke.py` (or install Playwright’s Chromium). The checks cover all areas, northern missing data, shared-month indexes, basket totals, CSV downloads, shareable filters and the mobile layout.

Adapted from Statistics Canada, [Table 18-10-0245-01, Monthly average retail prices for selected products](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810024501), latest reference periods shown in the tool. This does not constitute an endorsement by Statistics Canada of this product. [Statistics Canada Open Licence](https://www.statcan.gc.ca/en/terms-conditions/open-licence).

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [pages.yml](.github/workflows/pages.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/priceatlas/actions) with the published timestamps in the [target list](https://github.com/jsdyer/jsdyer.github.io/blob/main/services/refresh-watchdog/targets.json).
<!-- /schedule-reliability -->

The Grocery Watch basket guide lists factual product types and reference quantities checked against the GroceryPulse example basket on December 9, 2026. It contains no store prices. Review the list, date, counts and search checks in web/grocery-watch/index.html and tests/browser_smoke.py if the source changes. Earlier baskets may differ.


## Minutes of work

The [opening comparison](https://coolcode.ca/priceatlas/work-time/) uses the Canadian prices of 4 L of milk, a dozen eggs, 454 g of butter and 675 g of white bread in October 2022 and October 2026. The basket rose from $19.84 to $21.09. The median hourly wage rose from $27.88 to $32.00. At those rates the same groceries took 42.7 minutes and 39.5 minutes to earn, respectively. Changing the measure updates the chart and its share link. The worked example applies only to a fresh visit. A receipt or price-chart link keeps its own months and items.

[Compare a Canadian basket](https://coolcode.ca/priceatlas/work-time/?area=CA&a=2018-10&b=2026-10) or open the link beside the main price chart for its selected product, first area and date range. From Receipt time machine, use Minutes of work to carry the complete basket, quantities, both places and selected months. Without a starting date the comparison opens a year before the receipt month, or at the earliest available month. The second area returns with the receipt. The Canadian Price Atlas link restores the shopping list, quantities, dates and comparison areas. Invalid or partial lists are rejected together. Try [two cartons of eggs and a loaf in Ontario and BC](https://coolcode.ca/priceatlas/receipt-time-machine/?left=ON&right=BC&month=2020-06&basket=v1353834290:2,v1353834326:1). All published packages can be added. The comparison divides the sum of the same packages in cents by gross hourly pay in dollars and multiplies by 0.6. Missing prices or pay leave a gap. No tax, benefit or household adjustment is implied.

Adapted from Statistics Canada [table 14-10-0063-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410006301), unadjusted monthly median and average hourly rates, all industries, total gender, full- and part-time employees 15+. A change in employment mix can affect either measure. Whitehorse and Yellowknife show national wages with a visible note. Wages entered by a visitor stay in the tab. Only the basket, place, dates and published wage type travel in the link. No endorsement by Statistics Canada is implied.

Each regular build requests all 22 wage vectors together via the public Statistics Canada WDS method getDataFromVectorsAndLatestNPeriods. It retries a network or server error once. Each vector must appear once and cover the same 160 consecutive source months. The check includes months with suppressed values and excludes those values from pay calculations. If the refresh fails, the build compares the published hourly.json with the bundled copy and keeps the newer verified edition after checking dates, vectors, rates and coverage. The page labels the saved copy and keeps its original check date. If neither source can be verified, publication stops. Offline builds use data/hourly.json. Run python3 scripts/wages.py to update that local copy, check its diff, and commit it. Edit the geography and vector mapping in scripts/wages.py only after checking coordinates against the source. Extend the 160-month window there if price histories outgrow it. To publish run the existing Pages workflow or push to main.
