import {W,H,clamp,point,distance,smooth,toward,TAU} from './field.mjs';
import {amber,jade,cream,ink,ribbons,stroke,circle,glow,textAt,route,boat,ferry,lamp,wing,mark,cast,backdrop,shoreline} from './harbour.mjs';
import {flights,toPier} from './passengers.mjs';

function stations(c,d,zoom,focal){
 const {p}=d;
 p.docks.forEach((q,i)=>{
  const open=d.served.has(i),part=focal.includes(i);
  shoreline(c,p,i,0,open?1:.32,part&&open,zoom>1.5?1.23:1.08);
 });
}
function labels(c,d,zoom,focal,focus){
 const {p}=d;
 p.docks.forEach((q,i)=>{
  const open=d.served.has(i),size=Math.round(22*zoom);
  const color=!open?'#b1c2c1':focal.includes(i)?'#ffdb91':cream;
  const extra=focus?.some(leg=>leg.from===i||leg.to===i)?14:0;
  textAt(c,q.x,q.y+31*zoom+extra,p.docks[i].name,size,color);
 });
}
function scheduled(c,d,t,alpha,emphasis,omit){
 const {lines,p}=d;
 if(alpha<=.001)return;
 c.save();c.globalAlpha*=alpha;
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  route(c,line.track,ribbons[i],i===emphasis?6:4,i?[14,7]:[],i?-t*8:0);
  if(i===omit)continue;
  const q=p.regular(line,i,t*54);
  stroke(c,q.tail.pts,'#b6f1de68',2,[4,9],-8*t);
  boat(c,q,line.role,71,1);
 }
 c.restore();
}
function haloRoute(c,d,path,t){
 if(!path)return;
 for(const leg of path){
  const pts=d.p.sub(d.lines[leg.line].track,leg.a,leg.b);
  stroke(c,pts,'#f8e4bb22',17);stroke(c,pts,'#fffbda',2.5,[3,15],-t*29);
 }
}
function people(c,d,i,f,t,z,still){
 const m=f.passenger;
 if(f.ship)ferry(c,f.ship,d.lines[f.leg.line].role,0,t,156*z**.3,!f.ship||f.stage!=='ride');
 const close=f.stage==='change',on=f.stage==='ride';
 const inv=m.y<127?1:-1;
 const x=m.x+(f.waiting?36:13)*z**.3;
 const y=m.y+(on?76:56)*inv*z**.55;
 const r=27*z**.7;
 stroke(c,[{x,y},m],ink,4);stroke(c,[{x,y},m],cream,1.8);
 circle(c,m.x,m.y,5,cream);
 cast(c,i,x,y,r);
 if(close&&i===3){
  const flutter=still?1:smooth(Math.sin(Math.PI*f.u));
  if(d.moths.some(q=>q.visible&&q.dock===null))glow(c,x+r,y+r*.7,20+flutter*12,'#ffd079',.72);
 }
}
export class Chart{
 constructor(canvas,p){
  this.el=canvas;this.c=canvas.getContext('2d',{alpha:false});this.p=p;
  this.resize();
 }
 resize(){
  const w=this.el.clientWidth||819;
  this.z=clamp(960/w,1,1.94);
  const d=clamp(Math.ceil(w*devicePixelRatio/W*4)/4,1,1.75);
  if(this.d===d)return;
  this.d=d;this.el.width=Math.round(W*d);this.el.height=Math.round(H*d);this.c.setTransform(d,0,0,d,0,0);
  this.bg=backdrop(this.p,true,false,d);
 }
 locate(e){
  const r=this.el.getBoundingClientRect(),o=point((e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height);
  return this.p.docks.findIndex(q=>distance(q,o)<73);
 }
 draw(m,f){
  const {c,z}=this;
  const d=m.day,step=smooth(m.blend),t=m.a.options.still?0:m.time;
  const path=d.path[m.guest],shift=m.a.options.still?false:step>.001&&step<.999;
  const ids=[m.guest,toPier[m.guest]];
  if(path?.length===2)ids.push(path[0].to);
  c.drawImage(this.bg,0,0,W,H);
  if(!m.front&&m.run){
   const tr=m.run.routes[m.pick].track;
   route(c,tr,'#fff5ddb8',2.8,[5,12],-14*t);
  }
  if(shift){
   scheduled(c,m.before,m.startAt+.4*step,1-step,-1,-1);
   scheduled(c,m.after,m.time,step,-1,-1);
  }else scheduled(c,d,t,1,m.run?m.slot:-1,f.ship?f.leg?.line:-1);
  haloRoute(c,d,path,t);
  stations(c,d,z,ids);
  const seat=m.a.options.still?+m.front:step;
  const before=m.before.light,after=m.after.light;
  if(before||after){
   const l=before&&after?toward(before,after,seat):before||after;
   c.save();c.globalAlpha=before&&after?1:after?seat:1-seat;
   if(m.guest===3&&f.stage==='ride'&&!f.index)c.globalAlpha*=.39;
   lamp(c,l,0,t,1.05*z**.4);
   c.restore();
  }
  const moths=flights(m.before,m.after,seat);
  const tug=m.guest===3&&f.stage==='change'&&!shift?moths.find(v=>v.alpha>.7&&d.moths[v.i].dock===null):null;
  for(const v of moths){
   if(v.alpha<.02)continue;
   const light=tug===v;
   const spot=light?toward(v,{x:f.passenger.x+37,y:f.passenger.y-34},Math.sin(Math.PI*f.u)):v;
   if(shift&&distance(v.from,v.to)>2)stroke(c,[v.from,v],amber,1.7,[3,6]);
   wing(c,spot,0,t,40*z**.32,v.alpha);
  }
  if(m.playing||!m.run||m.front)people(c,d,m.guest,f,t,z,m.a.options.still);
  labels(c,d,z,ids,path);
  if(!m.run&&!m.incoming){
   const q=d.p.docks[m.a.now.home];
   const x=q.x,y=q.y+53*z+(ids.includes(m.a.now.home)?14:0);
   textAt(c,x,y,'出发',Math.round(16*z),jade);
  }
 }
}
