import {get,element,setOptions} from '../series.mjs';
import {money,reference,compareOffer,packageSize,transfer} from '../flyer.mjs';
import {dateLabel,priceWindow,showHistory} from '../price-history.mjs';
import {compatible,displayAmount,parseClipping,quote} from './model.mjs';

const units=[['g','g'],['kg','kg'],['lb','lb'],['mL','mL'],['L','L'],['each','items']];
const search=new URLSearchParams(location.search);
const labels=['A','B'];
const perUnit=new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD',maximumFractionDigits:4});
let productId=search.get('product');
let data, active, demo=false;
setOptions(get('unit'),units,'g');

function invalidate(){
  active=null;
  get('result').hidden=true;
  get('error').textContent=get('handoff').textContent='';
  get('totals').replaceChildren();
  get('histories').replaceChildren();
  get('chart').hidden=true;
}

function createOffer(letter){
  const root=get('offer').content.firstElementChild.cloneNode(true);
  const q=selector=>root.querySelector(selector);
  q('legend').textContent='Offer '+letter;
  const fields={};
  for (const field of root.querySelectorAll('[data-key]')){
    const key=field.dataset.key;
    field.id=letter.toLowerCase()+'-'+key;
    fields[key]=field;
  }
  setOptions(fields.unit,[['','Choose'],...units],'g');
  get('offers').append(root);
  const editor=q('.extract'),text=q('textarea'),confirm=q('.confirmed');
  const checked=q('.confirmed input'),note=q('.extract p');
  const populate=values=>{
    for(const [key,field] of Object.entries(fields))field.value=values[key];
    checked.checked=false;
  };
  function reset(){
    lens?.reset();
    text.value=note.textContent='';
    editor.hidden=confirm.hidden=true;
    populate({size:'',price:'',packs:'1',unit:get('unit').value});
  }
  function editText(){
    invalidate();
    editor.hidden=false;
    confirm.hidden=true;
    populate({size:'',price:'',packs:'',unit:''});
    note.textContent='Read the text to suggest terms, or switch to manual entry.';
  }
  function parse(){
    if(!text.value.trim()){
      note.textContent='Paste a single offer, including the package size and total.';
      text.focus();
      return;
    }
    const draft=parseClipping(text.value);
    populate(draft);
    note.textContent=draft.warnings.join(' ')||'Check every field against your flyer.';
    confirm.hidden=false;
    invalidate();
    fields.packs.focus();
  }
  q('.paste').onclick=()=>{
    if(editor.hidden){
      if(demo) clear();
      editText();
    }
    text.focus();
  };
  text.oninput=editText;
  q('.parse').onclick=parse;
  q('.cancel').onclick=()=>{
    reset();
    invalidate();
    fields.packs.focus();
  };
  q('.terms').oninput=()=>{
    if(demo){
      demo=false;
      get('mode').textContent='Edited example · Check both offers and the selected product.';
    }
    checked.checked=false;
    invalidate();
  };
  checked.onchange=invalidate;
  let lens;
  function attach(attachLens){
    lens=attachLens(q('.camera'),{label:'Read photo '+letter,onText:value=>{
      if(demo)clear();
      text.value=value.slice(0,5000);
      editText();
      parse();
    }});
  }
  function read(){
    if(!editor.hidden&&(confirm.hidden||!checked.checked)){
      (confirm.hidden?q('.parse'):checked).focus();
      throw Error('Offer '+letter+' · '+(confirm.hidden?'Read the text first.':'Confirm the terms before comparing.'));
    }
    return Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.value.trim()]));
  }
  return {reset,populate,attach,read,fields};
}
const offers=labels.map(createOffer);

function renderBench(){
  if(!active||!data)return;
  const out=get('histories');
  out.replaceChildren();
  get('chart').hidden=true;
  get('handoff').textContent='';
  const product=data.products.find(row=>row.id===get('product').value);
  const area=get('area').value,end=get('through').value;
  if(!product){
    get('source').textContent='Select a comparable product to see the 12 months through '+dateLabel(end)+'.';
    return;
  }
  const history=priceWindow(data.months,product.regions[area],end);
  const ref=reference(product,data.groups[area],end,history.at(-1)[1]);
  const vector=product.vectors[area];
  get('source').textContent=[data.groups[area],dateLabel(end),vector?'Vector '+vector:'',
    ref?'Monthly averages scaled to one complete deal.':'No price for this month. Transfers need a published price.'].filter(Boolean).join(' · ');
  get('chart').href='../?'+new URLSearchParams({product:product.id,areas:area,through:end})+'#price-check';
  get('chart').hidden=false;
  active.rows.forEach(({bundle},i)=>{
    const panel=element('article');
    const target=element('div');
    panel.append(element('h3','Offer '+labels[i]+' · '+displayAmount(active.rows[i].amount,bundle.unit)),target);
    showHistory(target,history,packageSize(product),bundle,false,product.name);
    if(ref&&compareOffer(ref.base,bundle).offer){
      const button=element('button','Send '+labels[i]+' + average to Basket Math');
      button.type='button';
      button.onclick=()=>{get('handoff').textContent=transfer(ref,bundle)||'';};
      panel.append(button);
    }
    out.append(panel);
  });
}

