import {factors,packageSize} from '../flyer.mjs';

// Carry fixed-point quantities through the final ceiling. In particular 0.3 kg
// divided by 100 g must never require a fourth pack.
const scale=100000n;
const base=scale*factors.g;
const ceiling=(n,d)=>(n+d-1n)/d;
const countDecimal=n=>String(n/scale)+(n%scale?'.'+String(n%scale).padStart(5,'0').replace(/0+$/,''):'');
const fixed=(raw,places)=>{
  const [whole,frac='']=raw.split('.');
  return BigInt(whole+frac.padEnd(places,'0'));
};
const decimal=s=>s.trim().replace(',','.');
export function family(unit){
  if(['g','kg','lb'].includes(unit))return 'mass';
  if(['mL','L'].includes(unit))return 'volume';
  if(unit==='each')return 'count';
  throw Error('Choose a weight, volume or item count.');
}
function size(value,unit){
  const quantity=decimal(value);
  if(!/^\d{0,6}(?:\.\d{1,5})?$/.test(quantity)||Number(quantity)<=0)
    throw Error('Enter an amount above zero, up to six digits and five decimal places.');
  if(family(unit)==='count'&&!Number.isInteger(Number(quantity)))throw Error('Use whole numbers for items.');
  return fixed(quantity,5);
}
function readDeal(row,kind){
  const {unit,packs}=row, price=decimal(row.price);
  if(family(unit)!==kind)throw Error('Match the units to the amount you need.');
  if(!/^[1-9]\d{0,2}$/.test(packs))throw Error('Enter 1 to 999 whole packs in this offer.');
  if(!/^\d{0,5}(?:\.\d{1,2})?$/.test(price)||Number(price)<=0)
    throw Error('Enter the total price above zero, with up to two decimal places.');
  const amount=size(row.size,unit)*BigInt(packs);
  return {unit,packs:BigInt(packs),price:fixed(price,2),amount:amount*factors[unit],
    bundle:{quantity:countDecimal(amount),unit,price:price.replace(/^\./,'0.')}};
}

export function quote(goal,offers) {
  const kind=family(goal.unit);
  const target=size(goal.need,goal.unit)*factors[goal.unit];
  const limit=goal.limit.trim()?size(goal.limit,goal.unit)*factors[goal.unit]:null;
  if(limit!==null&&limit<target)throw Error('The amount you can use must cover what you need.');
  const basis=kind==='count'?1n:100n;
  const rows=offers.map((raw,i)=>{
    try{
      const offer=readDeal(raw,kind);
      const groups=ceiling(target,offer.amount);
      const amount=groups*offer.amount;
      const cost=groups*offer.price;
      if(groups>1000000n||cost>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Check the size and unit. Too many bundles are needed.');
      const unused=limit!==null&&amount>limit?amount-limit:0n;
      const unitPrice=Number(offer.price*basis*base)/Number(offer.amount)/100;
      const usableRate=Number(cost*basis*base)/Number(amount-unused)/100;
      return {...offer,cost,groups,totalPacks:groups*offer.packs,quantity:amount,extra:amount-target,unused,unitPrice,usableRate};
    }catch(e){throw Error('Offer '+(i===0?'A':'B')+' · '+e.message)}
  });
  const [a,b]=rows;
  const winner=(x,y)=>x===y?'Tie':x<y?'A':'B';
  return {rows,kind,basis,unit:goal.unit,cheapest:winner(a.cost,b.cost),rate:winner(a.price*b.amount,b.price*a.amount),
    usable:winner(a.cost*(b.quantity-b.unused),b.cost*(a.quantity-a.unused)),
    gap:a.cost>b.cost?a.cost-b.cost:b.cost-a.cost};
}

export function displayAmount(amount,unit){
  const v=Number(amount)/Number(scale*factors[unit]);
  const digits=unit==='each'?0:5;
  const n=v>0&&v<0.00001?'<0.00001':v.toLocaleString('en-CA',{maximumFractionDigits:digits});
  return n+' '+(unit==='each'?(v===1?'item':'items'):unit);
}

export function compatible(product,kind){
  const pack=packageSize(product);
  return Boolean(pack&&family(pack.unit)===kind);
}

// Only extract a single unambiguous size and price. No amount from an older
// scan is retained when the new one cannot be read.
export function parseClipping(text){
  const s=text.slice(0,5000).replace(/(\d),(?=\d)/g,'$1.');
  const amounts=Array.from(s.matchAll(/(?:^|[^\d.])(\d+(?:\.\d{1,5})?)\s*(kg|g|lb[s]?|ml|l|items?|count|ct|eggs?|(?:œ|oe)ufs?)\b/gi));
  const prices=Array.from(s.matchAll(/\$\s*(\d+(?:\.\d{1,2})?)(?![\d.])|\b(\d+(?:\.\d{1,2})?)\s*\$(?!\d)|\b(\d{1,3})\s*¢/g));
  const bundle=s.match(/(?:^|[^\d.])(\d{1,3})\s*(?:(?:for|pour)\s*\$?|\/\s*\$)\s*\d/iu);
  const multi=s.match(/\b(\d{1,3})\s*[x×]\s*\d+(?:\.\d+)?\s*(?:kg|g|lbs?|mL|L)\b/i);
  const unit={kg:'kg',g:'g',lb:'lb',lbs:'lb',ml:'mL',l:'L',count:'each',item:'each',items:'each',ct:'each',egg:'each',eggs:'each',oeufs:'each',oeuf:'each',œuf:'each',œufs:'each'};
  const amount=amounts.length===1?amounts[0]:null;
  const loose=/(?:per|\/)\s*(?:kg|lb|100\s*g)\b/i.test(s);
  const price=prices.length===1&&!loose?prices[0]:null;
  const warnings=[];
  if(/member|membre|card|loyalty|points|coupon|app\b|digital|optimum|scène|scene/i.test(s))warnings.push('Are you eligible for this loyalty, app or coupon price?');
  if(/limit|minimum|when you buy|must buy|à l.achat|\bor\s*\$|buy .*get|bogo|free|gratuit/i.test(s))warnings.push('Does a limit, minimum or free pack change what you pay?');
  if(loose)warnings.push('A weight rate may refer to loose goods. Use actual fixed packs only.');
  if(multi&&bundle)warnings.push('Both a multipack and a multi-buy appear. Count all individual packs.');
  if(!price||!amount)warnings.push('Check the printed terms and complete any missing fields.');
  return {price:price?(price[1]||price[2]||(Number(price[3])/100).toFixed(2)):'',
    packs:multi&&bundle?'':bundle?.[1]||multi?.[1]||'1',
    size:amount?.[1]||'',unit:amount?unit[amount[2].toLowerCase()]:'',warnings};
}
