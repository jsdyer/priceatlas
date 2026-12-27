import {get as $,element as el} from '../series.mjs';
import {money,packageSize} from '../flyer.mjs';
import {dimension,readPack,compare,differentCodes,benchmark,transferKey,importHistory,pair,readTransfer} from './model.mjs';

const fields=['paid','packs','quantity','unit','month','barcode'];
const format=(n,decimals=1)=>n.toLocaleString('en-CA',{maximumFractionDigits:decimals});
const pct=n=>Math.abs(n)>0 && Math.abs(n)<0.05 ? 'under 0.05%' : format(Math.abs(n))+'%';
const sign=n=>n<0?'−':n>0?'+':'';
const dollars=n=>sign(n)+money(n<0?-n:n);
const unitCost=n=>n.toLocaleString('en-CA',{style:'currency',currency:'CAD',maximumFractionDigits:n>0&&n<0.01?8:4});
const rateName=kind=>({mass:'100 g',volume:'100 mL',count:'item'})[kind];
const read=id=>Object.fromEntries(fields.map(k=>[k,$(id+'-'+k).value.trim()]));
const inputSize=r=>r.quantity+' '+(r.unit==='count'?'items':r.unit);
let data, imported=[], requestSerial=0, active, source, lastKind, desired;
const query=new URLSearchParams(location.search);
for(const [id,label] of [['a','Earlier receipt'],['b','Later receipt']]){
  const field=$('ticket').content.firstElementChild.cloneNode(true);
  field.querySelector('legend').textContent=label;
  for(const node of field.querySelectorAll('[data-key]')) node.id=id+'-'+node.dataset.key;
  $('receipts').append(field);
}

function set(id,values) {
  for(const field of fields) $(id+'-'+field).value=values[field]??({unit:'g',packs:'1'}[field]||'');
}

function load(a,b,label,product='',area='CA') {
  set('a',a);set('b',b);
  // Lead with the worked example. For a blank form the answer belongs
  // below the inputs so entering the last number keeps focus in place.
  (a.paid && b.paid ? $('preview') : $('analysis')).prepend($('answer'));
  source=label;
  $('state').textContent=label;
  $('confirm').checked=false;
  desired={product,area};
  lastKind='';
  if(data) $('area').value=Object.hasOwn(data.groups,area)&&data.coverage[area].status==='published'?area:'CA';
  draw();
}

function draw(){
  const a=read('a'),b=read('b');
  $('confirm-box').hidden=!differentCodes(a,b);
  let problem='';
  for (const [id,row,label] of [['a',a,'Earlier'],['b',b,'Later']]){
    const out=$(id+'-cost');
    try{
      const x=readPack(row);
      out.textContent=money(x.each)+' / pack · '+unitCost(x.perUnit)+' / '+rateName(x.kind);
    }catch(e){
      out.textContent=!row.paid&&!row.quantity?'Enter price and size':e.message;
      if(!problem && (row.paid||row.quantity)) problem=label+' receipt · '+e.message;
    }
  }
  active=null;
  $('analysis').hidden=$('answer').hidden=true;
  $('warning').textContent=problem;
  if(problem||!a.quantity||!b.quantity||!a.paid||!b.paid)return;
  try {active=compare(a,b,$('confirm').checked)}
  catch(e){$('warning').textContent=e.message;return}
  const {x,y,basis,unitChange:delta,priceEffect,sizeEffect,sizeChange,change,normalized}=active;
  $('analysis').hidden=$('answer').hidden=false;
  $('unit-basis').textContent='Cost per '+basis;
  $('headline').textContent=delta===null? (y.cash===0n?'Both packs were free':'Earlier pack was free'):
    delta===0?'Same unit price':pct(delta)+(delta>0?' more':' less');
  $('meaning').textContent=money(x.each)+' for '+inputSize(a)+' → '+money(y.each)+' for '+inputSize(b)+'. '+
    (sizeChange===0?'The size stayed the same.':'The pack is '+pct(sizeChange)+(sizeChange<0?' smaller.':' larger.'))+
    ' The new rate works out to '+money(normalized)+' for the old '+inputSize(a)+'.';
  $('bars').replaceChildren();
  const max=Math.max(x.perUnit,y.perUnit)||1;
  for(const [label,row] of [['Earlier',x],['Later',y]]){
    const wrap=el('div'), line=el('div'), meter=el('meter');
    wrap.className='bar';
    line.append(el('span',label),el('strong',unitCost(row.perUnit)));
    meter.max=max;meter.value=row.perUnit;meter.setAttribute('aria-hidden','true');
    wrap.append(line,meter);$('bars').append(wrap);
  }
  $('explain-title').textContent='For the same '+inputSize(a);
  $('breakdown').replaceChildren();
  for(const [title,amount,note] of [
    ['Price effect',priceEffect,money(x.each)+' → '+money(y.each)+' per pack'],
    ['Size effect',sizeEffect,inputSize(a)+' → '+inputSize(b)+' at the new pack price'],
    ['Total change',change,money(x.each)+' → '+money(normalized)+' for the original quantity']
  ]){
    const block=el('div');
    block.append(el('strong',title),el('b',dollars(amount)),el('span',note));
    $('breakdown').append(block);
  }
  $('calculation').textContent='At the new rate, '+inputSize(a)+' costs '+money(normalized)+
    '. That is the new pack price multiplied by the old size and divided by the new size, after converting units.';
  showBenchmark();
}

