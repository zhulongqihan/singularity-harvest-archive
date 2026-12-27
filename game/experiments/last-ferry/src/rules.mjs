import {W,H,field,seedPatch,simulate,clamp,tickSpark,announce,seededRandom,point,head,distance,newSpark,dot,turn,mix,norm,shift,copy,inside,replaySeed,toward} from './field.mjs';

// Each harbour owns its terrain, navigation and simulation. Never patch a shared world.
export function createPort(id){
 if(!['snow','river'].includes(id))throw new TypeError('未知航区');
 const snowy=id==='snow';
 const people=[
  {name:'陆师傅',ship:'直航',tag:'快船',hint:'挪动黑洞瞄准，松手直航。'},
  {name:'云姨',ship:'摇橹',tag:'篷船',hint:'按住画弯，松手沿线走。'}
 ];
 const docks=[
  {name:'厂门',x:133,y:353,icon:'厂',line:'锅里的粥还热着。'},
  {name:'澡堂',x:379,y:331,icon:'汤',line:'周师傅拎着搪瓷盆下了船。'},
  {name:'菜场',x:658,y:306,icon:'菜',line:'留一筐菜。船钱，明早结。'},
  {name:'灯塔',x:969,y:278,icon:'灯',line:'守灯人赶上换班了。'},
  {name:'夜校',x:351,y:144,icon:'学',line:'老师在船上批完了最后一本。'},
  {name:'戏台',x:787,y:482,icon:'戏',line:'锣鼓一响，唱晚场的到了。'}
 ];
 const reefs=[[505,195,53],[537,447,53],[852,368,34]];
 if(snowy){
 const berths=[[205,184],[411,201],[657,222],[931,244],[532,387],[211,469]];
 berths.forEach(([x,y],i)=>Object.assign(docks[i],{x,y}));
 reefs.splice(0,reefs.length,[386,342,43],[632,301,26],[185,320,42],[823,441,50]);
 }
 const STEAM=3,TIDE=1200,PIER=52,BONUS=181,DRAG=74;
 const vesselColor=['#ffb256','#81dec9'];
 function metric(points){
  const pts=[{...copy(points[0]),d:0}];let len=0;
  for(let i=1;i<points.length;i++){
   const n=distance(pts.at(-1),points[i]);if(n<.03)continue;
   len+=n;pts.push({...copy(points[i]),d:len})
  }
  return {pts,len}
 }
 function at(track,d){
  const pts=track.pts;
  if(pts.length===1)return {...copy(pts[0]),v:point(1,0)};
  const end=track.len;d=clamp(d,0,end);
  let lo=0,hi=pts.length-1;
  while(lo+1<hi){
   const mid=(lo+hi)>>1;
   if(pts[mid].d<d)lo=mid;else hi=mid
  }
  const p=pts[lo],q=pts[hi],t=clamp((d-p.d)/(q.d-p.d),0,1);
  return {...toward(p,q,t),v:head(p,q)}
 }
 function sub(track,a,b){
  let lo=Math.min(a,b),hi=Math.max(a,b);
  const result=[copy(at(track,lo))];
  for(let q of track.pts)if(q.d>lo&&q.d<hi)result.push(copy(q));
  result.push(copy(at(track,hi)));
  return b<a?result.reverse():result
 }
 function project(p,a,b){
  const v=head(a,b),d=clamp(dot(point(p.x-a.x,p.y-a.y),v),0,distance(a,b));
  const q=shift(a,v,d);return {q,d,off:distance(q,p)}
 }
 function closest(track,p){
  let best={off:Infinity,d:0};
  const q=track.pts;
  for(let i=1;i<q.length;i++){
   const a=q[i-1],b=q[i],r=project(p,a,b);
   if(r.off<best.off)best={off:r.off,d:r.d+a.d,q:r.q}
  }
  return best
 }
 function maxLeg(role,n){
  const capped=Math.min(n,22);
  return n<2?0:role===0?Math.min(886,72+capped*42):Math.min(678,83+capped*32)
 }
 function endpoint(a,b){
  const ds=distance(a,b);
  if(ds<.001)return null;
  const u=head(a,b);let d=ds,reason='';
  for(const [x,y,r] of reefs){
   const p=point(x,y),{off}=project(p,a,b);
   if(off<r){
    const dx=x-a.x,dy=y-a.y,t=dx*u.x+dy*u.y;
    const near=Math.max(0,t-Math.sqrt(Math.max(0,r*r-(dx*dx+dy*dy-t*t))));
    if(near<d){d=near;reason='shoal'}
   }
  }
  for(const [p,w,lo,hi] of [[a.x,u.x,35,W-35],[a.y,u.y,94,H-67]]){
   if(Math.abs(w)<1e-5)continue;
   const n=((w<0?lo:hi)-p)/w;
   if(n<d){d=Math.max(0,n);reason='bank'}
  }
  return {point:shift(a,u,d),reason}
 }
 // The yellow course and the boat share the same polyline, distance budget and obstacles.
 function course(role,origin,aim,drawn,range){
  const home=docks[origin];
  const knots=[copy(home)];
  if(role){
   for(const q of drawn)if(distance(knots.at(-1),q)>10)knots.push(copy(q))
  }
  if(distance(knots.at(-1),aim)>1.5)knots.push(copy(aim));
  if(knots.length===1||range<1)return {path:metric([home]),stops:[],range,spent:0,why:'short',near:null};
  if(role&&knots.length>2){
   // Lightly round the joints of a hand-drawn line without replaying hand tremors.
   for(let i=1;i<knots.length-1;i++)knots[i]=toward(knots[i],toward(knots[i-1],knots[i+1],.5),.23)
  }
  const last=knots.at(-1),way=role?knots.at(-2):home;
  knots.push(shift(last,head(way,last),range+2));
  const water=[copy(home)];
  let left=range,why='short';
  for(let i=1;i<knots.length;i++){
   const a=water.at(-1),b=knots[i],short=distance(a,b)<left;
   const cut=endpoint(a,short?b:shift(a,head(a,b),left));
   if(!cut)continue;
   water.push(cut.point);left-=distance(a,cut.point);
   if(cut.reason){why=cut.reason;break}
   if(!short||left<.1)break
  }
  const path=metric(water),stops=[];
  let near=null;
  docks.forEach((p,id)=>{
   if(id===origin)return;
   const s=closest(path,p);
   if(s.off<=PIER)stops.push({id,d:s.d,off:s.off});
   else if(!near||s.off<near.off)near={id,d:s.d,off:s.off}
  });
  stops.sort((a,b)=>a.d-b.d);
  return {path,stops,range,spent:path.len,why,near}
 }
 function detach(plan,origin,role){
  const {path,stops}=plan,last=stops.at(-1);
  if(!last)return null;
  const pts=sub(path,0,last.d);
  if(distance(pts.at(-1),docks[last.id])>1.6)pts.push(copy(docks[last.id]));
  const track=metric(pts);
  return {origin,role,ids:stops.map(s=>s.id),track}
 }
 function storeLine(route){
  return {v:1,...manifest(route),origin:route.origin,role:route.role,ids:[...route.ids],points:route.track.pts.map(p=>[+p.x.toFixed(2),+p.y.toFixed(2)])}
 }
 function revive(obj){
  const dock=n=>Number.isInteger(n)&&n>=0&&n<docks.length;
  if(!obj||obj.v!==1||!dock(obj.origin)||![0,1].includes(obj.role)||
  !Array.isArray(obj.ids)||!obj.ids.length||!obj.ids.every(dock)||
  new Set([obj.origin,...obj.ids]).size!==obj.ids.length+1||
  !Array.isArray(obj.points)||obj.points.length<2||obj.points.length>220||
  !obj.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&inside(point(...p))))return null;
  const track=metric(obj.points.map(v=>point(...v)));
  if(track.len>1380||distance(track.pts[0],docks[obj.origin])>.01||distance(track.pts.at(-1),docks[obj.ids.at(-1)])>1.62||
  obj.ids.some(n=>closest(track,docks[n]).off>PIER+.1))return null;
  return {...manifest(obj),origin:obj.origin,role:obj.role,ids:obj.ids,track}
 }
 function lineName(route){
  return [route.origin,...route.ids].map(i=>docks[i].name).join('—')
 }
 function served(lines){return new Set(lines.flatMap(q=>[q.origin,...q.ids]))}
 function change(lines,next,retire=null){
  if(!next)return null;const newLines=lines.map(route=>disembark(route,next));
  if(newLines.length>=2){
   if(retire!==0&&retire!==1)return null;
   newLines[retire]=next
  }else newLines.push(next);
  const was=served(lines),will=served(newLines);
  return {lines:newLines,dim:[...was].filter(q=>!will.has(q)),newLit:[...will].filter(q=>!was.has(q))}
 }
 // The ferry's stern and its wake are physical locations, not a permanent stat.
 function regular(route,i,clock){
  const {track}=route,travel=(track.len*(i?.43:.66)+clock*(i?1.62:1.83))%(track.len*2);
  const sign=travel>track.len?-1:1;
  const d=sign===1?travel:2*track.len-travel;
  const p=at(track,d),tail=sub(track,d,d-sign*157);
  return {...copy(p),dir:shift(point(0,0),p.v,sign),d,sign,tail:metric(tail),i}
 }
 function wakeGain(boat,from,to){
  const speed=distance(from,to);if(speed<.1||boat.tail.len<2)return 0;
  const q=closest(boat.tail,to);
  if(q.off>48)return 0;
  const orientation=dot(head(from,to),at(boat.tail,q.d).v);
  // Tail points backward, so the sign flips here.
  if(orientation<-.48)return Math.min(17,speed)*(-orientation);
  if(orientation>-.2&&q.off<34)return -Math.min(17,speed);
  return 0
 }

 class Ferry{
  constructor(role=0,lines=[],from=0){
   this.mode='river';this.role=role;this.lines=lines;
   this.origin=reachable(lines).includes(from)?from:0;this.home=this.origin;this.ship={...copy(docks[this.origin]),dir:point(1,0),tilt:0};
   this.phase='active';this.t=0;this.left=TIDE;
   this.routes=[];this.placed=served(lines);this.visited=new Set([this.origin]);this.heard=[];
   this.fuse=null;this.voyage=null;this.trail=[];this.spray=[];this.people=[];
   this.wakes=[];this.draft=0;this.awake=new Set();this.borrowed=new Set();this.loss=false;
   this.used=0;this.out=0;this.events=[];this.bursts=[];this.notice=null;this.record=[];this.mistakes=[];this.log=[];
   this.clock=0;this.whistle=-1;this.lastPlan=null;this.best=0;
   this.sim=field(replaySeed(1,47107),{density:1.03,spawnRate:5,captureRadius:144,gravity:1.84});
   const rng=seededRandom(788);
   let swarm=[];
   for(const [x,y,n,r,byLight] of [[297,346,8,100],[557,297,4,90],[765,210,4,110,true],[612,458,4,110],[352,143,4,91]]){
    const start=this.sim.crystals.length;
    seedPatch(this.sim,point(x,y),n,r,rng);
    if(byLight)swarm=this.lanternStars=this.sim.crystals.slice(start)
   }
   // The keeper hangs the lantern where the next ferry picks him up.
   // Redistribute an existing patch, without creating a single extra crystal.
   this.lamp=lampStop(lines);this.moths=[];
   if(this.lamp){
    this.moths=swarm;
    const o=this.lamp;
    this.moths.forEach((q,i)=>{
     const theta=-1.9+i*1.5;
     q.x=o.x+Math.cos(theta)*36;q.y=o.y+Math.sin(theta)*31;
    })
   }
   this.prepare(0);this.resetStroke()
  }
  get aboard(){return this.visited.size-1}
  get readyLines(){return this.routes.length>0}
  get canWrap(){return this.used>0&&!this.voyage&&!this.fuse&&this.phase==='active'}
  get mass(){return this.sim.effectiveCaptured}
  get free(){return Math.max(0,STEAM-this.used)}
  get steam(){return maxLeg(this.role,this.mass)}
  get range(){return this.steam?Math.max(0,this.steam+this.draft):0}
  get aim(){return course(this.role,this.origin,this.sim,this.trail,this.range)}
  get score(){return this.aboard}
  get longest(){return this.routes.reduce((m,q)=>Math.max(q.ids.length,m),0)}
  prepare(delta){
   this.clock+=delta;
   this.wakes=this.lines.map((r,i)=>regular(r,i,this.clock));
  }
  wrap(){
   if(!this.canWrap)return false;
   this.phase='done';return true
  }
  resetStroke(){
   this.trail=[];this.draft=0;this.loss=false;
   this.awake.clear();
   this.pull=this.lines.map(()=>({forward:0,against:0}))
  }
  stroke(from){
   const s=this.sim;
   if(!this.trail.length||distance(this.trail.at(-1),s)>13)this.trail.push(copy(s));
   if(this.trail.length>151)this.trail=this.trail.filter((p,i)=>i===0||i%2);
   for(const boat of this.wakes){
    const i=boat.i;if(this.awake.has(i)||this.borrowed.has(i))continue;
    const v=wakeGain(boat,from,s),row=this.pull[i];
    if(v<0)row.against-=v;else row.forward+=v;
    if(row.forward>=25){
     this.awake.add(i);this.draft+=BONUS;
     this.events.push({type:'wake'});this.log.push(['along',this.t,i]);
     announce(this,'借到尾流，再送一程','won',51);
     this.bursts.push(newSpark(s,'#9ffce0',this.t,'open'))
    }else if(row.against>=27&&!this.loss){
     this.awake.add(i);this.draft-=DRAG;this.loss=true;
     this.log.push(['cross',this.t,i]);
     announce(this,'横切逆水，船慢了','bad',48)
    }
   }
  }
  arm(){
   if(!this.free||this.voyage||this.whistle>=0)return {blocked:true};
   const plan=this.aim;
   return {plan,mass:this.mass,draft:this.draft,hot:[...this.awake],point:copy(this.sim)}
  }
  resolve(k,n){
   if(!k)return;
   if(k.blocked){
    if(this.whistle<0)this.miss('船还没到，等靠岸再松');
    return
   }
   const {plan,draft,hot}=k,s=this.sim;
   if(!plan.range||n<2||plan.path.len<12){
    this.miss(n<2?'至少拢到两颗蓝星':'离岸再远一点');
    return
   }
   this.used++;
   for(const i of hot)this.borrowed.add(i);
   this.log.push(['send',this.t,this.origin,n,draft,plan.stops.map(q=>q.id),plan.why]);
   this.record.push({t:this.t,origin:this.origin,n,draft,plan,x:k.point.x,y:k.point.y});
   const leg=detach(plan,this.origin,this.role);
   const track=leg?.track||plan.path;
   this.voyage={track,plan,leg,now:0,back:false,next:0,start:this.t,draft,n};
   this.lastPlan=plan;
   this.events.push({type:'sail'});
   this.bursts.push(newSpark(this.ship,'#ffbf65',this.t,'open'));
   if(!s.charging)this.resetStroke();
   if(plan.stops.length>1)announce(this,'一口气过 '+plan.stops.length+' 站','hit',40)
  }
  miss(s){
   this.mistakes.push(s);announce(this,s,'bad',54)
  }
  ring(i,v){
   const dock=docks[i];this.visited.add(i);this.heard[i]=this.t;
   this.log.push(['dock',this.t,i,v.next]);
   this.people.push({id:i,t:this.t,spot:copy(this.ship)});
   this.bursts.push(newSpark(dock,'#ffcb72',this.t,'dock'));
   this.events.push({type:'dock',stop:v.next});
   announce(this,dock.line,'won',76)
  }
  sail(){
   const v=this.voyage;
   if(!v)return;
   const speed=v.back?16:this.role?8.4:10.7;
   const prev=this.ship,dir=v.back?-1:1;
   v.now=clamp(v.now+dir*speed,0,v.track.len);
   const m=at(v.track,v.now);
   const u=shift(point(0,0),m.v,dir);
   const delta=prev.dir.x*u.y-prev.dir.y*u.x;
   this.ship={...copy(m),dir:u,tilt:clamp(prev.tilt*.78+delta*.77,-1,1)};
   this.spray.push({...copy(m),t:this.t});if(this.spray.length>72)this.spray.shift();
   if(!v.back){
    while(v.next<v.plan.stops.length&&v.now+.1>=v.plan.stops[v.next].d)this.ring(v.plan.stops[v.next++].id,v);
    if(v.now>=v.track.len-.01){
     if(v.leg){
      this.routes.push(v.leg);this.origin=v.leg.ids.at(-1);
      const b=this.routes[this.best];
      if(v.leg.ids.length>b.ids.length||v.leg.ids.length===b.ids.length&&v.leg.track.len>b.track.len)this.best=this.routes.length-1;
      this.voyage=null;this.out++;
     }else{
      v.back=true;
      const near=v.plan.near,shore=near&&Math.max(1,Math.ceil(near.off-PIER));
      this.miss(v.plan.why==='shoal'?'撞浅滩了，换个角度':near&&shore<115?'离'+docks[near.id].name+'还差 '+shore+' 米':'没挨着岸，看亮灯再松手')
     }
    }
   }else if(v.now<=0)this.voyage=null;
   if(!this.voyage){
    this.ship.x=docks[this.origin].x;this.ship.y=docks[this.origin].y;
    if(!this.free||this.visited.size===docks.length)this.whistle=this.t
   }
  }
  tick(input){
   if(this.phase!=='active')return;
   tickSpark(this);this.prepare(1);
   const s=this.sim;
   this.people=this.people.filter(o=>this.t-o.t<99);
   this.spray=this.spray.filter(o=>this.t-o.t<53);
   const force=this.t>=TIDE-1||!this.free||this.whistle>=0;
   const prev=copy(s);
   if(force)input={...input,on:false};
   if(input.on&&!s.charging)this.resetStroke();
   simulate(this,input,()=>this.arm(),(k,n)=>this.resolve(k,n));
   if(s.charging&&!s.implosionOrigin)this.stroke(prev);
   this.sail();
   this.t++;this.left=Math.max(0,TIDE-this.t);
   if(this.t>=TIDE&&!s.implosionOrigin&&!this.voyage&&this.whistle<0)this.whistle=this.t;
   if(this.whistle>=0&&this.t-this.whistle>=35)this.phase='done'
  }
 }


 function routeStops(line){
  return [line.origin,...line.ids]
 }
 // The lamp at a pier and its reachability from the factory are separate facts.
 // Only two scheduled boats can be in service, so one transfer suffices.
 function connection(lines,from,to){
  if(from===to)return [];
  const list=lines.map(routeStops);
  const ride=(j,x,y)=>{
   const t=lines[j].track;
   const a=x===lines[j].origin?0:closest(t,docks[x]).d;
   const b=y===lines[j].origin?0:closest(t,docks[y]).d;
   return {line:j,from:x,to:y,a,b,len:Math.abs(a-b),p:at(t,a),q:at(t,b)}
  };
  const pairs=[],direct=[];
  for(let j=0;j<list.length;j++){
   if(!list[j].includes(from))continue;
   if(list[j].includes(to))direct.push([ride(j,from,to)]);
   else for(let k=0;k<list.length;k++){
    if(k===j||!list[k].includes(to))continue;
    for(const mid of list[j])if(list[k].includes(mid))pairs.push([ride(j,from,mid),ride(k,mid,to)])
   }
  }
  const len=arr=>arr.reduce((n,q)=>n+q.len,0);
  return (direct.length?direct:pairs).sort((a,b)=>len(a)-len(b))[0]||null
 }
 function lampStop(lines){
  const path=connection(lines,3,5);
  if(!path?.length)return null;
  const id=path[0].to,p=docks[id];
  const [dx,dy]=[[-36,-76],[-67,-58],[-63,-58],[0,0],[-74,6],[-72,-49]][id];
  return {id,x:p.x+dx,y:p.y+dy,transfer:path.length>1};
 }
 function reachable(lines,id=0){
  return docks.map((d,i)=>i).filter(i=>connection(lines,id,i)!==null)
 }
 function connectedPairs(lines){
  let pairs=[];
  for(let i=0;i<docks.length;i++)for(let j=i+1;j<docks.length;j++){
   const path=connection(lines,i,j);
   if(path)pairs.push({i,j,path,dist:path.reduce((n,q)=>n+q.len,0)})
  }
  return pairs.sort((a,b)=>b.path.length-a.path.length||b.dist-a.dist)
 }
 function pathsLost(prev,next){
  return connectedPairs(prev).filter(p=>connection(next,p.i,p.j)===null);
 }
 function shuttle(lines,rides,sec){
  // Timetable for one journey. The pedestrian crosses from one landing to
  // the other when two lines visit the same pier from different directions.
  const legs=rides.map((k,i)=>{
   const trail=lines[k.line].track;
   const pace=155;
   const cruise=k.len/pace,walk=i?1.15:.78;
   return {...k,trail,cruise,walk}
  });
  const length=legs.reduce((n,s)=>n+s.cruise+s.walk,0)+1.32;
  let t=sec%length,prev=shift(docks[legs[0].from],point(.74,-.5),38);
  for(let j=0;j<legs.length;j++){
   const w=legs[j];
   if(t<w.walk)return {length,index:j,state:j?'change':'board',human:toward(prev,w.p,t/w.walk),rider:false,position:w.p,dir:w.a<w.b?w.p.v:shift(point(0,0),w.p.v,-1)};
   t-=w.walk;
   if(t<w.cruise){
    const p=at(w.trail,mix(w.a,w.b,t/w.cruise));
    return {length,index:j,state:'ride',human:p,rider:true,position:p,dir:w.a<w.b?p.v:shift(point(0,0),p.v,-1)}
   }
   t-=w.cruise;prev=w.q
  }
  const final=legs.at(-1),bank=shift(docks[final.to],point(.74,-.5),50);
  return {length,index:legs.length-1,state:'arrive',human:toward(prev,bank,clamp(t/.64,0,1)),rider:false,position:final.q,dir:final.a<final.b?final.q.v:shift(point(0,0),final.q.v,-1)}
 }


 const residents=['厂长','周师傅','菜贩','守灯人','老师','鼓手'];
 function itinerary(lines,i,j){
  const rides=connection(lines,i,j);
  return !rides?.length?null:{i,j,rides,seconds:shuttle(lines,rides,0).length}
 }
 // The morning animation and the preview use the exact same walks and boat speed.
 function tradeoffs(before,after){
  const changes=[];
  for(let i=0;i<docks.length;i++)for(let j=i+1;j<docks.length;j++){
   const a=itinerary(before,i,j)?.seconds??null,b=itinerary(after,i,j)?.seconds??null;
   if(a!==b)changes.push({i,j,a,b,d:a===null?-Infinity:b===null?Infinity:b-a})
  }
  const quicker=changes.filter(r=>r.d<-.05).sort((a,b)=>a.d-b.d);
  const slower=changes.filter(r=>r.d>.05).sort((a,b)=>b.d-a.d);
  return {quicker,slower}
 }
 function timetable(lines){
  return connectedPairs(lines).map(p=>({...p,seconds:shuttle(lines,p.path,0).length})).sort((a,b)=>b.seconds-a.seconds)
 }


 // The ferry will call the end of this shift after visiting all six docks,
 // even if an unused ticket remains. Do not ask for another launch in flight.
 function finishesTour(game,plan){
  return docks.every((_,i)=>game.visited.has(i)||plan.stops.some(s=>s.id===i))
 }

 // One bit per original moth, never a count of bonus crystals. No field for old
 // routes. When an individual travels again, it leaves the older line.
 function manifest(route){
  const m=route.fliers;
  return Number.isInteger(m)&&m>0&&m<16?{fliers:m}:{}
 }
 function disembark(route,next){
  const overlap=manifest(route).fliers&manifest(next).fliers;
  if(!overlap)return route;
  const {fliers,...rest}=route;
  return {...rest,...manifest({fliers:fliers&~overlap})}
 }
 function wings(route){
  const mask=manifest(route).fliers||0;
  return [0,1,2,3].filter(i=>mask&(1<<i))
 }


 const LEAD=27,LIFE=96;
 // These are actual members of the original four-star patch. A rider stays
 // with one scheduled line. Marking the arrival never spawns new resources.
 const balconies=[[70,-53],[68,66],[69,-54],[63,65],[72,67],[82,-72]];
 function roost(id,index){
  const [dx,dy]=balconies[id],o=docks[id];
  return point(o.x+dx+(index%2?34:-10),o.y+dy+(index<2?-11:22))
 }
 class SnowFerry extends Ferry {
  constructor(...args){
   super(...args);
   this.basin=null;this.pourLog=[];this.pocket=null;
   this.carried=new Map();
   for(const line of this.lines){
    const id=line.ids.at(-1);
    for(const index of wings(line)){
     const m=this.lanternStars[index];
     if(!m||this.carried.has(m))continue;
     const p=roost(id,index);
     Object.assign(m,p);
     if(!this.moths.includes(m))this.moths.push(m);
     this.carried.set(m,{index,id})
    }
   }
  }
  // Two dry spaces on the lip. A crowded basin must not exclude a moth
  // simply because most blue stars were allocated before the lamp cluster.
  scoop(bodies){
   const cap=Math.min(6,Math.floor(bodies.length/2));
   if(cap<2)return [];
   const wings=bodies.filter(q=>this.moths.includes(q)).slice(0,2);
   if(!wings.length)return bodies.slice(0,cap);
   const stars=bodies.filter(q=>!this.moths.includes(q));
   return stars.slice(0,cap-wings.length).concat(wings)
  }
  get nearby(){
   const s=this.sim;
   return s.crystals.filter(c=>c.hp>0&&c.type==='cyan'&&distance(s,c)<=s.stats.captureRadius)
  }
  readyBowl(plan){
   return !this.basin&&this.free>=2&&plan?.stops.some(q=>q.id===1)&&!finishesTour(this,plan)
  }
  aboardWings(){
   const s=this.sim;
   return (this.basin?.caught||[]).filter(m=>this.moths.includes(m)&&m.hp>0&&s.crystals.includes(m)&&distance(s,m)<=s.stats.captureRadius)
  }
  arm(){
   const key=super.arm();
   if(key?.plan?.stops.length&&this.basin?.active){
    key.riders=this.aboardWings()
   }
   if(!this.readyBowl(key?.plan))return key;
   key.candidates=this.nearby;
   return key
  }
  resolve(k,n){
   const count=this.used;
   super.resolve(k,n);
   if(this.used<=count)return;
   const journey=this.voyage?.leg;
   if(journey&&k?.riders?.length){
    let mask=0;
    for(const m of k.riders)if(m.hp<=0)mask|=1<<this.lanternStars.indexOf(m);
    if(mask){
     journey.fliers=mask;
     this.pourLog.push(['ride',this.t,wings(journey),journey.ids.at(-1)]);
     announce(this,wings(journey).length+' 只星蛾也上船了','won',55)
    }
   }
   if(!k?.candidates)return;
   // Leave at least half with the original collapse. No infinite return.
   const killed=k.candidates.filter(q=>q.hp<=0);
   const scoop=this.scoop(killed);
   if(scoop.length)this.pocket=scoop
  }
  ring(i,v){
   super.ring(i,v);
   if(i===v.leg?.ids.at(-1)&&v.leg?.fliers){
    v.leg.homecoming=this.t;
    announce(this,wings(v.leg).length+' 只星蛾留在'+docks[i].name,'won',76);
   }
   if(i!==1||!this.pocket||this.basin||this.t+LEAD>=TIDE)return;
   const dir=at(v.track,v.now).v.x<0?-1:1;
   this.basin={start:this.t,dir,launch:this.t+LEAD,end:this.t+LEAD+LIFE,stars:this.pocket,hot:[],caught:[],lost:[],active:false};
   this.pourLog.push(['fill',this.t,this.pocket.length]);
   this.pocket=null;
   announce(this,'周师傅端起搪瓷盆了','hit',LEAD)
  }
  get basinTip(){
   const b=this.basin;
   if(!b||this.t<b.launch-19||this.t>b.end)return '';
   if(!b.active)return '看澡堂，接住这一泼';
   if(b.hot.length)return '按住接星，赶下一船';
   return ''
  }
  toss(b){
   const s=this.sim,o=docks[1];
   b.active=true;
   b.from=point(o.x+31,o.y-14);
   const q=b.stars;
   q.forEach((c,i)=>{
    // Fan out over open water. The free shard uses the stock gravity,
    // damping, speed cap, horizon and collision rules from here on.
    const a=1.05+(i/(q.length-1)-.5)*1.56;
    const v=228+i%3*52;
    if(s.crystals.includes(c)||s.crystals.length>=180)return;
    Object.assign(c,{x:b.from.x+Math.cos(a)*24*b.dir,y:b.from.y+Math.sin(a)*24,
     vx:Math.cos(a)*v*b.dir,vy:Math.sin(a)*v,hp:c.maxHp,flash:0,trail:[],vulnerable:false});
    s.crystals.push(c);b.hot.push(c)
   });
   this.bursts.push(newSpark(b.from,'#ffce76',this.t,'open'));
   this.events.push({type:'wake'});
   this.pourLog.push(['toss',this.t,b.hot.length])
  }
  tick(cmd){
   if(this.phase!=='active')return;
   super.tick(cmd);
   const b=this.basin,s=this.sim;
   if(!b||this.t<b.launch)return;
   let changed=false;
   if(!b.active){this.toss(b);changed=true}
   if(!b.hot.length)return;
   // Never pull a claimed star out from under an active release preview.
   b.hot=b.hot.filter(c=>{
    if(c.hp<=0||!s.crystals.includes(c)){b.lost.push(c);return false}
    if(s.charging&&!s.implosionOrigin&&distance(s,c)<=s.stats.captureRadius){
     b.caught.push(c);b.caughtAt=this.t;this.pourLog.push(['catch',this.t,c.id]);
     if(b.caught.length===1)this.events.push({type:'dock',stop:1});
     return false
    }
    if(this.t>=b.end){
     const i=s.crystals.indexOf(c);
     if(i>=0){s.crystals.splice(i,1);changed=true}
     b.lost.push(c);this.pourLog.push(['sink',this.t,c.id]);return false
    }
    return true
   });
   if(changed)s.capturedCount=s.crystals.filter(c=>c.hp>0&&distance(c,s)<=s.stats.captureRadius).length;
   if(!b.hot.length){
    const n=b.caught.length;
    this.pourLog.push(['settled',this.t,n,b.lost.length]);
    if(!n&&this.t===b.end&&!this.voyage&&!s.charging)announce(this,'没接住，星沉下去了','plain',57)
   }
  }
 }
 return {id,snowy,name:snowy?"雪港":"临江",Game:snowy?SnowFerry:Ferry,
  people,docks,reefs,STEAM,vesselColor,metric,at,sub,closest,maxLeg,course,detach,storeLine,revive,lineName,served,change,regular,wakeGain,Ferry,routeStops,connection,lampStop,reachable,connectedPairs,pathsLost,shuttle,residents,itinerary,tradeoffs,timetable,finishesTour,manifest,wings,LEAD,roost,SnowFerry,TIDE,PIER,BONUS,DRAG,LIFE};
}
export const ports = {snow:createPort('snow'),river:createPort('river')};
