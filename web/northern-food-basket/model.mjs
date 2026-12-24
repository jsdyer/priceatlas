const fold = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export const cash = n => n === null ? '—' : '$'+n.toLocaleString('en-CA');
export const monthKey = label => {
  const [name,year]=label.split(' ');
  const m='January February March April May June July August September October November December'.split(' ').indexOf(name)+1;
  return year+'-'+String(m).padStart(2,'0');
};
export const display = row => row.id==='average' ? 'Program average' :
  ({kinngait:'Kinngait (Cape Dorset)',sanirajak:'Sanirajak (Hall Beach)'})[row.id] || row.name;
export function coverage(row,index) {
  if (!index || row.coverage===null) return '—';
  return row.coverage+'%';
}
export function difference(a,b,index) {
  const x=a.costs[index], y=b.costs[index];
  if (x===null || y===null) return 'No comparison available for this month.';
  if (a.id===b.id) return 'Choose two different places to compare.';
  if (x===y) return 'Both estimates are the same.';
  return display(x>y?a:b)+' costs '+cash(Math.abs(x-y))+' more per week.';
}

export function directory(rows,query,order,index) {
  const needle=fold(query.trim());
  const result=rows.filter(r=>r.id!=='average' && fold(display(r)+' '+r.region).includes(needle));
  function value(row) {
    if (order==='coverage') return index ? row.coverage : null;
    if (order==='name') return null;
    return row.costs[index];
  }
  return result.sort((a,b)=>{
    const x=value(a),y=value(b);
    if (x===y) return display(a).localeCompare(display(b),'en-CA');
    if (x===null) return 1;
    if (y===null) return -1;
    return (order==='low'?1:-1)*(x-y);
  });
}

export function restore(rows,months,params) {
  const find=key=>rows.find(r=>r.id===params.get(key))?.id;
  const first=find('a') || 'iqaluit';
  const second=find('b') || (first==='old-crow'?'iqaluit':'old-crow');
  const selected=months.findIndex(m=>monthKey(m)===params.get('month'));
  return {first,second,index:selected<0 ? months.length-1 : selected};
}
