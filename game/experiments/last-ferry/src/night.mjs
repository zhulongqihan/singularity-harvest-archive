import {$,ico,btn,tool,face,person,toast} from './ui.mjs';
import {clamp,W,H,dt,point,cancelHold,prettyTime,distance} from './field.mjs';
import {launchAt,result} from './lesson.mjs';
import {HarbourLight} from './light.ts';
import {backdrop,ferry,boat,stroke,shoreline,mark,route,tow,lightWake,drawSpray,constellations,glow,circle,amber,jade,cream,textAt} from './harbour.mjs';

const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1],KeyW:[0,-1],KeyA:[-1,0],KeyS:[0,1],KeyD:[1,0]};
export class Night{
 constructor(app){
  this.a=app;this.canvas=$('game');
  this.c=this.canvas.getContext('2d',{alpha:false});
  this.keys=new Set();
  const events={pointerdown:'down',pointermove:'move',pointerup:'up',pointercancel:'lost',lostpointercapture:'lost'};
  for(const [k,fn] of Object.entries(events))this.canvas.addEventListener(k,e=>this[fn](e));
 }
 get active(){return this.a.view===this&&!this.a.sheet}
 begin(study=null){
  this.study=study;this.demo=!!study?.demo;this.stopped=false;
  const {p,now,lines}=study||this.a;
  this.p=p;this.reset();this.playing=false;this.clock=0;this.t=0;
  this.g=new p.Game(now.role,lines,now.home);
  this.hint=p.snowy?point(339,195):point(290,339);
  this.pointer=point(this.g.sim.x,this.g.sim.y);
  this.keyboard=false;
  if(study)this.hint=point(study.frames[0].x,study.frames[0].y);
  if(this.demo){
   this.vertical=innerWidth<innerHeight;this.playing=true;this.countdown=45;this.pointer=study.frames[0];
   launchAt(this.g,this.pointer);
   this.playHud();
  }else this.readyHud();
  this.resize();
  if(!this.light)this.light=new HarbourLight(this.c);
  this.render();
 }
 role(){if(!this.playing)this.begin()}
 reset(){
  const id=this.hold;
  this.hold=null;this.on=false;this.lag=0;this.keys.clear();
  if(this.g)cancelHold(this.g);
  if(id!=null&&this.canvas.hasPointerCapture(id))this.canvas.releasePointerCapture(id);
  this.a.audio.silence();
 }
 leave(){this.reset();this.playing=false}
 resize(){
  if(!this.g||this.a.mode!=='crossing')return;
  const w=innerWidth,h=innerHeight,vert=w<h;
  if(this.playing&&this.vertical!==vert)this.suspend();
  this.vertical=vert;
  this.ang=vert?-Math.PI/2:0;
  const cw=vert?H:W,ch=vert?W:H;
  let top=0,foot=0;
  if(this.stopped){
   const head=document.querySelector('.lesson-hat'),tail=document.querySelector('.lesson-end');
   if(head&&tail){
    // Leave enough of the water visible to read all dock names above the recap.
    top=Math.max(0,head.offsetHeight-(vert?22:50));
    foot=Math.max(0,tail.offsetHeight-(vert?26:68));
   }
  }
  const s=Math.min(w/cw,Math.max(90,h-top-foot)/ch);
  const area=$('water');
  Object.assign(area.style,{width:(cw*s)+'px',height:(ch*s)+'px',top:((h+top-foot)*.5)+'px'});
  const ratio=clamp(Math.min(s*devicePixelRatio,1.85),.85,this.a.options.light?1:1.85);
  const k=Math.min(1.5,Math.ceil(ratio*4)/4);
  this.scale=s;
  this.canvas.width=Math.round(cw*k);this.canvas.height=Math.round(ch*k);
  this.base=backdrop(this.p,false,vert,k);
  this.c.setTransform(k,0,0,k,0,0);
  if(vert){this.c.translate(H,0);this.c.rotate(Math.PI/2)}
  if(this.light)this.render();
 }
 options(){this.resize();this.hudUpdate()}
 position(e){
  const b=this.canvas.getBoundingClientRect(),u=clamp((e.clientX-b.left)/b.width,0,1),v=clamp((e.clientY-b.top)/b.height,0,1);
  return this.vertical?point(v*W,(1-u)*H):point(u*W,v*H);
 }
 start(pt){
  this.pointer=pt;
  if(!this.playing){
   this.playing=true;this.keys.clear();this.lag=0;
   const s=this.g.sim;s.x=pt.x;s.y=pt.y;s.setPointer(pt.x,pt.y);
   this.playHud();
  }
  this.on=true;
 }
 down(e){
  if(this.demo||!this.active||this.hold!=null||this.on||e.button!==0||!e.isPrimary)return;
  if(this.vertical!==(innerWidth<innerHeight)){
   this.resize();if(!this.active)return;
  }
  e.preventDefault();
  $('stage').focus({preventScroll:true});
  this.hold=e.pointerId;this.canvas.setPointerCapture(e.pointerId);
  this.keyboard=false;this.start(this.position(e));
 }
 move(e){
  if(this.demo||!this.active||!e.isPrimary||this.keys.size)return;
  if(this.hold===e.pointerId||(!this.on&&e.pointerType==='mouse')){
   this.keyboard=false;this.pointer=this.position(e);
  }
 }
 up(e){
  if(e.pointerId!==this.hold)return;
  this.pointer=this.position(e);this.hold=null;this.on=false;
  if(this.canvas.hasPointerCapture(e.pointerId))this.canvas.releasePointerCapture(e.pointerId);
 }
 lost(e){if(e.pointerId===this.hold)this.suspend()}
 suspend(){if(this.active&&this.playing&&this.g.phase==='active')this.pause()}
 key(e){
  const k=e.code;
  if(this.demo){
   const command={KeyQ:'swap',KeyR:'restart',Space:'practice',Enter:'practice',Escape:'ticketBack',KeyP:'pause'}[k];
   if(command){e.preventDefault();if(!e.repeat)this.a.action(command)}
   return;
  }
  if(dirs[k]){
   e.preventDefault();
   if(this.hold!=null)return;
   if(!this.playing&&!this.keyboard)this.pointer={...this.hint};
   this.keys.add(k);this.keyboard=true;return;
  }
  if(e.repeat)return;
  if(k==='Space'){
   e.preventDefault();
   if(this.hold!=null||this.on)return;
   if(!this.playing&&!this.keyboard)this.pointer={...this.hint};
   this.keyboard=true;this.start(this.pointer);
  }
  if(k==='KeyQ'&&!this.playing)this.a.action('swap');
  if(k==='KeyR')this.a.action('restart');
  if(k==='KeyE'&&this.playing)this.act('wrap');
  if(k==='KeyP'||k==='Escape')this.playing||k==='KeyP'?this.pause():this.a.home();
  if(k==='KeyH'){this.reset();this.a.help()}
 }
 upKey(e){
  this.keys.delete(e.code);
  if(!this.demo&&e.code==='Space'&&this.hold==null)this.on=false;
 }
 pause(){
  if(this.stopped||this.g.phase!=='active')return;
  if(this.demo){this.lag=0;this.a.audio.silence()}else this.reset();
  this.a.panel('pause','船靠一会儿',
   '<p>'+this.p.name+' · '+this.p.people[this.g.role].name+'　还剩 '+this.g.free+' 趟</p>'+
   btn('close',ico('play')+(this.demo?'继续看':'继续开船'),'option picked')+
   (this.study?btn('ticketBack',ico('ticket')+'回到原船票','option'):'')+
   btn('restart',ico('again')+(this.demo?'重新看':'这晚重开'),'option')+btn('help',ico('log')+'怎么开船','option')+
   btn('settings',ico('settings')+'设置','option')+btn('home',ico('back')+'回渡口','option'));
 }
 resume(){this.lag=0;this.a.audio.scene('play');$('stage').focus({preventScroll:true});this.render()}
 act(id){
  const [key,val]=id.split('.');
  if(key==='pause')this.pause();
  const s=this.study;
  if(s){
   if(key==='practice')return this.a.study(s.i,this.g.role,false);
   if(key==='ticketBack')return this.a.action('sample.'+s.i);
   if(key==='guide')return this.a.study(s.i);
   if(this.demo)return;
  }
  if(key==='wrap'&&this.playing&&this.g.canWrap&&!this.on&&!this.g.sim.charging){
   this.g.wrap();this.end();
  }
  if(key==='origin'&&!this.playing&&!s){
   const docks=this.p.reachable(this.g.lines);
   this.a.panel('origins','从哪儿开船',docks.map(i=>btn('depart.'+i,this.p.docks[i].name+(i===this.g.home?ico('check'):ico('right')),'option'+(i===this.g.home?' picked':''))).join('')+(docks.length===1?'<p>先从厂门开一班。排好班后，沿线都能当作下一晚的起点。</p>':''));
  }
  if(key==='depart'&&!this.playing&&!s){
   if(!this.p.reachable(this.g.lines).includes(+val))return;
   this.a.book.update({home:+val});this.a.close();this.begin();$('stage').focus({preventScroll:true});
  }
 }
 audioIcon(){
  const q=$('night-sound');
  if(q){
   q.innerHTML=ico(this.a.options.sound?'sound':'mute');
   q.setAttribute('aria-label',this.a.options.sound?'关闭声音':'打开声音');
  }
 }
 top(play){
  const {p,g}=this;
  const who=person(g.role)+'<span><b>'+p.people[g.role].name+'</b><small>'+(this.study?(this.demo?'示范':'试开'):p.people[g.role].tag)+' · '+p.name+'</small></span>';
  return '<div class="night-top">'+(play&&!this.demo?'<div class="who">'+who+'</div>':btn('swap',who+ico('swap'),'who','title="换船工 Q"'))+
   '<div class="dial"><strong id="timer">20.0</strong><div><i id="remain"></i></div></div>'+
   '<div class="night-stats"><span id="sails">余 3 趟</span>'+btn('mute','','tool','id="night-sound"')+tool('pause','暂停 P')+'</div></div>';
 }
 readyHud(){
  const {p,g}=this;
  $('hud').innerHTML=this.top(false)+'<div class="night-bottom">'+
   (this.study?btn('ticketBack',ico('back')+'船票','plain'):btn('home',ico('back')+'渡口','plain'))+
   '<div class="instruction" id="tip"></div>'+
   (this.study?btn('guide',ico('play')+'看示范','plain'):btn('origin',ico('pin')+p.docks[g.home].name+ico('down'),'plain','title="换出发渡口"'))+'</div>';
  this.audioIcon();this.hudUpdate();
 }
 playHud(){
  $('hud').innerHTML=this.top(true)+'<div id="cut" hidden aria-hidden="true"></div><div class="night-bottom"><div id="matter"></div><div id="tip" class="instruction" role="status"></div>'+
   (this.demo?btn('practice','我来开'+ico('next'),'plain try'):btn('wrap',ico('check')+'收班','plain','id="wrap" title="提前收班 E" disabled'))+'</div>';
  this.audioIcon();this.hudUpdate();
 }
 switchLesson(){
  const s=this.study;
  if(this.playing&&!this.demo)return;
  const previous=this.stopped?{...result(this.p,this.g),tracks:this.g.routes.map(l=>l.track)}:null;
  this.a.study(s.i,1-this.g.role,this.demo,previous);
 }
 demoPoint(t){
  const {pointer:q,c,g,ang}=this;
  const ahead=this.study.frames.slice(g.t,g.t+40).filter(f=>f.on&&f.index===q.index);
  if(ahead.length>1)stroke(c,ahead,'#ffefcecf',2.9,[3,8]);
  const z=q.on?34:26,rad=z+Math.sin(t*5)*2;
  const color=q.on?'#fff8da':'#7eede4';
  circle(c,q.x,q.y,rad,'#091a21cc',5);
  circle(c,q.x,q.y,rad,color,2.5);
  if(q.on)circle(c,q.x,q.y,5.5,'#fff9d4');
  const m=this.vertical?{x:q.x+65,y:q.y}:{x:q.x,y:q.y+(q.y<159?61:-61)};
  const caption=this.countdown?'从这里开始':q.left>96&&q.until>60?'等 '+(q.until/60).toFixed(1)+' 秒':q.word;
  textAt(c,m.x,m.y,caption,this.scale<.71?27:20,color,ang);
 }
 demoEnd(){
  this.stopped=true;this.playing=false;
  this.reset();
  const {g,p,study:s}=this,now=result(p,g);
  const line=out=>{
   const report=out.stops.join('　/　')||out.reason;
   return '<div class="lesson-line pilot-'+out.role+'"><b>'+p.people[out.role].name+'</b><span>'+report+'</span></div>';
  };
  const title=now.wings?now.wings+' 只星蛾上了船':now.wakes?'借了 '+now.wakes+' 道浪':'从'+p.docks[g.home].name+'出发';
  $('hud').innerHTML='<div class="lesson-hat">'+btn('ticketBack',ico('back')+'船票','plain')+
   '<b>'+(s.previous?'同一笔，两条船':title)+'</b>'+btn('restart',ico('again')+'再看','plain')+'</div>'+
   '<div class="lesson-end">'+(s.previous?line(s.previous):'')+line(now)+
   '<div class="run-again">'+btn('swap',ico('swap')+'换'+p.people[1-g.role].name+'开','secondary')+
   btn('practice','我来开'+ico('next'),'cta')+'</div></div>';
  this.resize();
 }
 activeAim(){
  const g=this.g;
  return g.sim.charging&&!g.fuse&&!g.voyage&&g.free&&g.whistle<0?g.aim:g.fuse?.plan;
 }
 hudUpdate(){
  if(this.stopped)return;
  const {p,g}=this;
  const put=(key,v)=>{const q=$(key);if(q&&q.textContent!==v)q.textContent=v};
  const tip=$('tip');if(!tip)return;
  const hints=this.a.options.hints;
  if(!this.playing){
   tip.hidden=!hints&&!this.study;
   if(this.study)put('tip','从'+p.docks[g.home].name+'试开 · 不改原班次');
   else if(hints)put('tip',g.role?'按住画弯，渡口亮了就松手':'按住蓝星，渡口亮了就松手');
   return;
  }
  put('timer',prettyTime(g.left));$('remain').style.transform='scaleX('+(g.left/p.TIDE)+')';
  $('timer').classList.toggle('hot',g.left<240);
  put('sails','余 '+g.free+' 趟');
  put('matter',g.sim.charging?'拢了 '+g.mass+' 颗':'到 '+g.aboard+' 站');
  const lock=!(g.canWrap&&!this.on&&!g.sim.charging&&g.readyLines);
  if(!this.demo&&$('wrap').disabled!==lock)$('wrap').disabled=lock;
  if(this.demo){
   const f=this.pointer;
   const count=f.on&&f.left>64&&f.word==='按住'?' '+Math.ceil(f.left/60):'';
   put('matter',this.countdown?'起手位置':f.word+count);
  }
  const aim=this.activeAim(),marks=aim?.stops;
  const cut=$('cut');
  if(cut&&p.snowy&&g.basin){
   const b=g.basin;
   const active=g.t-b.start<115;
   if(cut.hidden===active)cut.hidden=!active;
   const image=g.t>=b.launch?'pour':'fill';
   if(cut.dataset.stage!==image)cut.dataset.stage=image;
  }
  let word='',who=null,tone='';
  if(g.whistle>=0||g.left===0&&!g.voyage)word='收班了';
  else if(aim){
   if(marks?.length){word=marks.map(z=>p.docks[z.id].name).join(' → ');tone='hot'}
   else if(hints)word=g.mass<2?'再靠近一些，至少两颗蓝星':aim.why==='shoal'?'有浅滩，挪开一点':'向另一处渡口试试';
  }else if(g.basinTip&&hints){word=g.basinTip;who=1;tone='mint'}
  else if(g.notice&&(hints||g.notice.kind!=='plain')){
   word=g.notice.note;
   const call=g.people.at(-1);if(call&&p.docks[call.id].line===word)who=call.id;
   if(g.notice.kind==='bad')tone='bad';
  }else if(hints)word=g.voyage?'船在路上':g.readyLines?'再开一趟，或收班留条线':'往蓝星多的地方按住';
  if(this.demo&&this.countdown){word='看光圈 · 点头像换人试同一笔';tone='mint'}
  if(cut&&!cut.hidden)who=null;
  if(word!==tip.dataset.hint||String(who)!==tip.dataset.who){
   tip.dataset.hint=word;tip.dataset.who=who;tip.className='instruction '+tone;
   tip.innerHTML=(who!==null&&(!cut||cut.hidden)?face(who):'')+'<span>'+word+'</span>';
  }
 }
 tick(){
  if(this.demo){
   if(this.countdown>0){this.countdown--;return}
   const f=this.study.frames[this.g.t];
   this.pointer=f||this.pointer;this.on=!!f?.on;
   this.g.tick(this.pointer);return;
  }
  if(this.keys.size){
   const v=[0,0];
   for(const k of this.keys){const d=dirs[k];v[0]+=d[0];v[1]+=d[1]}
   let [x,y]=this.vertical?[v[1],-v[0]]:v;
   const f=7.3/Math.max(1,Math.hypot(x,y));
   this.pointer=point(clamp(this.pointer.x+x*f,34,W-34),clamp(this.pointer.y+y*f,75,H-55));
  }
  if(this.playing)this.g.tick({...this.pointer,on:this.on});
 }
 frame(delta){
  if(this.stopped)return;
  this.clock+=delta;this.lag+=delta;
  while(this.lag+1e-9>=dt){
   this.lag-=dt;this.tick();
   if(this.playing)this.a.audio.play(this.g);
   if(this.g.phase==='done'||(this.demo&&this.g.t>=this.study.frames.length&&!this.g.voyage&&!this.g.fuse)){this.end();return}
  }
  this.hudUpdate();this.render();
 }
 end(){
  if(this.demo){this.demoEnd();return}
  this.reset();
  const g=this.g;this.playing=false;
  if(!g.readyLines){
   this.a.panel('empty','还没靠上岸',
    '<p>'+ (g.mistakes.includes('撞浅滩了，换个角度')?'那片浅滩挡住了船。':'这一晚，渡口的灯还亮着。')+'</p>'+
    '<p>试试从蓝星聚在一起的地方按住，往一座码头挪。看到金线接上，再松手。</p>'+
    '<div class="endrow">'+btn('home','回渡口','secondary')+btn('restart','再开一晚 '+ico('again'),'cta')+'</div>');
   return;
  }
  this.a.dawn({run:g,trial:this.study});
 }
 render(){
  const {g,p,c,ang:a,vertical:v}=this;
  const still=this.a.options.still,t=still?0:this.clock;
  const aim=this.activeAim();
  const hits=new Set(aim?.stops.map(q=>q.id));
  const compact=this.scale<.71;
  const water=()=>{
   c.save();c.resetTransform();c.drawImage(this.base,0,0);c.restore();
   if(!this.stopped)for(const [i,l] of g.lines.entries()){
    route(c,l.track,i?'#95eccc8c':'#ffbf7399',2.2,[4,7],-t*14);
    const w=g.wakes[i];lightWake(c,p,w,g.awake.has(i),t,g.borrowed.has(i));
    boat(c,w,l.role,58,.77);
   }
   if(this.stopped){
    const prev=this.study.previous;
    for(const role of [0,1]){
     const paths=role===g.role?g.routes.map(l=>l.track):prev?.tracks||[];
     for(const tr of paths)route(c,tr,role?'#7df4db':'#ffc16a',role?5.6:6.5,role?[12,9]:[]);
    }
   }else for(const l of g.routes)stroke(c,l.track.pts,'#fdcf8677',1.7);
   p.docks.forEach((_,i)=>shoreline(c,p,i,a,1,hits.has(i)||g.origin===i,compact?1.04:1));
   if(aim)tow(c,g,p,aim,t);
   if(!this.stopped)drawSpray(c,g,t,still);
  };
  if(this.stopped)water();
  else this.light.play(g.sim,t,this.a.options.light,still,water);
  if(!this.stopped)constellations(c,g,a,t);
  if(aim?.stops.length){
   stroke(c,p.sub(aim.path,0,aim.stops.at(-1).d),'#ffe491',2.5,[6,9],-t*56);
  }
  if(!this.playing&&!this.stopped&&(this.a.options.hints||this.study)){
   const q=this.keyboard?this.pointer:this.hint;
   const z=26+3*Math.sin(t*3.4);
   if(!g.lines.length||this.keyboard||this.study){
    circle(c,q.x,q.y,z,'#aceeffa3',1.6);circle(c,q.x,q.y,z+3,'#b2f3ff60',1.3);
    if(!this.keyboard)textAt(c,q.x+(v?43:0),q.y+(v?0:45),'按住',compact?25:19,cream,a);
   }
  }
  if(this.keyboard){
   const q=this.pointer;circle(c,q.x,q.y,12,'#fff2c5',2);
  }
  ferry(c,g.ship,g.role,a,t,g.voyage?125:this.playing?137:166,!g.voyage);
  p.docks.forEach((_,i)=>{
   const kind=this.stopped?0:hits.has(i)?1:g.visited.has(i)&&i!==g.home?2:g.origin===i?4:0;
   mark(c,p,i,a,kind,g.origin===i&&!g.voyage?1.56:1,compact?1.15:1);
  });
  if(this.demo&&!this.stopped)this.demoPoint(t);
  if(aim&&g.mass>=2&&aim.stops.length){
   const q=p.docks[aim.stops.at(-1).id];
   circle(c,q.x,q.y,12+3*Math.sin(t*4),amber,3);
  }
 }
}
