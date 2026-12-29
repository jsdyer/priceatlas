import {compareOffer, explain, money, transfer} from './flyer.mjs';
import {priceWindow, showHistory} from './price-history.mjs';
const historyPanel = document.querySelector('#shelf-history');
const pairs = JSON.parse(historyPanel?.dataset.history || '[]');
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
const history = priceWindow(pairs.map(pair=>pair[0]),pairs.map(pair=>pair[1]),month);
const presets = panel.querySelectorAll('[data-size]');
for (const button of presets) {
  button.addEventListener('click', () => {
    size.value = button.dataset.size;
    unit.value = button.dataset.unit;
    compare();
  });
}
function compare() {
  for (const button of presets) {
    const active = Number(size.value) === Number(button.dataset.size) && unit.value === button.dataset.unit;
    button.setAttribute('aria-pressed', String(active));
  }
  let quantity = size.value;
  let selected = unit.selectedOptions[0].text;
  if (base.unit==='each') {
    selected = 'each';
    if (/^\d{0,10}(?:\.\d{1,5})?$/.test(quantity) && Number(quantity)>0) {
      quantity = String(Number(quantity)*Number(unit.value));
      if (!Number.isInteger(Number(quantity))) {
        historyPanel?.replaceChildren();
        result.textContent='Enter a quantity that gives whole eggs.';
        send.disabled=true;
        return;
      }
    }
  }
  const draft={quantity,unit:selected,price:price.validity.badInput ? '?' : price.value};
  const answer = compareOffer(base,draft);
  if (historyPanel) {
    if (answer.error) historyPanel.replaceChildren();
    else showHistory(historyPanel,history,base,draft,true);
  }
  result.textContent = answer.error || answer.offer
    ? explain(answer, panel.dataset.basis)
    : 'Average for this size · ' + money(answer.benchmark);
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
