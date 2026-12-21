import {element, get, setOptions, subtractMonths} from './series.mjs';
import {packPrices} from './choices.mjs';
import {packageSize, reference, compareOffer, transfer, money} from './flyer.mjs';
import {dateLabel, priceWindow, showHistory} from './price-history.mjs';

const select=get('check-area'), size=get('check-size'), price=get('check-price'), unit=get('check-unit');
const panel=get('price-check'), result=get('check-result'), example=get('check-example');
let previousProduct, previousAreas;
const units={g:['g','kg','lb'],mL:['mL','L'],each:['each']};

function otherSizes(data, product, end, choose) {
  const rows=packPrices(data.products,product,select.value,data.months.indexOf(end));
  const panel=get('size-panel');
  const sample=data.products.find(p=>p.name==='Milk, 1 litre');
  const demo=get('try-milk');
  panel.hidden=rows.length<2;
  demo.hidden=!panel.hidden || !sample;
  demo.onclick=()=>choose(sample.id);
  const jump=get('jump-packs');
  jump.textContent=panel.hidden?'Check a shelf price':'Compare pack sizes';
  jump.href=panel.hidden?'#price-check':'#size-panel';
  if(panel.hidden)return;
  const unit=rows[0].unit;
  const name=product.name.split(',')[0].toLowerCase();
  get('size-title').textContent='How much '+(name==='milk'?'does ':'do ')+name+' cost per '+(unit==='L'?'litre':'kilogram')+'?';
  get('size-label').textContent=data.groups[select.value]+' · '+dateLabel(end);
  get('size-options').replaceChildren(...rows.map(row=>{
    const button=element('button');
    button.type='button';
    button.setAttribute('aria-pressed',String(row.id===product.id));
    button.append(element('span',row.label),element('strong',row.rate===undefined?'No price':money(row.rate)+' / '+unit));
    if(row.rate!==undefined) button.append(element('small',money(Math.round(row.price*100))+(row.label.startsWith('Loose')?' for 1 kg':' per pack')));
    if (row.lowest) button.append(element('b','Lowest unit price'));
    button.onclick=()=>choose(row.id);
    return button;
  }));
}

export function renderPriceCheck(data, product, areas, end, choose) {
  panel.hidden=get('check-link').hidden=!product || !end;
  if (panel.hidden) return;
  get('check-name').textContent=product.name;
  get('check-period').textContent=dateLabel(subtractMonths(end,11))+' to '+dateLabel(end);
  const available=Object.keys(data.groups).filter(code=>data.coverage[code].status==='published');
  const areaKey=areas.join(',');
  if (areaKey!==previousAreas) {
    const preferred=areas.filter(code=>code!=='CA');
    setOptions(select,available.map(code=>[code,data.groups[code]]),preferred.length===1?preferred[0]:areas[0]);
    previousAreas=areaKey;
  }
  const linkReceipts=()=>{
    get('shrink-shelf').href='./shrinkflation/?'+new URLSearchParams({product:product.id,area:select.value});
    get('flyer-shelf').href='./flyer-deals/?'+new URLSearchParams({product:product.id,area:select.value,through:end});
  };
  linkReceipts();
  otherSizes(data,product,end,choose);
  const base=packageSize(product);
  const action=get('check-transfer');
  action.hidden=get('market-actions').hidden=true;
  get('check-fields').hidden=!base;
  example.hidden=!base || product.name!=='Block cheese, 500 grams';
  if (!base) {
    result.replaceChildren('This product has no supported package conversion. Choose another product above.');
    previousProduct=null;
    return;
  }
  if (product.id!==previousProduct) {
    price.value='';
    // Start with the published shopping unit (4 L instead of 4000 mL).
    const wholeUnit=product.unit?.quantity>=1;
    size.value=wholeUnit?String(product.unit.quantity):base.quantity;
    const countName=product.name==='Tea (20 bags)'?'tea bags':product.name.endsWith(' dozen')?'eggs':'items';
    setOptions(unit,units[base.unit].map(value=>[value,value==='each'?countName:value]),wholeUnit?product.unit.unit:base.unit);
    previousProduct=product.id;
  }
  function update() {
    const history=priceWindow(data.months,product.regions[select.value],end);
    const draft={quantity:size.value,unit:unit.value,price:price.value};
    showHistory(result,history,base,draft,false,product.name);
    const ref=reference(product,data.groups[select.value],end,history.at(-1)[1]);
    const offer=ref && compareOffer(ref.base,draft).offer;
    get('check-error').textContent='';
    get('average-error').textContent='';
    get('market-actions').hidden=!ref || !!offer;
    get('send-average').onclick=ref?()=>{get('average-error').textContent=transfer(ref)||'';}:null;
    action.hidden=!offer;
    get('check-send').onclick=offer ? ()=>{
      get('check-error').textContent=transfer(ref,offer) || '';
    } : null;
  }
  get('check-fields').oninput=update;
  select.onchange=()=>{linkReceipts();otherSizes(data,product,end,choose);update();};
  example.onclick=()=>{
    size.value='400';
    unit.value='g';
    price.value='5.89';
    update();
    price.focus();
  };
  update();
}
