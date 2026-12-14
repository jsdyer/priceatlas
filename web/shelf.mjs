import {compareOffer, explain, transfer} from './flyer.mjs';
const panel = document.querySelector('#shelf');
const size = document.querySelector('#size');
const unit = document.querySelector('#size-unit');
const price = document.querySelector('#shelf-price');
const result = document.querySelector('#shelf-result');
const send = document.querySelector('#shelf-send');
const {product,area,month} = panel.dataset;
const base = {
  quantity:String(Number(panel.dataset.package)), price:Number(panel.dataset.price).toFixed(2),
  unit:({eggs:'each', L:'mL', g:'g'})[unit.options[0].text]
};
const ref = {product,area,month,base};
function compare() {
  let quantity = size.value;
  let selected = unit.selectedOptions[0].text;
  if (base.unit==='each') {
    selected = 'each';
    if (/^\d{0,10}(?:\.\d{1,5})?$/.test(quantity) && Number(quantity)>0) {
      quantity = String(Number(quantity)*Number(unit.value));
      if (!Number.isInteger(Number(quantity))) {
        result.textContent='Enter a quantity that gives whole eggs.';
        send.disabled=true;
        return;
      }
    }
  }
  const answer = compareOffer(base,{quantity,unit:selected,price:price.validity.badInput ? '?' : price.value});
  result.textContent = explain(answer,panel.dataset.basis);
  send.disabled = !answer.offer;
  return answer.offer;
}
panel.addEventListener('input',compare);
send.addEventListener('click',()=>{
  const offer = compare();
  if (offer) result.textContent=transfer(ref,offer) || result.textContent;
});
document.querySelector('#shelf-average').addEventListener('click',()=>{
  result.textContent=transfer(ref) || result.textContent;
});
compare();
document.querySelector('#shelf-static').hidden=true;
panel.hidden=false;
