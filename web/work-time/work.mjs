import {chartBasket,comparisonStart} from '../choices.mjs';
import {calculate,readBasket,compareMonths} from './model.mjs';
const el=id=>document.getElementById(id);
const dollar=n=>n===null?'Missing':new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(n);
const month=key=>new Date(key+'-01T12:00:00Z').toLocaleDateString('en-CA',{month:'short',year:'numeric',timeZone:'UTC'});
const minutes=t=>t===null?'No estimate':(t<.05?'<0.1':t.toFixed(1))+' min';
const make=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});

function initialize({products,months,coverage,groups,built}, wages) {
  const ids=new Map(products.map(p=>[p.id,p]));
  const params=new URLSearchParams(location.search);
  const product=params.get('product');
  const starter=()=>new Map(products.filter(p=>['Eggs, 1 dozen','White bread, 675 grams','Milk, 4 litres','Butter, 454 grams'].includes(p.name)).map(p=>[p.id,1]));
  const saved=readBasket(params.get('basket'),ids);
  const notices=[];
  let basket=saved || (!params.has('basket') && ids.has(product)?new Map([[product,1]]):starter());
  if(!basket.size) basket.set(products[0].id,1);
  if(!saved && (params.has('basket') || (params.has('product') && !ids.has(product))))
    notices.push('The shared list or product is unavailable. The starting basket is shown.');
  const places=Object.keys(coverage).filter(k=>coverage[k].status==='published');
  for(const k of places) el('place').add(new Option(groups[k],k));
  for(const p of products) el('item').add(new Option(p.name,p.id));
  el('item').value=basket.keys().next().value;
  el('place').value=places.includes(params.get('area'))?params.get('area'):places[0];
  if(params.has('area') && !places.includes(params.get('area')))
    notices.push('The linked area has no monthly prices in this edition. Showing '+groups[el('place').value]+'.');
  if(params.get('basis')==='average')el('basis').value='average';
  // A saved basket always keeps its own range. Only a fresh visit starts
  // at the two verified October observations printed in the static example.
  const sample=el('sample');
  const fresh=sample && !['a','b','product','basket','area','basis'].some(key=>params.has(key));
  const through=fresh?sample.dataset.last:months.includes(params.get('b'))?params.get('b'):months.at(-1);
  const first=fresh?sample.dataset.first:comparisonStart(months,through,params.get('a'));
  let bill=params.get('measure')==='bill';
  for(const k of ['a','b']){
    for (const m of months) el(k).add(new Option(month(m),m));
    el(k).value=k==='a'?first:through;
  }
  if(['a','b'].some(k=>params.has(k) && !months.includes(params.get(k))))
    notices.push('A linked month is unavailable. Showing '+month(first)+' and '+month(through)+'.');
  el('notice').textContent=notices.join(' ');
  // Initial fallback notices no longer describe a manually edited view.
  el('view').addEventListener('change',()=>{el('notice').textContent='';},{once:true});
  const original=el('place').value;

  function update(){
    const place=el('place').value;
    const code=wages.areas[place]?place:'CA';
    const own=el('basis').value==='custom';
    const series=wages.areas[code]?.[el('basis').value];
    const dates=[el('a').value,el('b').value];
    const times=dates.map((date,i)=>{
      const input=el(i?'rate-b':'rate-a');
      input.parentElement.hidden=!own;
      return calculate(basket,ids,place,months.indexOf(date),own?(input.validity.valid?input.valueAsNumber:null):series?.rates[date]);
    });
    const [a,b]=times;
    const wageLabel=groups[code]+' · '+el('basis').value+' pay';
    el('scope').textContent=own?'Enter positive hourly rates to the cent. They stay on this device.':(code===place?wageLabel+' for each month.':'These city prices use the Canadian '+el('basis').value+' wage. No city wage is available here.');
    el('credit').textContent='Prices built '+built.slice(0,10)+' · Wage data checked '+wages.checked+(wages.fallback?' (saved copy, refresh unavailable)':'')+(own?'':' · '+wageLabel+' · v'+series.vector);
    const chosen=el('basis').value;
    const payName=own?'your pay':(code===place?'':'Canadian ')+chosen+' pay';
    el('place-name').textContent=groups[place]+' · '+payName+' before taxes';
    const staples=starter();
    const familiar=staples.size===4 && basket.size===4 && [...basket].every(([id,n])=>staples.get(id)===n);
    const contents=familiar?'Butter, eggs, milk and white bread':basket.size===1?
      basket.values().next().value+' × '+ids.get(basket.keys().next().value).name:basket.size+' grocery items';
    el('contents').textContent=contents+' ↓';
    for(const [id,isCurrent] of [['show-time',!bill],['show-bill',bill]]){
      el(id).setAttribute('aria-pressed',String(isCurrent));
      el(id).toggleAttribute('data-coolcode-action',!isCurrent);
    }
    const value=t=>bill?t.total:t.time;
    const maximum=Math.max(...times.map(t=>value(t)||0));
    el('bars').replaceChildren(...times.map((t,i)=>{
      const row=make('div'), meter=make('meter');
      const price=t.total===null?'Incomplete basket':dollar(t.total/100);
      row.append(make('b',month(dates[i])),make('strong',bill?price:minutes(t.time)));
      if(value(t)!==null){
        meter.max=maximum || 1;meter.value=value(t);meter.setAttribute('aria-hidden','true');
        row.append(meter);
      }
      const pay=Number.isFinite(t.wage)&&t.wage>=.01?dollar(t.wage)+'/hour':'No wage';
      row.append(make('small',(bill?minutes(t.time):price)+' · '+pay));
      return row;
    }));
    const {headline,detail}=compareMonths(a,b,bill,month(dates[1]),own);
    el('delta').textContent=headline;
    el('why').textContent=detail;
    const feature=[...basket].map(([id,n])=>id+':'+n).join(',');
    const right=[params.get('right'),original,'NS','BC',...places].find(c=>places.includes(c)&&c!==place);
    const search=new URLSearchParams({area:place,right,basket:feature,a:dates[0],b:dates[1]});
    if(bill)search.set('measure','bill');
    if(!own)search.set('basis',el('basis').value);
    if(!fresh || !sample.isConnected)history.replaceState(null,'','?'+search);
    el('share').href='?'+search;
    el('share').textContent=own?'Link with published wages and the same basket':'Link to this comparison';
    const receipt=new URLSearchParams({left:place,right,month:dates[1],a:dates[0],basket:feature});
    if (!own && el('basis').value==='average') receipt.set('basis','average');
    el('till-link').href='../receipt-time-machine/?'+receipt;
    el('till-link').textContent='Receipt · '+place+' and '+right;
    el('chart-link').href=chartBasket(basket,[place,right],...dates);
    el('lines').replaceChildren(...[...basket].map(([id,count])=>{
      const row=make('div'),controls=make('span'),name=ids.get(id).name;
      for(const change of [-1,1]){
        const button=make('button',change===1?'+':'−');
        button.id=(change===1?'plus':'minus')+id;
        button.setAttribute('aria-label',(change===1?'Add one ':'Remove one ')+name);
        button.disabled=change===1?count>=99:basket.size===1&&count===1;
        button.onclick=()=>{
          if(count+change)basket.set(id,count+change);else basket.delete(id);
          update();
          const next=el(button.id);
          (next&&!next.disabled?next:el('item')).focus({preventScroll:true});
        };
        controls.append(button);
        if(change<0)controls.append(make('b',count));
      }
      row.append(make('span',name),controls,make('small',times.map(t=>t.lines.get(id)===null?'Missing':dollar(t.lines.get(id)/100)).join(' → ')));
      return row;
    }));
    el('add').disabled=(basket.get(el('item').value)||0)>=99;
    el('strip').replaceChildren();el('read').textContent='';
    if(own){
      el('range').textContent='Choose a published wage to see the full monthly history. Your two rates apply only to the selected months.';
      return;
    }
    const values=months.map((m,i)=>({...calculate(basket,ids,place,i,series.rates[m]),date:m}));
    const usable=values.filter(r=>r.time!==null);
    if(!usable.length){el('range').textContent='No month has a wage and every selected price.';return}
    const peak=usable.reduce((a,b)=>a.time>=b.time?a:b);
    const low=usable.reduce((a,b)=>a.time<=b.time?a:b);
    el('range').textContent='Longest '+minutes(peak.time)+' in '+month(peak.date)+' · Shortest '+minutes(low.time)+' in '+month(low.date)+'. '+usable.length+' of '+values.length+' months complete. Pick a month to set the second date.';
    for(const row of usable){
      const key=row.date;
      const button=make('button',month(key)), meter=make('meter');
      meter.max=peak.time||1;meter.value=row.time;meter.setAttribute('aria-hidden','true');
      button.append(meter,make('span',row.time.toFixed(1)));
      button.title=month(key)+' · '+minutes(row.time);
      button.setAttribute('aria-label',button.title);
      button.setAttribute('aria-pressed',key===dates[1]);
      button.classList.toggle('mark',key===dates[1]);
      button.onclick=()=>{
        el('b').value=key;update();
        el('strip').querySelector('[aria-pressed=true]').focus({preventScroll:true});
        el('read').textContent=month(key)+' · '+dollar(row.total/100)+' at '+dollar(row.wage)+'/h · '+el('delta').textContent;
      };
      el('strip').append(button);
    }
  }
  for(const key of ['a','b','basis','place','item'])el(key).onchange=update;
  for(const key of ['rate-a','rate-b'])el(key).oninput=update;
  el('single').onclick=()=>{basket=new Map([[el('item').value,1]]);update()};
  el('starter').onclick=()=>{const list=starter();if(list.size)basket=list;update()};
  el('add').onclick=()=>{const id=el('item').value;basket.set(id,(basket.get(id)||0)+1);update()};
  el('show-bill').onclick=()=>{if(!bill){bill=true;update()}};
  el('show-time').onclick=()=>{if(bill){bill=false;update()}};
  update();el('view').hidden=false;el('load').hidden=true;sample?.remove();
}
try{
  const read=async url=>{const r=await fetch(url);if(!r.ok)throw Error();return r.json()};
  initialize(...await Promise.all([read('../snapshot.json'),read('./hourly.json')]));
}catch{el('load').textContent='The price and wage files could not load. Refresh or return to the main grocery chart.'}
