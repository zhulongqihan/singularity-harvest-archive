// Logical units, fixed-step. The release build's physics owns every blue shard,
// capture, explosion, hit stop and dropped mote. No campaign wallet is imported.
import {Simulation,seededRandom} from '../../../src/game/simulation.ts';
import {computePlayerStats} from '../../../src/game/skills.ts';
export {seededRandom};
export const W=1120,H=630,dt=1/60,TAU=2*Math.PI;
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const mix=(a,b,u)=>a+(b-a)*u;
export const point=(x,y)=>({x,y}), copy=p=>point(p.x,p.y);
export const toward=(p,q,t)=>point(mix(p.x,q.x,t),mix(p.y,q.y,t));
export const inside=(p,pad=0)=>p.x>=pad&&p.y>=pad&&p.x<=W-pad&&p.y<=H-pad;
export const norm=(x,y)=>{const d=Math.hypot(x,y)||1;return point(x/d,y/d)};
export const head=(p,q)=>norm(q.x-p.x,q.y-p.y);
export const shift=(p,u,d)=>point(p.x+u.x*d,p.y+u.y*d);
export const dot=(a,b)=>a.x*b.x+a.y*b.y;
export const turn=(v,a)=>point(v.x*Math.cos(a)-v.y*Math.sin(a),v.x*Math.sin(a)+v.y*Math.cos(a));
export const frac=n=>n-Math.floor(n);
export const smooth=t=>Math.min(1,Math.max(t,0))**2*(3-2*clamp(t,0,1));
export const prettyTime=frames=>(Math.max(0,frames)/60).toFixed(1);
export function field(seed,opts={}){
 const gear=computePlayerStats({core_wake:2,grav_horizon:1,grav_vortex:1,auto_magnet:2});
 const sim=new Simulation({...gear,duration:45,spawnRate:3.6,density:1.45,...opts},W,H,seededRandom(seed));
 sim.setCollectTarget(56,44);
 return sim;
}
export function seedPatch(s,o,count,r,rng){
 for(let i=0;i<count;i++){
  const a=TAU*(i+.24*rng())/count, d=r*(.51+.49*rng());
  s.spawnCrystal('cyan',clamp(o.x+Math.cos(a)*d,40,W-40),clamp(o.y+Math.sin(a)*d,84,H-75));
 }
}
export function simulate(model,input,arm,burst){
 const s=model.sim;
 const pushed=input.on&&!s.charging, released=!input.on&&s.charging;
 s.setPointer(input.x,input.y);
 if(released&&!s.implosionOrigin)model.fuse=arm();
 s.setCharging(!!input.on);
 s.update(dt);
 for(const e of s.drainEvents()){
  if(e.type==='collapse'){
   burst(model.fuse,e.value);
   model.fuse=null;
  }
  model.events.push(e);
 }
 return {released,pushed}
}
export function announce(game,note,kind='plain',length=59){
 game.notice={note,kind,until:game.t+length};
 game.events.push({type:'note',kind,note})
}
export function cancelHold(game){
 if(game.sim.charging){
  game.sim.charging=false;game.sim.chargeTime=0;game.sim.chargeSawKills=0;
  game.sim.drainEvents();game.events.length=0;
 }
}
export function replaySeed(n,salt=0){return ((Math.imul(n+371,1103515245)^salt)>>>0)||6785}
export function newSpark(o,color,t,kind='ring'){return {...copy(o),color,t,kind}}
export function tickSpark(game){
 game.bursts=game.bursts.filter(o=>game.t-o.t<43);
 if(game.notice?.until<game.t)game.notice=null;
 game.events.length=0
}