function products(){
  if(!active||!data)return;
  const choices=data.products.filter(p=>compatible(p,active.kind)).map(p=>[p.id,p.name]);
  setOptions(get('product'),[['','Choose a product'],...choices],productId);
  renderBench();
}
async function loadPrices(){
  get('source').textContent='Loading monthly averages…';
  try{
    const response=await fetch('../snapshot.json');
    if(!response.ok)throw Error();
    const snapshot=await response.json();
    const areas=Object.entries(snapshot.groups).filter(([key])=>snapshot.coverage[key].status==='published');
    setOptions(get('area'),areas,search.get('area')||'CA');
    setOptions(get('through'),snapshot.months.map(m=>[m,dateLabel(m)]).reverse(),search.get('through'));
    data=snapshot;
    for(const id of ['area','through','product'])get(id).disabled=false;
    products();
  }catch{
    get('source').textContent='Monthly averages are unavailable. Your two offers still compare locally.';
  }
}
get('product').onchange=()=>{productId=get('product').value;renderBench()};
get('area').onchange=get('through').onchange=renderBench;

function receipt(row,i,basis){
  const article=element('article');
  const letter=labels[i];
  article.dataset.low=String(active.cheapest===letter);
  article.append(element('h3','Offer '+letter),element('strong',money(row.cost)));
  const packs=row.totalPacks+' pack'+(row.totalPacks===1n?'':'s');
  article.append(element('p',row.groups+' × '+money(row.price)+' deal · '+packs));
  const list=element('dl');
  const add=(name,value)=>list.append(element('dt',name),element('dd',value));
  add('Take home',displayAmount(row.quantity,active.unit));
  add('Beyond target',displayAmount(row.extra,active.unit));
  add('Price / '+basis,perUnit.format(row.unitPrice));
  if(get('limit').value.trim()){
    add('Beyond use',displayAmount(row.unused,active.unit));
    add('Usable cost / '+basis,perUnit.format(row.usableRate));
  }
  article.append(list);
  return article;
}

function compare(scroll=true){
  invalidate();
  const goal={unit:get('unit').value,need:get('need').value,limit:get('limit').value};
  try{
    active=quote(goal,offers.map(o=>o.read()));
  }catch(e){
    get('error').textContent=e.message;
    return;
  }
  const {rows,kind,cheapest,rate,gap,usable}=active;
  const basis=kind==='mass'?'100 g':kind==='volume'?'100 mL':'item';
  get('basis').textContent=(demo?'Example · ':'')+'Whole offers for '+goal.need+' '+(goal.unit==='each'?'items':goal.unit);
  get('winner').textContent=cheapest==='Tie'?'Same checkout total · '+money(rows[0].cost):'Offer '+cheapest+' saves '+money(gap)+' at checkout';
  get('contrast').textContent=rate==='Tie'?'Both offers have the same unit price.':
    'Offer '+rate+' costs less per '+basis+'. '+(rate===cheapest?'':cheapest==='Tie'?'Buying whole deals erases that advantage.':'Buying whole deals changes the winner.');
  get('totals').replaceChildren(...rows.map((row,i)=>receipt(row,i,basis)));
  get('waste').textContent=goal.limit.trim()?
    (usable==='Tie'?'Usable costs tie.':'Offer '+usable+' costs less per usable '+basis+'.')+' Any quantity above your limit gets no value.':
    'Planning to discard some of the extra? Add the most you can use to compare usable costs.';
  get('result').hidden=false;
  products();
  if(scroll){
    get('result').focus({preventScroll:true});
    get('result').scrollIntoView({block:'start'});
  }
}

function clear(){
  demo=false;
  get('mode').textContent='';
  get('need').value=get('limit').value='';
  get('unit').value='g';
  for(const offer of offers)offer.reset();
  productId=search.get('product');
  invalidate();
  for(const id of ['winner','contrast','basis','waste'])get(id).textContent='';
}
get('example').onclick=()=>{
  clear();
  demo=true;
  productId='v1353834288';
  get('mode').textContent='Example · Change 450 g to 550 g to flip the winner.';
  get('need').value='450';
  offers[0].populate({packs:'2',price:'8',size:'400',unit:'g'});
  offers[1].populate({packs:'1',price:'5.49',size:'500',unit:'g'});
  compare();
};
get('clear').onclick=()=>{clear();get('need').focus()};
get('compare').onclick=()=>compare();
document.querySelector('.goal').oninput=invalidate;
get('unit').onchange=()=>{
  for(const {fields} of offers){
    if(!fields.size.value&&!fields.price.value&&fields.unit.value)fields.unit.value=get('unit').value;
  }
};
document.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&event.target.matches('input[inputmode]'))compare();
});
loadPrices();
import('../cc-lens/lens.mjs').then(({attachLens})=>{
  for(const offer of offers)offer.attach(attachLens);
}).catch(()=>{get('mode').textContent='Photo reading unavailable. Type or paste your offers.';});
