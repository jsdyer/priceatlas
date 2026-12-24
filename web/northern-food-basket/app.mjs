import {cash,display,coverage,difference,directory,monthKey,restore} from './model.mjs';

const $ = id => document.getElementById(id);
const {rows,months,source,shipment}=JSON.parse($('basket-data').textContent);
const byKey = new Map(rows.map(row=>[row.id,row]));
const controls = ['first','second'].map($);
const average = byKey.get('average');
const sourceLink = row => source+'#:~:text='+encodeURIComponent(row.name);
const colours = ['side-a','side-b'];
function add(parent,tag,text='',className='') {
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=className;
  parent.append(el);
  return el;
}
function link(parent,text,href) {
  const a=add(parent,'a',text);
  a.href=href;
  return a;
}

for (const [i,label] of months.entries()) $('month').prepend(new Option(label,String(i)));
const sorted = directory(rows,'','name',0);
for (const select of controls) {
  for (const row of [average,...sorted]) {
    const region = row===average ? 'Eligible places with prices' : row.region;
    select.add(new Option(display(row)+' · '+region,row.id));
  }
  select.onchange=()=>render();
}

function restoreState() {
  const s=restore(rows,months,new URLSearchParams(location.search));
  $('first').value=s.first;
  $('second').value=s.second;
  $('month').value=String(s.index);
  render(false);
}

function card(row,i,index) {
  const box=$(i?'cost-b':'cost-a');
  box.replaceChildren();
  const price=row.costs[index];
  add(box,'p',row===average?'Eligible communities with prices':row.region,'region');
  const line=add(box,'div','','amount');
  add(line,'strong',cash(price));
  add(line,'span',price===null?'No estimate':'per week');
  const value=coverage(row,index);
  const coverageLine=add(box,'p','','coverage');
  if (value==='—') {
    coverageLine.textContent=index?'Annual coverage unavailable':'No 2011 coverage figure';
  } else {
    add(coverageLine,'b',value);
    coverageLine.append(' annual submission coverage');
    const meter=add(box,'span','','meter');
    meter.setAttribute('aria-hidden','true');
    add(meter,'i').style.width=value;
  }
  link(box,'Source row',sourceLink(row));
  if (row.region==='Nunavut') {
    box.append(' · ');
    link(box,'Shelf prices','../nunavut-food-price-survey/'+row.id+'/');
  }
}

function timeline(places,index) {
  const title=$('legend');
  title.replaceChildren();
  places.forEach((row,i)=>{
    const label=add(title,'span',display(row)+' · '+coverage(row,1)+' annual coverage',colours[i]);
    label.title='2025–26 annual coverage';
  });
  const chart=$('timeline');
  const max=Math.max(...places.flatMap(r=>r.costs.slice(1)).filter(n=>n!==null),1);
  if (max>1) add(title,'small','Scale $0 to '+cash(max)+' per week');
  chart.replaceChildren();
  for (let m=1;m<months.length;m++) {
    const button=add(chart,'button');
    button.setAttribute('aria-pressed',m===index);
    const bars=add(button,'span','','bars');
    const values=[months[m]];
    places.forEach((row,i)=>{
      const price=row.costs[m];
      values.push(display(row)+' '+(price===null?'no price':cash(price))+', annual coverage '+coverage(row,m));
      const bar=add(bars,'span','',colours[i]);
      if (price===null) bar.textContent='–';
      else bar.style.height=100*price/max+'%';
    });
    button.title=values.join(' · ');
    button.setAttribute('aria-label',button.title);
    const month=months[m].slice(0,3);
    add(button,'span',month);
    if (m===1 || m===11) add(button,'small',m===1?'2025':'2026');
    button.onclick=()=>{
      $('month').value=String(m);
      render();
      $('month').focus({preventScroll:true});
      $('comparison').scrollIntoView({block:'start'});
    };
  }
}

function updateDirectory() {
  const index=Number($('month').value);
  const box=$('directory-rows');
  const list=directory(rows,$('query').value,$('sort').value,index);
  const ready=list.filter(row=>row.costs[index]!==null);
  const max=Math.max(...ready.map(row=>row.costs[index]),1);
  $('scope').textContent=months[index]+' · Weekly CAD'+(index?' · Annual submission coverage (2025–26)':' · No coverage data for March 2011');
  const target=$('replace').value;
  $('count').textContent=list.length ? ready.length+' of '+list.length+' places shown have prices. Choose a row to change the '+target+' place.' : 'No matching places. Try a different spelling.';
  box.replaceChildren();
  for (const row of list) {
    const b=add(box,'button','','entry');
    const label=add(b,'span',display(row));
    add(label,'small',row.region);
    const amount=add(b,'span','','row-price');
    const value=row.costs[index];
    add(amount,'b',cash(value));
    if(value!==null) add(amount,'i').style.width=(100*value/max)+'%';
    add(b,'span',coverage(row,index),'row-coverage');
    b.setAttribute('aria-label',display(row)+', '+row.region+', '+(value===null?'no estimate':cash(value)+' weekly')+
      ', coverage '+coverage(row,index)+'. Set as '+target+' place.');
    b.onclick=()=>{
      $(target).value=row.id;
      render();
      $(target).focus({preventScroll:true});
      $('comparison').scrollIntoView({block:'start'});
    };
  }
}
function render(save=true) {
  const places=controls.map(select=>byKey.get(select.value));
  const [a,b]=places;
  const index=Number($('month').value);
  places.forEach((row,i)=>card(row,i,index));
  $('gap').textContent=months[index]+' · '+difference(a,b,index);
  const url=new URL(location.href);
  url.search=new URLSearchParams({a:a.id,b:b.id,month:monthKey(months[index])});
  url.hash='';
  if (save) history.replaceState(null,'',url);
  $('permalink').href=url;
  $('average').disabled=places.includes(average);
  $('shipment').href='../nutrition-north/'+(places.includes(average)?'':'?'+new URLSearchParams({a:shipment[a.id],b:shipment[b.id]}));
  $('shipment').textContent=places.includes(average)?'Compare shipment subsidies':'Compare shipment subsidies for these places';
  $('sort').querySelector('[value="coverage"]').disabled=!index;
  if (!index && $('sort').value==='coverage') $('sort').value='name';
  const note=$('evidence');
  note.replaceChildren();
  add(note,'b',months[index]+' · ');
  places.forEach((row,i)=>{
    if(i) note.append(' and ');
    link(note,row.region+' / '+row.name,sourceLink(row));
  });
  note.append('. The gap is the higher weekly estimate minus the lower one. Use the report’s annual submission column for coverage.');
  const readable=places.some(row=>row.costs.slice(1).some(n=>n!==null));
  $('timeline').hidden=!readable;
  timeline(places,index);
  if (!readable) $('legend').append('Neither place has monthly prices for March 2025 to March 2026.');
  updateDirectory();
}

$('example').onclick=()=>{
  $('first').value='iqaluit';
  $('second').value='old-crow';
  $('month').value=String(months.length-1);
  render();
};
$('average').onclick=()=>{
  if (controls[0].value!=='average') controls[1].value='average';
  render();
};
$('swap').onclick=()=>{
  const [a,b]=controls;
  [a.value,b.value]=[b.value,a.value];
  render();
};
$('month').onchange=()=>render();
for (const field of ['query','sort','replace']) $(field).oninput=updateDirectory;
window.addEventListener('popstate',restoreState);
restoreState();
$('basket-app').hidden=false;
$('fallback').hidden=true;
