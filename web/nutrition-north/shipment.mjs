const el=id=>document.getElementById(id), params=new URLSearchParams(location.search);
const kg=el('kg'),dest=[el('A'),el('B')],out=el('result'),share=el('share');
const labels=['High · frozen','Medium · fresh','Low · canned','Surface'];
const cad=cents=>(cents/100).toLocaleString('en-CA',{style:'currency',currency:'CAD'});
let kind=['0','1','2','3'].includes(params.get('kind'))?+params.get('kind'):0;
for(const [i,select] of dest.entries()){
 select.value=params.get(i?'b':'a');
 if(!select.value)select.value=i?(dest[0].value==='iqaluit'?'arctic-bay':'iqaluit'):'arctic-bay';
 select.onchange=render;
}
if(params.has('kg'))kg.value=params.get('kg');
function add(parent,tag,text,cls){
 const node=document.createElement(tag);
 node.textContent=text;
 if(cls)node.className=cls;
 parent.append(node);
 return node;
}
function render(){
 el('weekly-link').href='../northern-food-basket/?'+new URLSearchParams({
   a:dest[0].selectedOptions[0].dataset.basket,b:dest[1].selectedOptions[0].dataset.basket
 });
 const weight=kg.valueAsNumber;
 out.replaceChildren();
 for(const b of document.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(+b.dataset.kind===kind));
 for(const b of document.querySelectorAll('[data-kg]'))b.setAttribute('aria-pressed',String(+b.dataset.kg===weight));
 share.hidden=true;
 if(!kg.validity.valid||!Number.isFinite(weight)){
  out.textContent='Enter 0.01 to 1,000,000 kg with up to two decimal places.';
  return;
 }
 const options=dest.map(s=>s.selectedOptions[0]);
 const rates=options.map(o=>o.dataset.cents.split(',').map(x=>x===''?null:Number(x)));
 const max=Math.max(...rates.flat());
 const total=n=>n===null?null:Math.round(n*Math.round(weight*100)/100);
 const totals=rates.map(r=>total(r[kind]));
 const gap=totals[0]-totals[1];
 add(out,'p',totals.includes(null)?'A seasonal rate is missing, so there is no comparison.':gap===0?'Both destinations have the same subsidy for this shipment.':cad(Math.abs(gap))+' more subsidy for '+options[gap>0?0:1].textContent.split(' · ')[0]+' at this weight.','difference');
 const pair=add(out,'div','','dest');
 options.forEach((o,i)=>{
  const card=add(pair,'article','','cargo');
  add(card,'h3',o.textContent);
  const rate=rates[i][kind];
  add(card,'strong',rate===null?'No listed rate':cad(totals[i]));
  add(card,'p',rate===null?'No seasonal amount in the map.':weight.toLocaleString('en-CA')+' kg × '+cad(rate)+' per kg · '+labels[kind]);
  rates[i].forEach((n,j)=>{
   const row=add(card,'div',labels[j]+' · '+(n===null?'—':cad(total(n))),j===kind?'chosen':'');
   const bar=add(row,'span','','bar');
   bar.setAttribute('aria-hidden','true');
   if(n!==null)add(bar,'i','').style.width=100*n/max+'%';
  });
  if(o.dataset.survey)add(card,'a','See March 2025 shelf prices →').href=o.dataset.survey;
 });
 const url=new URL(location.href);
 url.search=new URLSearchParams({a:dest[0].value,b:dest[1].value,kg:weight,kind});
 url.hash='freight';
 share.href=url;share.hidden=false;
}
for(const b of document.querySelectorAll('[data-kind]'))b.onclick=()=>{kind=+b.dataset.kind;render()};
for(const b of document.querySelectorAll('[data-kg]'))b.onclick=()=>{kg.value=b.dataset.kg;render()};
kg.oninput=render;
render();
el('freight').hidden=false;
