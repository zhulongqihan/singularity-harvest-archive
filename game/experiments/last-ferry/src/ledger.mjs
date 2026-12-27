// The game accepts only data. Never parse old souvenirs into a DOM or run their scripts.
import {ports} from './rules.mjs';
export const KEY='singularity:last-ferry:harbours:1';
export const LIMIT=1024*1024;
const string=JSON.stringify, VERSION=1;
const mapKey={river:'bridge1',snow:'ice1'};
const check=(yes,msg='这份航图不完整。')=>{if(!yes)throw Error(msg)};
const dock=i=>Number.isInteger(i)&&i>=0&&i<6;
const exact=(obj,fields)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>fields.includes(k));
export const rawLines=(p,s)=>s.lines.map(x=>p.revive(x));
export const empty=()=>({lines:[],home:0,role:0,night:0,guest:3,closed:false});
const logbook=()=>({now:empty(),prev:null});
export const fresh=()=>({format:'last-ferry',version:VERSION,active:'snow',snow:logbook(),river:logbook(),
 settings:{sound:true,still:false,light:false,hints:true}});
export function normalize(p,s){
 check(p&&exact(s,['lines','home','role','night','guest','closed']));
 check(dock(s.home)&&dock(s.guest)&&[0,1].includes(s.role)&&Number.isSafeInteger(s.night)&&s.night>=0&&s.night<=1e9&&typeof s.closed==='boolean');
 check(Array.isArray(s.lines)&&s.lines.length<=2&&(!s.closed||s.lines.length));
 let used=0;
 const parsed=s.lines.map(line=>{
  check(exact(line,['v','origin','role','ids','points','fliers']));
  const l=p.revive(line);
  check(l,'有一班船的岸或航迹和这条河对不上。');
  if('fliers' in line){
   check(p.snowy&&l.fliers&&p.wings(l).length<=2&&!(used&l.fliers),'星蛾的船票有重复或缺损。');
   used|=l.fliers;
  }
  const stops=l.ids.map(i=>p.closest(l.track,p.docks[i]).d);
  check(l.track.len>1&&stops.every((d,i)=>d>(stops[i-1]??0)),'到岸的先后顺序有误。');
  return l;
 });
 check(p.reachable(parsed).includes(s.home),'出发的渡口已经停船。');
 return {lines:parsed.map(p.storeLine),home:s.home,role:s.role,night:s.night,guest:s.guest,closed:s.closed};
}
export function readLedger(raw){
 check(typeof raw==='string'&&raw.length<=LIMIT);
 const o=JSON.parse(raw);
 check(o?.format==='last-ferry'&&o.version===VERSION,'存档来自其他版本，已保留原件。');
 check(exact(o,['format','version','active','snow','river','settings'])&&['river','snow'].includes(o.active));
 const d=fresh();
 d.active=o.active;
 for(const key of ['snow','river']){
  const slot=o[key],p=ports[key];
  check(exact(slot,['now','prev']));
  d[key]={now:normalize(p,slot.now),prev:slot.prev===null?null:normalize(p,slot.prev)};
 }
 check(exact(o.settings,Object.keys(d.settings)));
 for(const k of Object.keys(d.settings)){
  check(typeof o.settings[k]==='boolean');
  d.settings[k]=o.settings[k];
 }
 return d;
}
// Serialize and hydrate every offered route *before* previewing: the next launch,
// a cold start, and the held preview must share exactly the same vertices.
export function proposed(p,now,trip,retire,guest=now.guest){
 const next=p.revive(p.storeLine(trip));
 const delta=p.change(rawLines(p,now),next,retire);
 check(delta,'请先选一个班次。');
 const home=p.reachable(delta.lines).includes(now.home)?now.home:0;
 return normalize(p,{...now,home,guest,lines:delta.lines.map(p.storeLine),closed:false,night:Math.min(now.night+1,1e9)});
}
export function passageFile(p,now){
 return string({format:'last-ferry-route',version:VERSION,port:p.id,map:mapKey[p.id],voyage:normalize(p,now)},null,2);
}
export function readPassage(raw){
 check(typeof raw==='string'&&raw.length>5&&raw.length<=LIMIT,'请选一份小于 1 MB 的航图。');
 raw=raw.trim();
 let data;
 try{
  if(/^<!doctype html>/i.test(raw)){
   const tags=[...raw.matchAll(/<meta name="night-boat" content="([A-Za-z0-9+/=]{1,65000})">/g)];
   check(tags.length===1,'旧船票里没有找到可恢复的班次。');
   data=JSON.parse(atob(tags[0][1]));
  }else data=JSON.parse(raw);
 }catch{throw Error('读不懂这张船票。请选航图 JSON 或旧版另存的渡船。')}
 if(data?.format==='last-ferry-route'){
  check(exact(data,['format','version','port','map','voyage'])&&data.version===VERSION&&['snow','river'].includes(data.port)&&data.map===mapKey[data.port],'航图的版本或河道不符。');
  return {p:ports[data.port],now:normalize(ports[data.port],data.voyage)};
 }
 check(exact(data,['id','slot','role','lines'])&&['ferry','river','snow'].includes(data.id),'这张船票不属于《末班渡》。');
 const p=ports[data.id==='snow'?'snow':'river'];
 return {p,now:normalize(p,{...empty(),role:data.role,lines:data.lines})};
}
// No hidden repair of broken or unknown data. Keep a working, exportable copy in RAM.
export class Ledger{
 constructor(provider=()=>window.localStorage){
  this.data=fresh();this.base=null;this.active=true;this.issue='';this.dirty=false;
  try{
   this.storage=provider();this.base=this.storage.getItem(KEY);
  }catch{this.disable('这个窗口不能自动保存。');return}
  if(this.base!==null)try{this.data=readLedger(this.base)}
  catch{this.disable('已有存档无法读取，已原样保留。')}
 }
 get port(){return ports[this.data.active]}
 get slot(){return this.data[this.data.active]}
 get now(){return this.slot.now}
 disable(reason){this.issue=reason;this.active=false}
 write(next){
  const valid=readLedger(string(next));
  this.data=valid;this.dirty=true;
  if(!this.active)return false;
  const raw=string(valid);
  try{
   if(this.storage.getItem(KEY)!==this.base){this.disable('另一扇窗口改过存档，已保留对方的修改。');return false}
   if(this.base!==raw)this.storage.setItem(KEY,raw);
   this.base=raw;this.dirty=false;return true;
  }catch{this.disable('这里写不进存档。');return false}
 }
 update(values){
  const slot=this.slot;
  return this.write({...this.data,[this.port.id]:{...slot,now:{...slot.now,...values}}});
 }
 choose(id){return this.write({...this.data,active:id})}
 options(values){return this.write({...this.data,settings:{...this.data.settings,...values}})}
 setRoute(port,now){
  const prev=this.data[port.id].now;
  return this.write({...this.data,active:port.id,[port.id]:{now,prev}});
 }
 undo(){
  const {prev}=this.slot;
  if(!prev)return false;
  return this.write({...this.data,[this.port.id]:{now:prev,prev:null}});
 }
}
