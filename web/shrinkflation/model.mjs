// Exact fixed-point arithmetic. Both receipts end up in the same dimension,
// measured in billionths of a gram, mL or item, with six quantity decimals.
const units = {
  g:['mass',1000000000n], kg:['mass',1000000000000n], lb:['mass',453592370000n],
  oz:['mass',28349523125n], mL:['volume',1000000000n], L:['volume',1000000000000n],
  count:['count',1000000000n]
};
const monthOK = m => /^\d{4}-(0[1-9]|1[012])$/.test(m);
const round = (a,b) => (2n*a+b)/(2n*b);
const percent = (a,b) => b===0n ? null : Number(a-b)/Number(b)*100;
function fixed(s,n) {
  const [whole,fraction=''] = s.split('.');
  return BigInt(whole+fraction.padEnd(n,'0'));
}
export const dimension = unit => Object.hasOwn(units,unit) ? units[unit][0] : null;
export function readPack(raw) {
  const {quantity,unit,paid,packs,month,barcode} = raw;
  if (!dimension(unit)) throw Error('Choose a unit.');
  if (!/^\d{0,8}(?:\.\d{1,6})?$/.test(quantity) || !Number(quantity) || Number(quantity)>1e7)
    throw Error('Use a positive size up to 10 million with at most six decimal places.');
  if (unit==='count' && !Number.isInteger(Number(quantity))) throw Error('Enter a whole item count.');
  if (!/^\d{1,6}$/.test(packs) || !Number(packs) || Number(packs)>100000) throw Error('Use 1 to 100,000 packs.');
  if (!/^\d{0,8}(?:\.\d{1,2})?$/.test(paid) || paid==='' || Number(paid)>1e7)
    throw Error('Enter the total paid in CAD, with up to two decimals.');
  if (month && !monthOK(month)) throw Error('Choose a valid month.');
  if (typeof barcode!=='string' || barcode.length>40) throw Error('Check the barcode.');
  const size=fixed(quantity,6)*units[unit][1];
  const cash=fixed(paid,2), count=BigInt(packs);
  const per=dimension(unit)==='count'?1n:100n;
  const u=cash*per*1000000000000000n, d=size*count;
  if (u>BigInt(Number.MAX_SAFE_INTEGER)*d) throw Error('Check the price and size.');
  return {cash,count,size,month,unit,code:barcode.trim(),each:round(cash,count),
          perUnit:Number(u)/Number(d)/100,kind:dimension(unit)};
}
export function differentCodes(a,b) {
  // Never infer two different codes refer to the same variant.
  return a.barcode.trim()!==b.barcode.trim();
}
export function compare(a,b,confirmed=false) {
  const x=readPack(a), y=readPack(b);
  if (x.kind!==y.kind) throw Error('Compare two weights, two volumes or two item counts.');
  if (x.month && y.month && x.month>y.month) throw Error('The earlier receipt must come first.');
  if (differentCodes(a,b) && !confirmed) throw Error('The barcodes differ or one is missing. Confirm that the two products are equivalent.');
  const normalized = round(y.cash*x.size, y.count*y.size);
  if (normalized>BigInt(Number.MAX_SAFE_INTEGER)) throw Error('Check both package sizes.');
  const sizeChange=percent(y.size,x.size);
  const unitChange=percent(y.cash*x.size*x.count,x.cash*y.size*y.count);
  const change=normalized-x.each;
  // Round the three comparable prices once. Subtracting those rounded anchors
  // makes the displayed contributions add up to the cent, including multi-buys.
  return {x,y,normalized,priceEffect:y.each-x.each,sizeEffect:normalized-y.each,change,
          sizeChange,unitChange,basis:{mass:'100 g',volume:'100 mL',count:'item'}[x.kind]};
}

export function benchmark(data,product,area,a,b,kind,pack) {
  if(!product) throw Error('Choose the closest matching product for a public comparison.');
  if (!pack || dimension(pack.unit)!==kind) throw Error('Choose a category measured in the same units as your receipts.');
  if (!a || !b) throw Error('Set both receipt months to compare the same period.');
  if (a===b) throw Error('Both receipts are in the same month. A monthly average cannot show changes within that month.');
  const series=product.regions[area], vector=product.vectors[area];
  if (!/^v\d+$/.test(vector) || !Array.isArray(series) || series.length!==data.months.length)
    throw Error('No matching published series for this area and product.');
  const first=data.months.indexOf(a),last=data.months.indexOf(b);
  if (first<0 || last<0 || last<=first)
    throw Error('These months are outside the published range or out of order. No substitute dates used.');
  const months=data.months.slice(first,last+1);
  const values=series.slice(first,last+1);
  const valid=v=>Number.isFinite(v)&&v>0;
  if(!valid(values[0]) || !valid(values.at(-1))) throw Error('A price is missing at one or both endpoints. No substitute dates used.');
  if (!values.every(v=>v===null || valid(v))) throw Error('Check the published series before comparing.');
  return {months,values,vector,change:100*(values.at(-1)/values[0]-1)};
}

export const transferKey='coolcode:priceatlas:receipt-pair:v1';
function receipt(raw) {
  const allowed=['before-tax','after-tax'];
  if (!raw || typeof raw.family!=='string' || raw.family.length>120 || !raw.family.trim() ||
      typeof raw.date!=='string' || !/^\d{4}-\d\d-\d\d$/.test(raw.date) ||
      !Number.isFinite(Date.parse(raw.date)) || new Date(raw.date).toISOString().slice(0,10)!==raw.date ||
      !allowed.includes(raw.basis) || !raw.confirmed || raw.confirmed!==true ||
      ![raw.quantity,raw.paid,raw.packs].every(Number.isFinite))
    throw Error('Check the dates, amounts and confirmation in this history.');
  const r={family:raw.family.trim(),date:raw.date,basis:raw.basis,barcode:raw.barcode??'',
    month:raw.date.slice(0,7),unit:raw.unit,quantity:String(raw.quantity),packs:String(raw.packs),paid:String(raw.paid)};
  readPack(r);
  return r;
}
export function importHistory(data) {
  if (data?.schema!=='coolcode-receipt-history-v1'||data.currency!=='CAD'||
      !Array.isArray(data.records)||data.records.length<2||data.records.length>5000)
    throw Error('Use an exported CAD receipt history with 2 to 5,000 purchases.');
  return data.records.map(receipt).sort((a,b)=>a.date.localeCompare(b.date));
}
export function pair(a,b) {
  if (!a || !b || a.date>=b.date || a.family.toLowerCase()!==b.family.toLowerCase() ||
      a.basis!==b.basis || dimension(a.unit)!==dimension(b.unit))
    throw Error('Choose different dates in order, with the same product group, units and tax basis.');
  return [a,b];
}
export function readTransfer(data,now=Date.now()) {
  if (!Number.isSafeInteger(data?.created)||data.created>now||data.created<now-120000||data.records?.length!==2)
    throw Error('The one-time comparison expired. Open it again from your receipt history.');
  return pair(...importHistory(data));
}
