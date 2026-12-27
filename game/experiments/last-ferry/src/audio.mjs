import {SoundSystem} from '../../../src/audio/sound.ts';
export class Audio{
 constructor(){
  this.fx=new SoundSystem();
  this.fx.setVolume(.49);
  this.fx.setAmbient(true);
  this.awake=false;
 }
 set(on){this.on=on;this.fx.setMuted(!on)}
 unlock(){
  if(!this.on)return;
  try{this.fx.unlock();this.awake=true}catch{this.set(false)}
 }
 scene(name){
  this.fx.charge(false);
  this.fx.setAmbientScene(name);
 }
 ring(n=0){if(this.on&&this.awake)this.fx.purchase(n)}
 silence(){this.fx.charge(false)}
 play(g){
  if(!this.on||!this.awake)return;
  const a=this.fx;
  let hit=false,dust=false;
  for(const e of g.events){
   switch(e.type){
    case 'collapse':a.collapse(e.value);break;
    case 'shatter':if(!hit)a.shatter(e.value);hit=true;break;
    case 'collect':if(!dust)a.collect(e.value);dust=true;break;
    case 'dock':a.purchase(e.stop,e.stop>=3);break;
    case 'sail':a.comet();break;
    case 'wake':a.purchase(1);break;
   }
  }
  a.charge(g.sim.charging);
  if(g.sim.charging)a.updateCharge(g.sim.effectiveCaptured,g.sim.chargeTime);
 }
}
