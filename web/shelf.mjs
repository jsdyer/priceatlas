// Scale exact decimal quantities before rounding to cents. A pound is 453.59237 g.
const panel = document.querySelector('#shelf');
const size = document.querySelector('#size');
const unit = document.querySelector('#size-unit');
const price = document.querySelector('#shelf-price');
const result = document.querySelector('#shelf-result');
const cents = new Intl.NumberFormat('en-CA', {style:'currency',currency:'CAD'});
const money = n => cents.format(Number(n)/100);
function decimal(value) {
  const [whole,part=''] = value.split('.');
  return [BigInt(whole+part), 10n ** BigInt(part.length)];
}
function rounded(n,d) { return (2n*n+d)/(2n*d); }
function compare() {
  if (!/^\d*\.?\d{0,5}$/.test(size.value) || !(size.valueAsNumber>0)) {
    result.textContent='Enter a positive package size with up to five decimal places.';
    return;
  }
  const [n,d]=decimal(size.value), [factor,scale]=decimal(unit.value);
  const quantity=n*factor, divisor=d*scale;
  if (unit.options[0].text==='eggs' && quantity%divisor!==0n) {
    result.textContent='Enter a quantity that gives whole eggs.';
    return;
  }
  const [pack,precision]=decimal(panel.dataset.package);
  const [avg,den]=decimal(panel.dataset.price);
  const benchmark=rounded(100n*avg*quantity*precision,den*divisor*pack);
  if (benchmark>BigInt(Number.MAX_SAFE_INTEGER)) {
    result.textContent='Try a smaller package size.';
    return;
  }
  const answer=money(benchmark)+' for this size at the published unit rate.';
  if (!price.value && !price.validity.badInput) {
    result.textContent=answer;
    return;
  }
  if (!/^\d*\.?\d{0,2}$/.test(price.value) || !(price.valueAsNumber>=0)) {
    result.textContent='Enter a store total of zero or more with up to two decimal places.';
    return;
  }
  const [cost,scaleCost]=decimal(price.value);
  const difference=rounded(100n*cost,scaleCost)-benchmark;
  const normalized=rounded(100n*cost*pack*divisor,scaleCost*precision*quantity);
  if (normalized>BigInt(Number.MAX_SAFE_INTEGER) || difference>BigInt(Number.MAX_SAFE_INTEGER)) {
    result.textContent='Try a smaller price.';
    return;
  }
  const relative=difference===0n ? 'the same to the cent' :
    money(difference<0n ? -difference : difference)+(difference<0n ? ' below that amount' : ' above that amount');
  result.textContent=answer+' Your price is '+relative+', equivalent to '+money(normalized)+' '+panel.dataset.basis+'.';
}
panel.addEventListener('input',compare);
compare();
document.querySelector('#shelf-static').hidden=true;
panel.hidden=false;