function publicSize(product) {
  const pack=packageSize(product);
  return pack?.unit==='each'?{...pack,unit:'count'}:pack;
}

function showBenchmark(){
  if(!active)return;
  if(!data){$('benchmark').textContent='Monthly comparisons are unavailable. Your calculation works independently.';return}
  const {x,y}=active;
  if(lastKind!==x.kind) {
    const products=data.products.filter(p=>dimension(publicSize(p)?.unit)===x.kind);
    $('product').replaceChildren(new Option('Choose a product',''),...products.map(p=>new Option(p.name,p.id)));
    if(products.some(p=>p.id===desired.product)) $('product').value=desired.product;
    lastKind=x.kind;
  }
  const product=data.products.find(p=>p.id===$('product').value), area=$('area').value;
  $('source').textContent='Published range '+data.months[0]+' through '+data.months.at(-1)+'. Missing months stay blank.';
  $('chart').hidden=!product;
  if(product) $('chart').href='../?'+new URLSearchParams({product:product.id,areas:area});
  $('plot').replaceChildren();
  try{
    const {months,values,vector,change}=benchmark(data,product,area,x.month,y.month,x.kind,product&&publicSize(product));
    const title=change===0?'No change in the monthly average':pct(change)+(change<0?' lower':' higher')+' on average';
    $('benchmark').replaceChildren(el('strong',data.groups[area]+' · '+title),document.createTextNode(
      product.name+' · '+months[0]+' '+unitCost(values[0])+' → '+months.at(-1)+' '+unitCost(values.at(-1))));
    const history=el('details'),list=el('ol');
    history.append(el('summary','View monthly prices · '+values.filter(Number.isFinite).length+' of '+months.length+' published'));
    months.forEach((m,i)=>list.append(el('li',m+' · '+(values[i]===null?'Missing':unitCost(values[i])))));
    history.append(list);$('plot').append(history);
    $('source').textContent='Statistics Canada vector '+vector+'. This describes the category in '+data.groups[area]+'. It cannot tell us whether an individual product changed size.';
  }catch(e){$('benchmark').textContent=e.message}
}

