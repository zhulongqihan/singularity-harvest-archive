import {distance,clamp,toward,mix,smooth,point} from './field.mjs';
import {rawLines} from './ledger.mjs';

// Each journey starts at the resident's own pier. Other pairs are inspectable on the map.
export const toPier=[1,2,4,5,0,2];
export const dest=['去澡堂','去买菜','去夜校','去看戏','去厂里','去菜场'];
export const entryWords=['饭盒里还有半碗粥。','收完毛巾，去买把小葱。','收摊了，去学写名字。','留了一张前排的票。','第一堂课开在车间里。','锣鼓收了，该赶早市了。'];
export const doneWords=['粥还是热的。','“老板，搭两根葱成吗？”','她在黑板上画了棵白菜。','“赶上了。第一声锣刚响。”','黑板搬到了车间门口。','鼓槌夹在腋下，腾出手来挑柿子。'];
export function getDay(p,s){
 const lines=rawLines(p,s),light=p.lampStop(lines),game=new p.Game(s.role,lines,s.home);
 const moths=game.lanternStars.map((m,i)=>({i,x:m.x,y:m.y,visible:game.moths.includes(m),dock:game.carried?.get(m)?.id??null}));
 const path=toPier.map((to,i)=>p.connection(lines,i,to));
 const open=p.connectedPairs(lines);
 return {s,p,lines,light,moths,path,open,direct:open.filter(q=>q.path.length===1).length,
  served:p.served(lines),ports:p.reachable(lines),active:path.filter(Boolean).length};
}
export const quality=route=>!route?0:route.length===1?2:1;
export const via=(d,i)=>!d.path[i]?'没船':d.path[i].length===1?'直达':'在'+d.p.docks[d.path[i][0].to].name+'换船';
export function difference(a,b){
 const list=a.path.map((path,i)=>{
  const was=quality(path),will=quality(b.path[i]),loss=was-will;
  return {i,was,will,loss,other:via(a,i)!==via(b,i)};
 });
 const changes=list.filter(o=>o.other).sort((u,v)=>v.loss-u.loss||+(v.i===3)-+(u.i===3)||+(v.i===1)-+(u.i===1));
 const moved=a.moths.filter((o,i)=>{
  const n=b.moths[i];return o.dock!==n.dock||o.visible!==n.visible||o.visible&&distance(o,n)>1;
 });
 return {changes,moved,dim:[...a.served].filter(i=>!b.served.has(i)),lit:[...b.served].filter(i=>!a.served.has(i))};
}
export function firstGuest(a,b,wanted){
 const d=difference(a,b);
 if(d.changes.length){
  const loss=d.changes[0].loss;
  const tied=d.changes.filter(o=>o.loss===loss);
  if(tied.some(o=>o.i===3))return 3;
  if(tied.some(o=>o.i===1))return 1;
  if(tied.some(o=>o.i===wanted))return wanted;
  return tied[0].i;
 }
 return wanted;
}
export function flights(a,b,u){
 return a.moths.map((o,i)=>{
  const n=b.moths[i],h=Math.min(88,distance(o,n)*.24);
  const step=smooth(u);
  return {x:mix(o.x,n.x,step),y:mix(o.y,n.y,step)-Math.sin(step*Math.PI)*h,
   alpha:mix(+o.visible,+n.visible,step),i,from:o,to:n};
 });
}
export function transferLabel(d,i){
 const path=d.path[i];
 if(!path)return '还在'+d.p.docks[i].name;
 return path.length===1?'一船直达':d.p.docks[path[0].to].name+'换船';
}

// Walking to a boat that only grazed the pier takes visibly longer. A transfer
// includes both walks and the stop on the quay, even if the two hulls overlap.
export function sailing(d,id){
 const p=d.p,path=d.path[id],i=id,j=toPier[id],from=p.docks[i],to=p.docks[j];
 const start=point(from.x+39,from.y-16),finish=point(to.x+41,to.y-15);
 let phases=[],length=0;
 const add=(name,duration,index,a,b=a)=>{
  phases.push({name,index,a,b,begin:length,end:length+duration,duration});
  length+=duration;
 };
 const walk=(key,index,a,b)=>add(key,.22+distance(a,b)/117,index,a,b);
 if(!path)add('wait',3.4,0,start);
 else{
  add('wait',.32,0,start);walk('board',0,start,path[0].p);
  for(let k=0;k<path.length;k++){
   const leg=path[k];
   if(k){
    const mid=p.docks[leg.from];
    const post=id===3?d.light:point(mid.x+24,mid.y-6);
    walk('ashore',0,path[0].q,post);
    add('change',id===3?1.32:.91,1,post);
    walk('reboard',1,post,leg.p);
   }
   add('ride',leg.len/155,k,leg.p,leg.q);
  }
  walk('arrive',path.length-1,path.at(-1).q,finish);
  add('landed',1.67,path.length-1,finish);
 }
 const sample=sec=>{
  const moment=clamp(sec,0,length),q=phases.find(s=>s.end>moment)||phases.at(-1);
  const u=clamp((moment-q.begin)/q.duration,0,1),k=q.index;
  const stage=q.name;
  const leg=path?.[k];
  const along=stage==='ride'?u:['ashore','arrive','landed'].includes(stage)?1:0;
  const track=leg?d.lines[leg.line].track:null;
  const loc=leg?p.at(track,mix(leg.a,leg.b,along)):null;
  const dir=leg&&leg.b<leg.a?point(-loc.v.x,-loc.v.y):loc?.v;
  const passenger=stage==='ride'?loc:toward(q.a,q.b,smooth(u));
  const waiting=stage==='wait',switching=['ashore','change','reboard'].includes(stage),arrived=['arrive','landed'].includes(stage);
  const page=waiting?0:switching?2:arrived?3:1;
  const action=!path?'等船':waiting?'候船':stage==='board'?'上船':switching? p.docks[path[0].to].name+'换船':arrived?'已到'+to.name:k?'坐第二班':'船上';
  return {passenger,leg,ship:loc&&{...loc,dir},u,stage,index:k,page,action,arrived,switching,waiting};
 };
 return {i,j,path,phases,length,sample};
}

