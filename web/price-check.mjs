import {get, setOptions, subtractMonths} from './series.mjs';
import {packageSize, reference, compareOffer, transfer} from './flyer.mjs';
import {dateLabel, priceWindow, showHistory} from './price-history.mjs';

const select=get('check-area'), size=get('check-size'), price=get('check-price'), unit=get('check-unit');
const panel=get('price-check'), result=get('check-result'), example=get('check-example');
let previousProduct, previousAreas;
const units={g:['g','kg','lb'],mL:['mL','L'],each:['each']};

export function renderPriceCheck(data, product, areas, end) {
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
  const base=packageSize(product);
  const action=get('check-transfer');
  action.hidden=true;
  get('check-fields').hidden=!base;
  example.hidden=!base || product.name!=='Block cheese, 500 grams';
  if (!base) {
    result.replaceChildren('This product has no supported package conversion. Choose another product above.');
    previousProduct=null;
    return;
  }
  if (product.id!==previousProduct) {
    price.value='';
    size.value=base.quantity;
    const countName=product.name==='Tea (20 bags)'?'tea bags':product.name.endsWith(' dozen')?'eggs':'items';
    setOptions(unit,units[base.unit].map(value=>[value,value==='each'?countName:value]),base.unit);
    previousProduct=product.id;
  }
  function update() {
    const history=priceWindow(data.months,product.regions[select.value],end);
    const draft={quantity:size.value,unit:unit.value,price:price.value};
    showHistory(result,history,base,draft);
    const ref=reference(product,data.groups[select.value],end,history.at(-1)[1]);
    const offer=ref && compareOffer(ref.base,draft).offer;
    get('check-error').textContent='';
    action.hidden=!offer;
    get('check-send').onclick=offer ? ()=>{
      get('check-error').textContent=transfer(ref,offer) || '';
    } : null;
  }
  get('check-fields').oninput=update;
  example.onclick=()=>{
    size.value='400';
    unit.value='g';
    price.value='5.89';
    update();
    price.focus();
  };
  update();
}