function example(){
  load({paid:'6.00',quantity:'500',month:'2025-10'},{paid:'6.40',quantity:'400',month:'2026-10'},
    'Example · Block cheese, fictional purchases','v1353834288','BC');
}
function fresh(){
  requestSerial++;
  imported=[];
  $('picker').hidden=true;
  $('import').value='';
  $('import-status').textContent='';
  $('pick-a').replaceChildren();$('pick-b').replaceChildren();
  $('history').open=false;
  // Also remove the prior private text from hidden panels.
  for(const key of ['meaning','headline','breakdown','bars','calculation','plot','benchmark','explain-title']) $(key).replaceChildren();
  load({}, {},'Your receipts');
}
function usePair(rows){
  const [a,b]=rows;
  load(a,b,a.family+' · '+a.date+' → '+b.date+' · '+(a.basis==='before-tax'?'before tax':'after tax'));
  $('history').open=false;
}
$('open-history').onclick=()=>{$('history').open=true;$('import').focus()};
$('import').onchange=async()=>{
  const file=$('import').files[0];
  if(!file)return;
  const serial=++requestSerial;
  imported=[];
  $('picker').hidden=true;
  $('pick-a').replaceChildren();$('pick-b').replaceChildren();
  $('import').value='';
  try{
    if(file.size>5000000) throw Error('Choose a receipt history under 5 MB.');
    const raw=await file.text();
    if(serial!==requestSerial)return;
    imported=importHistory(JSON.parse(raw));
    for(const id of ['pick-a','pick-b']){
      $(id).replaceChildren(...imported.map((d,i)=>new Option(d.date+' · '+d.family+' · '+inputSize(d)+' · $'+d.paid,i)));
    }
    $('pick-b').value=String(imported.length-1);
    $('picker').hidden=false;
    $('import-status').textContent=imported.length+' purchases loaded in memory. Choose two matching receipts.';
  }catch(e){
    $('import-status').textContent=e instanceof SyntaxError?'This file is not a receipt history.':e.message;
  }
};
$('use-pair').onclick=()=>{
  try{usePair(pair(imported[+$('pick-a').value],imported[+$('pick-b').value]))}
  catch(e){$('import-status').textContent=e.message}
};
$('clear').onclick=()=>{fresh();$('a-paid').focus()};
$('example').onclick=example;
$('product').onchange=()=>{desired.product=$('product').value;showBenchmark()};
$('area').onchange=showBenchmark;
$('receipts').oninput=e=>{
  if(e.target.dataset.key==='barcode')$('confirm').checked=false;
  if(source!=='Your receipts') $('state').textContent=source.startsWith('Example')?'Edited example · Start fresh to clear all fields':'Edited receipts';
  draw();
};
$('confirm').onchange=draw;
const transfer=location.hash==='#receipt-pair';
if(transfer){
  fresh();
  try{
    const raw=sessionStorage.getItem(transferKey);
    sessionStorage.removeItem(transferKey);
    usePair(readTransfer(JSON.parse(raw)));
  }catch{$('state').textContent='Couldn’t open this one-time comparison. Reopen it from your receipt history or use a JSON export.'}
  history.replaceState(null,'',location.pathname);
}else if(query.has('product')){
  load({}, {},'Your receipts',query.get('product'),query.get('area'));
}else example();

fetch('../snapshot.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(snapshot=>{
  if(!snapshot.months?.length || !snapshot.products?.length || !snapshot.coverage) throw Error();
  data=snapshot;
  const areas=Object.entries(data.groups).filter(([k])=>data.coverage[k].status==='published');
  $('area').replaceChildren(...areas.map(([k,v])=>new Option(v,k)));
  $('area').value=areas.some(([k])=>k===desired.area)?desired.area:'CA';
  $('area').disabled=$('product').disabled=false;
  const p=data.products.find(p=>p.id===desired.product);
  if (p && !active && source==='Your receipts' && !$('a-quantity').value && !$('b-quantity').value &&
      !$('a-paid').value && !$('b-paid').value){
    const pack=publicSize(p);
    if(pack) $('a-unit').value=$('b-unit').value=pack.unit;
    $('state').textContent='Your receipts · '+p.name+' · '+data.groups[$('area').value];
  }
  showBenchmark();
}).catch(()=>{
  data=null;
  $('area').disabled=$('product').disabled=true;
  showBenchmark();
});
