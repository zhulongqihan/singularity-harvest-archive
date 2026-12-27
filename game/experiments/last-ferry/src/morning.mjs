import {$,btn,tool,ico,toast,face,download} from './ui.mjs';
import {getDay,via,firstGuest,dest,entryWords,doneWords,transferLabel,difference,sailing,toPier} from './passengers.mjs';
import {Chart} from './chart.mjs';
import {proposed,passageFile} from './ledger.mjs';
import {clamp} from './field.mjs';

const tone=['一','二','三'];
const anyWords=(d,ids)=>ids.map(i=>d.p.docks[i].name).join('、');
function score(d){return d.open.length*3+d.direct+d.moths.filter(m=>m.dock!==null).length}
function stillFrame(el,id,page){
 const sheet=id===3?'keeper':id===1?'zhou':page?'town':'waiting';
 const n=[0,2,4,5].indexOf(id);
 const [cols,rows,x,y]=sheet==='town'?[4,3,n,page-1]:sheet==='waiting'?[2,2,n%2,Math.floor(n/2)]:[2,2,page%2,Math.floor(page/2)];
 el.style.backgroundImage='var(--'+sheet+')';
 el.style.backgroundSize=(cols*100)+'% '+(rows*100)+'%';
 el.style.backgroundPosition=(100*x/(cols-1))+'% '+(100*y/(rows-1))+'%';
}
export class Morning{
 constructor(a){this.a=a}
 begin({incoming,run,guest,prior,trial}={}){
  this.trial=trial;
  const base=trial?.now||this.a.now;
  this.incoming=incoming;this.run=run;
  this.p=incoming?.p||trial?.p||this.a.p;
  this.before=getDay(this.p,prior||trial?.now||this.a.book.data[this.p.id].now);
  this.time=0;this.startAt=0;this.hold=null;this.playing=true;this.pausedAt=null;
  this.pick=run?.best||0;
  this.guest=guest??incoming?.now.guest??base.guest;
  this.chosen=false;
  if(run)this.offerPick(this.pick);
  else {
   this.after=getDay(this.p,incoming?.now||this.a.now);
   this.diff=difference(this.before,this.after);
   this.front=true;this.blend=prior?0:1;
  }
  this.tiles();
  this.refresh();this.frame(0);
 }
 get day(){return this.front?this.after:this.before}
 get picking(){return !!(this.run||this.incoming)}
 offerPick(i,slot){
  this.pick=i;
  const current=this.trial?.now||this.a.now,trip=this.run.routes[i],project=n=>getDay(this.p,proposed(this.p,current,trip,n));
  if(current.lines.length<2)this.slot=current.lines.length;
  else if(slot!=null)this.slot=slot;
  else this.slot=score(project(1))>=score(project(0))?1:0;
  this.after=project(this.slot);
  this.front=false;this.blend=0;
  this.diff=difference(this.before,this.after);
  if(!this.chosen)this.guest=firstGuest(this.before,this.after,this.guest);
 }
 tiles(){
  const a=this.a,p=this.p,run=this.run;
  const top=btn('backPort',ico('back')+(this.incoming||this.trial?'船票':'渡口'),'unframed')+
   '<div class="title-inset"><span class="city-name">'+p.name+'</span>'+
    btn('backup','临时'+ico('save'),'save-window','title="只在本窗口有效，另存航图" aria-label="只在本窗口有效，另存航图"')+
    '<i></i><span id="time-word"></span></div>'+
   '<div class="row">'+(this.trial?btn('againTrial',ico('again')+'再试','unframed'):!this.picking&&a.book.slot.prev?btn('undo',ico('undo')+'撤回','unframed','title="撤回最近一次排班"'):'')+
   (!this.picking?tool('backup','另存或读入航图','save'):tool('compareHelp','说明','log'))+'</div>';
  const select=run?
   '<div class="selector" id="pencil"></div><div class="selector" id="slots"></div>':
   this.incoming?'<div class="cardtitle"><span>'+this.incoming.name+'</span>'+
    (this.incoming.index!=null?btn('demo.'+this.incoming.index,ico('play')+'看开法','watch-how'):'')+'</div>':
   '<div class="schedule" id="saved-lines"></div>';
  const board='<div class="film"><div id="scene" aria-hidden="true"></div><div class="rider">'+
   '<div class="character-nav">'+tool('prevGuest','上一位乘客','left')+btn('people','','guest','id="guest" title="换一位乘客"')+tool('nextGuest','下一位乘客','right')+'</div>'+
   '<p id="saying"></p><div id="beat"></div></div></div>';
  const button=this.picking?
   btn('peek',ico('eye')+(this.incoming?'按住看原样':'按住看明早'),'secondary','id="peek" aria-pressed="false"')+
   btn('install',(this.trial?'另存船票':this.incoming?'用这张':'排这班')+ico(this.trial?'save':'check'),'cta'):
   btn('ending',ico('moon')+'收灯','secondary')+btn('start','再开一夜'+ico('next'),'cta');
  $('morning').innerHTML='<header id="quay-top">'+top+'</header>'+
   '<div class="banks"><div class="quay-map">'+
   '<div id="chart-frame"><canvas id="chart" aria-label="早班航图，点击渡口选择下一晚的出发地"></canvas></div>'+
   '<div class="trailer">'+btn('watch',ico('pause'),'tool','id="watch" aria-label="暂停早班"')+
   '<input aria-label="早班回放进度" id="reel" min="0" max="1000" value="0" type="range">'+
   '<b id="beat-label"></b>'+tool('replay','重放这班船','again')+'</div></div>'+
   '<aside class="quay-side">'+board+'<div class="choices">'+select+
   '<div id="effect"></div></div><div class="commit">'+button+'</div></aside></div>';
  $('morning').classList.toggle('edit',!!run);
  this.chart=new Chart($('chart'),p);
  $('reel').addEventListener('input',e=>{
   this.playing=false;this.elapsed=(+e.target.value/1000)*this.trip.length;
   this.watchIcon();this.frame(0);
  });
  $('chart').addEventListener('click',e=>{
   const k=this.chart.locate(e);
   if(k<0)return;
   if(this.picking){if(!this.pausedAt)this.chooseGuest(k);return}
   if(!this.day.ports.includes(k)){toast('厂门暂时到不了'+this.p.docks[k].name);return}
   this.setHome(k);
  });
  if($('peek')){
   const q=$('peek');
   q.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||this.hold!=null)return;
    e.preventDefault();this.hold=e.pointerId;q.setPointerCapture(e.pointerId);this.preview(true);
   });
   for(const k of ['pointercancel','lostpointercapture','pointerup'])q.addEventListener(k,e=>{if(e.pointerId===this.hold)this.release()});
   q.addEventListener('keydown',e=>{if(['Space','Enter'].includes(e.code)){e.preventDefault();if(!e.repeat)this.preview(true)}});
   q.addEventListener('blur',()=>this.release());
  }
 }
 refresh(){
  this.scene='';this.elapsed=0;this.lastCue='';this.playing=true;
  this.trip=sailing(this.day,this.guest);
  $('guest').innerHTML=this.p.residents[this.guest]+ico('down');
  this.watchIcon();
  this.describe();
 }
 describe(){
  const {before:a,after:b,run,p,guest:i,day:d,diff,front}=this;
  $('time-word').textContent=run?(front?'明早预演':this.trial?'试排班':'今晚排班'):this.incoming?(front?'旧船票':'现有班次'):'早班';
  $('morning').classList.toggle('previewing',this.picking&&this.front!==!!this.incoming);
  const hand=(s,k)=>btn('trip.'+k,'第'+tone[k]+'趟','tab'+(k===this.pick?' on':''),'aria-pressed="'+(k===this.pick)+'"');
  if(run){
   const l=run.routes[this.pick];
   $('pencil').innerHTML='<div class="pick-label">'+(run.routes.length>1?run.routes.map(hand).join(''):'<span class="ribbon">今夜航线</span>')+'</div>'+
    '<div class="road">'+this.routeName(l)+'</div>';
   $('slots').innerHTML=a.lines.length===2?'<div class="slots-label">停哪一班</div><div class="slot-row">'+
    a.lines.map((x,k)=>btn('slot.'+k,'<span>'+tone[k]+'班</span><small>'+this.slotName(x)+'</small>','slot'+(this.slot===k?' on':''),'aria-pressed="'+(this.slot===k)+'"')).join('')+'</div>':'';
  }else if(!this.incoming){
   $('saved-lines').innerHTML=d.lines.map((l,j)=>'<div><i class="linekey line'+j+'"></i><span>'+this.routeName(l)+'</span></div>').join('');
  }
  const connection=p.docks[i].name+' → '+p.docks[toPier[i]].name;
  $('beat').innerHTML='<span>'+connection+'</span><em>'+(this.picking?via(a,i)+' → '+via(b,i):via(d,i))+'</em>';
  let facts='';
  if(this.picking){
   const items=[];
   if(diff.dim.length)items.push(anyWords(a,diff.dim)+'停船');
   if(diff.lit.length&&!diff.dim.length)items.push(anyWords(b,diff.lit)+'开船');
   if(a.light?.id!==b.light?.id)items.push(b.light?'灯挂在'+p.docks[b.light.id].name:'灯还在手里');
   if(diff.moved.length)items.push(diff.moved.length+' 只星蛾换地方');
   if(diff.moved.length>=2&&items.length>=3)items.splice(1,1);
   if(!items.length){
    const lost=p.pathsLost(a.lines,b.lines);
    if(lost.length)items.push(lost.length+' 对渡口不再相通');
    else if(a.direct!==b.direct)items.push('直达的渡口从 '+a.direct+' 对变成 '+b.direct+' 对');
    else items.push('沿线不停船，尾流会跟着新线走');
   }
   facts=btn('compare',items.slice(0,2).join(' · ')+ico('right'),'impact');
  }else{
   facts=btn('startAt',ico('pin')+'下次从'+p.docks[this.a.now.home].name+'出发'+ico('down'),'impact');
  }
  $('effect').innerHTML=facts;
 }
 routeName(q){return this.p.routeStops(q).map(i=>'<span class="stopname">'+this.p.docks[i].name+'</span>').join('<wbr> · ')}
 slotName(q){
  const names=this.p.routeStops(q).map(i=>this.p.docks[i].name);
  if(names.length>3)return names[0]+'→'+names.at(-1)+'　'+names.length+'站';
  return names.join('·');
 }
 watchIcon(){
  const q=$('watch');if(!q)return;
  q.innerHTML=ico(this.playing?'pause':'play');q.setAttribute('aria-label',this.playing?'暂停早班':'继续早班');
 }
 frame(dt){
  const previous=this.blend;
  this.time+=dt;
  const d=this.front?1:-1;
  this.blend=this.a.options.still?+this.front:clamp(this.blend+d*dt*1.56,0,1);
  if(this.playing)this.elapsed+=dt;
  else if(dt&&previous===this.blend)return;
  const trip=this.trip;
  if(this.elapsed>=trip.length&&this.playing){
   this.elapsed=trip.length;this.playing=false;this.watchIcon();
  }
  const f=trip.sample(this.elapsed);
  const key=this.guest+':'+f.page;
  if(key!==this.scene){
   this.scene=key;stillFrame($('scene'),this.guest,f.page);
   let s=f.arrived?doneWords[this.guest]:entryWords[this.guest];
   if(!trip.path)s=['他呵了呵冻僵的手。','“葱花就先不放了。”','她蹲在雪地里练字。','他把票又折了一道。','她把书翻回第一页。','他用鼓槌敲着船桩。'][this.guest];
   if(f.switching)s=this.guest===3?'衣袖一紧。他回头，挂上灯。':this.guest===1?'腾出手来，赶下一班。':'换个船头，再走一程。';
   $('saying').textContent=s;
  }
  if(this.lastCue!==f.action){
   this.lastCue=f.action;$('beat-label').textContent=f.action;
   if(dt&&this.playing&&['change','ashore','arrive'].includes(f.stage))this.a.audio.ring(f.index+2);
  }
  $('reel').value=Math.round(1000*this.elapsed/trip.length);
  this.chart.draw(this,f);
 }
 preview(value){
  if(!this.picking)return;
  const front=this.incoming?!value:value;
  if(this.front===front)return;
  if(value)this.pausedAt={elapsed:this.elapsed,playing:this.playing};
  this.front=front;this.startAt=this.time;
  this.elapsed=value?0:this.pausedAt?.elapsed||0;
  this.playing=value||!!this.pausedAt?.playing;
  if(!value)this.pausedAt=null;
  this.scene='';this.lastCue='';
  this.trip=sailing(this.day,this.guest);
  $('peek').setAttribute('aria-pressed',String(value));
  $('peek').innerHTML=ico('eye')+(value?'松开还原':this.incoming?'按住看原样':'按住看明早');
  $('time-word').textContent=this.run?(front?'明早预演':this.trial?'试排班':'今晚排班'):front?'旧船票':'现有班次';
  $('morning').classList.toggle('previewing',value);
  this.watchIcon();this.frame(0);
 }
 release(){
  const q=$('peek'),id=this.hold;this.hold=null;
  if(id!=null&&q?.hasPointerCapture(id))q.releasePointerCapture(id);
  if(this.a.mode==='morning')this.preview(false);
 }
 leave(){this.release();this.chart=null}
 resize(){this.chart.resize();this.frame(0)}
 suspend(){this.release()}
 upKey(e){if(e.code==='Space'||e.code==='Enter')this.release()}
 key(e){
  const k=e.code;
  if(k==='Space'){
   e.preventDefault();
   if(!e.repeat)this.picking?this.preview(true):this.act('watch');
  }
  if(e.repeat)return;
  if(k==='Escape')this.act('backPort');
  else if(k==='Enter'&&this.hold==null)this.picking?this.act('install'):this.a.action('start');
  else if(k==='ArrowLeft'||k==='ArrowRight')this.act(k==='ArrowLeft'?'prevGuest':'nextGuest');
  else if(k==='KeyR')this.act('replay');
  else if(this.run&&/^Digit[123]$/.test(k)&&this.run.routes[k.at(-1)-1])this.act('trip.'+(k.at(-1)-1));
 }
 setHome(i){
  this.a.book.update({home:i});this.a.apply();this.describe();this.frame(0);
  toast('下一晚，从'+this.p.docks[i].name+'开船。',1600);
 }
 chooseGuest(i){
  this.chosen=true;this.guest=i;
  this.refresh();this.frame(0);
 }

 act(id){
  const [name,arg]=id.split('.'),k=+arg,a=this.a,p=this.p;
  if((this.hold!=null||this.pausedAt)&&name!=='peek')return;
  switch(name){
   case 'watch':
    this.playing=!this.playing;
    if(this.elapsed===this.trip.length)this.elapsed=0;
    this.watchIcon();this.frame(0);break;
   case 'replay':this.elapsed=0;this.playing=true;this.watchIcon();this.frame(0);break;
   case 'prevGuest':case 'nextGuest':this.chooseGuest((this.guest+(name==='prevGuest'?5:1))%6);break;
   case 'guest':a.close();this.chooseGuest(k);break;
   case 'people':
    a.panel('people','跟谁上船',p.residents.map((n,i)=>btn('guest.'+i,
     '<span class="row">'+face(i)+'<b>'+n+'</b><small>'+dest[i]+'</small></span><i>'+via(this.day,i)+'</i>','option'+(this.guest===i?' picked':''))).join(''));break;
   case 'slot':case 'trip':
    if(!this.run)return;
    if(name==='slot')this.offerPick(this.pick,k);else this.offerPick(k);
    this.refresh();this.frame(0);break;
   case 'againTrial':if(this.trial)a.study(this.trial.i,this.trial.now.role,false);break;
   case 'backPort':
    if(this.trial){a.action('sample.'+this.trial.i);break}
    if(this.incoming){a.home();a.archive()}
    else if(this.run)a.panel('discard','这趟船留不留',
     '<p>回渡口会放弃今夜刚走出的航线。以前排过的班照常开。</p><div class="endrow">'+btn('home','放弃今夜','secondary')+btn('close','回来排班','cta')+'</div>');
    else a.home();break;
   case 'install':{
    if(!this.picking)return;
    const prior=this.before.s,now={...this.after.s,guest:this.guest};
    if(this.trial){
     download(new Blob([passageFile(p,now)],{type:'application/json'}),'试开的船票-'+p.name+'.json');
     toast('可在「旧船票」中读入，原来的班次还在。');return;
    }
    const same=JSON.stringify(prior.lines)===JSON.stringify(now.lines)&&prior.role===now.role&&prior.home===now.home&&prior.night===now.night;
    if(!same)a.book.setRoute(p,now);else if(p!==a.p)a.book.choose(p.id);
    a.audio.ring(3);
    a.dawn({prior,guest:this.guest});
    toast(same?'这班已经在开。':a.book.active?'排好了。下次回来还在。':'已排班。关窗前请另存航图。',1700);break;
   }
   case 'startAt':
    a.panel('startAt','从哪儿再开一夜',this.day.ports.map(i=>btn('setHome.'+i,p.docks[i].name+ico(i===a.now.home?'check':'right'),'option'+(i===a.now.home?' picked':''))).join(''));break;
   case 'setHome':a.close();this.setHome(k);break;
   case 'compareHelp':
    a.panel('compareHelp',this.run?'排一班早船':'一张旧船票',
     '<p>'+(this.trial?'这次试开不会改变原有班次。挑一趟，另存为船票。想把它用在自己的河上，去旧船票里读入。':this.run?'一晚可以开三趟，只挑一趟排进早班。两班都满时，先选停掉哪一班。按住「看明早」试走，松开就能回到原来的航图。':'按住「看原样」能比较这条河现在的班次。选「用这张」才会替换，之后可以撤回一次。')+'</p>'+
     '<p>点乘客名字能换个人，拖动回放看谁在半路下船。点航线下方的变化，能看齐六位乘客和四只星蛾。</p><div class="endrow">'+btn('compare','看变化','secondary')+btn('close','知道了','cta')+'</div>');break;
   case 'compare':this.comparison();break;
  }
 }
 comparison(){
  const a=this.before,b=this.after,p=this.p;
  const each=(d,v)=>v.dock!==null?p.docks[v.dock].name:v.visible?p.docks[d.light.id].name+'的灯旁':'河里的蓝星';
  const moths=new Map();
  for(const m of a.moths){
   const n=b.moths[m.i],before=each(a,m),after=each(b,n);
   if(!m.visible&&!n.visible)continue;
   const label=before===after?'仍在'+after:before+' → '+after;
   moths.set(label,(moths.get(label)||0)+1);
  }
  const rows=p.residents.map((name,i)=>btn('guest.'+i,'<b>'+name+'<small>'+p.docks[i].name+' → '+p.docks[toPier[i]].name+'</small></b><i>'+via(a,i)+' → '+via(b,i)+'</i>','option'+(via(a,i)!==via(b,i)?' picked':''))).join('');
  this.a.panel('compare','哪一班变了','<p>全城共十五对渡口。直达 '+a.direct+' → '+b.direct+' 对，能通船 '+a.open.length+' → '+b.open.length+' 对。</p>'+
   (moths.size?'<h3>星蛾</h3>'+[...moths].map(([s,n])=>'<div class="row"><em>'+n+' 只</em>'+s+'</div>').join(''):'')+
   '<h3>乘客</h3>'+rows+'<div class="endrow">'+btn('close','回到航图','cta')+'</div>');
 }
}

