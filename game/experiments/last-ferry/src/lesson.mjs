// A ticket is the result. Its demonstration starts one night earlier. It only
// supplies pointer positions. No dock, catch, or flight can be awarded by a script.
import tickets from '../data/tickets.json';
import {cases} from '../data/gestures.json';
import {empty,readPassage,rawLines} from './ledger.mjs';
import {ports} from './rules.mjs';
const names={
 first:'雪港等船',switch:'雪港把灯留给周师傅',duet:'夜校与菜场的四只星蛾',
 twice:'雪港等两道浪',all:'雪港一笔六岸',pair:'两只星蛾去看戏',
 bath:'守灯人去看戏',market:'灯留在菜场',school:'夜校的两只星蛾'
};
const show=['first','switch','duet','twice','all','pair','bath','market','school'];
export const library=show.map(key=>names[key]);
export function ticket(index){
 return readPassage(JSON.stringify(tickets[library[index]]));
}
export function inputs({strokes}){
 const frames=[];
 function wait(x,y,time,on,index,word){
  for(let t=0;t<time;t++)frames.push({x,y,on,index,word,until:time-t});
 }
 for(const [i,s] of strokes.entries()){
  const {pts,v,hold,settle,gap,lead}=s;
  let [x,y]=pts[0];
  wait(x,y,hold,true,i,'按住');
  for(const [u,w] of pts.slice(1)){
   const n=Math.ceil(Math.hypot(u-x,w-y)/v);
   for(let j=1;j<=n;j++)wait(x+(u-x)*j/n,y+(w-y)*j/n,1,true,i,'拖动');
   [x,y]=[u,w];
  }
  wait(x,y,settle,true,i,'按住');
  wait(x,y,gap-lead,false,i,'松手');
  if(lead)wait(...strokes[i+1].pts[0],lead,false,i,'移到这里');
 }
 let left=0;
 for(let k=frames.length-1;k>=0;k--){
  const f=frames[k];
  if(!f.on){left=0;continue}
  f.left=++left;
 }
 return frames;
}
export function lesson(i,role,demo=true,previous=null){
 const test=cases[show[i]],p=ports[test.port],before=test.before;
 let now=empty();
 if(before==='riverFirst'){
  // The first line of this ticket survived from the preceding night.
  now.lines=ticket(i).now.lines.slice(0,1);
 }else if(before)now=readPassage(JSON.stringify(tickets[names[before]])).now;
 now={...now,home:test.from,role:role??test.role};
 const lines=rawLines(p,now);
 return {i,p,now,lines,test,demo,previous,frames:inputs(test)};
}
export function launchAt(g,q){
 g.sim.x=q.x;g.sim.y=q.y;g.sim.setPointer(q.x,q.y);
}
export function result(p,g){
 const stops=g.routes.map(l=>p.lineName(l));
 return {
  role:g.role,stops,visited:g.visited.size,
  wakes:g.log.filter(t=>t[0]==='along').length,
  wings:g.routes.reduce((n,l)=>n+p.wings(l).length,0),
  reason:g.mistakes.at(-1)||'没能靠岸'
 };
}
