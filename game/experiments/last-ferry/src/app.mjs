import {$,art,btn,ico,tool,show,toast,download,safe} from './ui.mjs';
import {ports} from './rules.mjs';
import {Ledger,rawLines,readPassage,passageFile,LIMIT} from './ledger.mjs';
import {Audio} from './audio.mjs';
import {library,lesson,ticket} from './lesson.mjs';
const notes=['陆师傅的一条直线，停在灯塔。','去戏台，正好在澡堂换船。','菜场也住了两只。再从灯塔按夜校试试。','同一段水，有两道顺风浪。','云姨借两道浪，一笔串起六个渡口。','留着直达的长线，也捎上了两只。','先到澡堂，守灯人把灯挂了起来。','同一位守灯人，这次从菜场换船。','灯塔发船，按住夜校，看看能不能到戏台。'];
export class App{
 constructor(){
  this.book=new Ledger();
  this.audio=new Audio();
  this.mode='home';this.sheet='';
  this.dialog=$('dialog');
  this.reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(!this.book.base&&this.reduce)this.book.data.settings.still=true;
  this.apply();
  for(const key of ['lu','yun','cast','night','day','finish','logo','town','waiting','keeper','zhou']){
   if(art[key])document.documentElement.style.setProperty('--'+key,'url("'+art[key]+'")');
  }
  for(let i=0;i<40;i++){
   const q=document.createElement('i');
   q.style.cssText='--x:'+(i*13.24)%106+'vw;--d:'+(1+(i*17%10)*.21)+'px;--a:'+(i%8+1)*.069+';--v:'+(7+i%9)+'s;--delay:-'+i*3.85+'s';
   $('snowfall').append(q);
  }
 }
 get p(){return this.book.port}
 get now(){return this.book.now}
 get options(){return this.book.data.settings}
 get lines(){return rawLines(this.p,this.now)}
 attach(views){
  this.views=views;
  const listen=(obj,name,call,opts)=>obj.addEventListener(name,call,opts);
  listen(document,'click',e=>{
   const q=e.target.closest('[data-a]');
   if(q&&!q.disabled&&!q.closest('[hidden]'))this.action(q.dataset.a,q);
  });
  // A held finger can finish over a newly opened pause sheet after a rotation.
  // Native keyboard and accessibility activations have detail=0 and no pointer.
  let pressed=null;
  const source=e=>e.target.closest('button[data-a]')||e.target;
  listen(document,'pointerdown',e=>{
   if(e.isPrimary)pressed=source(e);
   this.audio.unlock();
  },{capture:true,passive:true});
  listen(document,'pointercancel',e=>{if(e.isPrimary)pressed=null},true);
  listen(document,'click',e=>{
   if(!e.detail)return;
   const q=source(e);
   if(q!==pressed&&(q===this.dialog||q.matches('button[data-a]'))){
    e.preventDefault();e.stopImmediatePropagation();
   }
   pressed=null;
  },true);
  listen(document,'keydown',e=>this.key(e));
  listen(document,'keyup',e=>{this.view?.upKey?.(e)});
  listen(window,'blur',()=>{this.view?.suspend?.();this.audio.scene('paused')});
  listen(document,'visibilitychange',()=>{
   if(document.hidden){this.view?.suspend?.();this.audio.scene('paused')}
   else this.setSoundScene();
  });
  listen(window,'focus',()=>this.setSoundScene());
  listen(window,'pagehide',()=>this.view?.suspend?.());
  listen(window,'resize',()=>this.view?.resize?.());
  listen(document,'contextmenu',e=>e.preventDefault());
  listen(this.dialog,'click',e=>{
   if(e.target===this.dialog){
    const b=this.dialog.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)this.dismiss();
   }
  });
  listen(this.dialog,'cancel',e=>{e.preventDefault();this.dismiss()});
  listen($('file'),'change',()=>this.importFile());
  this.home();
  let last=0;
  const frame=t=>{
   const dt=Math.max(0,Math.min(125,t-(last||t)))/1000;last=t;
   if(this.view&&!this.sheet&&!document.hidden)this.view.frame(dt);
   requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
 }
 apply(){
  this.audio.set(this.options.sound);
  document.documentElement.classList.toggle('still',this.options.still);
  $('stage').classList.toggle('limited',!this.book.active);
  $('save-note').hidden=this.book.active||this.mode==='morning';
 }
 setSoundScene(){
  this.audio.scene(this.sheet||document.hidden?'paused':this.mode==='home'?'title':this.mode==='crossing'?'play':'tree');
 }
 enter(mode){
  if(this.sheet)this.close();
  this.view?.leave?.();
  this.mode=mode;this.view=this.views[mode];
  $('stage').focus({preventScroll:true});
  $('toast').hidden=true;
  this.apply();show(mode);this.quick();this.setSoundScene();
 }
 quick(){
  const on=this.options.sound;
  $('quick').innerHTML=this.mode==='home'?tool('mute',on?'关闭声音':'打开声音',on?'sound':'mute')+tool('settings','设置'):'';
  this.view?.audioIcon?.();
 }
 home(){
  this.enter('home');
  this.cover();
 }
 cover(){
  const role=this.now.role,p=this.p,s=this.now;
  $('home').dataset.role=role;
  $('home').classList.toggle('river',!p.snowy);
  $('location').innerHTML=ico('pin')+p.name+ico('down');
  $('story').textContent=s.closed?'“又来啦。老地方上船？”':s.lines.length?
    (role?'“昨夜那道浪，还在呢。”':'“咱们的船，天亮了也开。”'):
    (role?'“绕个弯吧。顺道捎上他。”':'“再等一会儿。那边还有人。”');
  $('actions').innerHTML=btn('start',(s.closed?'再开一夜':'开夜班')+ico('next'),'board')+
   (s.lines.length?btn('morning',ico('sun')+'看早班','dawn-link'):this.book.slot.prev?btn('undo',ico('undo')+'撤回换班','dawn-link'):'');
  $('deck').innerHTML=btn('archive',ico('ticket')+'旧船票')+btn('help',ico('log')+'怎么开船');
  const next=p.people[1-role];
  $('ferryman').innerHTML='<span><strong>'+p.people[role].name+'</strong><small>'+(role?'篷船 · 随手画弯':'快船 · 松手直航')+'</small></span>'+ico('swap');
  $('ferryman').title='换'+next.name+'　Q';
  $('ferryman').setAttribute('aria-label',p.people[role].name+'当班，换'+next.name);
  this.apply();
 }
 action(id,q){
  this.audio.unlock();
  const [key,n]=id.split('.');
  switch(key){
   case 'close':return this.dismiss();
   case 'home':return this.home();
   case 'ports':return this.portList();
   case 'port':
    this.close();this.book.choose(n);this.cover();this.audio.ring(1);return;
   case 'swap':
    if(this.mode==='crossing'&&this.view.study)return this.view.switchLesson();
    if(this.mode==='crossing'&&this.view.playing)return;
    this.book.update({role:1-this.now.role});this.audio.ring(1);this.apply();
    if(this.mode==='home')this.cover();else this.view?.role?.();return;
   case 'restart':
    if(this.mode==='crossing'&&this.view.study){
     const s=this.view.study;return this.study(s.i,s.now.role,s.demo,s.previous)
    }
    return this.action('start');
   case 'start':
    this.enter('crossing');this.view.begin();this.audio.ring(2);return;
   case 'morning':
    this.dawn();return;
   case 'help':return this.help();
   case 'settings':return this.settings();
   case 'archive':return this.archive();
   case 'sample':return this.offer(ticket(+n),library[+n],+n);
   case 'demo':return this.study(+n);
   case 'backup':return this.backup();
   case 'export':return this.export();
   case 'chooseFile':$('file').value='';$('file').click();return;
   case 'opt':case 'mute':{
    const k=n||'sound';
    this.book.options({[k]:!this.options[k]});
    this.apply();this.quick();
    if(this.mode==='crossing'&&!this.sheet)$('stage').focus({preventScroll:true});
    if(k==='sound'){this.audio.unlock();this.audio.ring(2)}
    this.view?.options?.();
    if(this.sheet==='settings')this.settings();
    return;
   }
   case 'undo':{
    if(!this.book.slot.prev)return;
    this.book.undo();this.audio.ring(1);
    if(this.now.lines.length)this.dawn();
    else this.home();
    toast('已撤回，恢复上一次的航图。');return;
   }
   case 'ending':this.finish();return;
   default:this.view?.act(id,q);
  }
 }
 key(e){
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
  if(!e.repeat)this.audio.unlock();
  if(this.sheet){
   if(e.code==='KeyP'&&this.sheet==='pause'&&!e.repeat)this.dismiss();
   return;
  }
  if(e.code==='KeyM'&&!e.repeat){this.action('mute');return}
  if(e.code==='Tab')return;
  if(e.target.matches('input[type=range]')&&e.code.startsWith('Arrow'))return;
  const button=e.target.closest('button');
  if(button&&(e.code==='Enter'||e.code==='Space'))return;
  if(this.mode==='home'){
   if(e.repeat)return;
   const command={KeyQ:'swap',Enter:'start',Space:'start',KeyH:'help',KeyO:'archive'}[e.code];
   if(command){e.preventDefault();this.action(command)}
  }else this.view?.key?.(e);
 }
 dawn(params={}){
  this.enter('morning');this.view.begin(params);
 }
 finish(){
  if(!this.now.lines.length)return this.home();
  if(!this.now.closed)this.book.update({closed:true});
  this.enter('ending');this.view.begin();this.audio.ring(3);
 }
 panel(kind,title,body){
  this.sheet=kind;
  this.dialog.innerHTML='<div class="sheet"><header><h2 id="sheet-title">'+title+'</h2>'+tool('close','关闭')+'</header>'+body+'</div>';
  if(!this.dialog.open)this.dialog.showModal();
  this.dialog.scrollTop=0;this.setSoundScene();
 }
 close(){
  this.sheet='';if(this.dialog.open)this.dialog.close();
  this.setSoundScene();
 }
 dismiss(){
  const prev=this.sheet;
  this.close();
  if(prev==='empty')return this.action('restart');
  if(this.mode==='crossing'&&this.view.playing&&prev!=='pause')this.view.pause();
  else if(prev==='pause')this.view.resume();
  else this.view?.afterSheet?.();
 }
 portList(){
  this.panel('ports','去哪个渡口',Object.values(ports).map(p=>{
   const n=this.book.data[p.id].now;
   return btn('port.'+p.id,'<span><b>'+p.name+'</b><small>'+(p.snowy?'澡堂泼出一盆星，过来接。':'两岸间，赶一趟去戏台的船。')+'</small></span><i>'+(this.p===p?'当前':n.lines.length?n.lines.length+' 班在开':'未开船')+'</i>','option'+(this.p===p?' picked':''));
  }).join('')+'<p>两条河各留自己的航线。</p>');
 }
 settings(){
  const opt=(k,t)=>btn('opt.'+k,t+'<i>'+(this.options[k]?'开':'关')+'</i>','option','aria-pressed="'+this.options[k]+'"');
  this.panel('settings','设置',opt('sound','声音与水声')+opt('hints','开船提示')+opt('still','减弱动态效果')+opt('light','简化光效')+
   '<div class="endrow">'+btn('backup',ico('save')+'保存与读入','secondary')+btn('close',this.mode==='home'?'回到渡口':'返回','cta')+'</div>');
 }
 help(){
  this.panel('help','怎么开船',
   '<h3><em>按住蓝星，等渡口亮起。</em></h3><p>松手，星光坍缩，船就沿金线开出去。至少收拢两颗星。沿旧船的绿浪走，会多送你一程。</p>'+
   '<h3>陆师傅开直线，云姨会拐弯。</h3><p>快船只看松手的方向。篷船跟着你划过的弯走。绕开浅滩，等船靠岸再发下一趟。</p>'+
   '<h3>一晚三趟，挑一趟留到天亮。</h3><p>最多同时开两班。改线时，按住看一眼明早谁要换船。排好班，旧船还会在下一晚回来。</p>'+
   '<p><small>方向键移动，空格按放。Q 换人，E 提前收班，P 暂停，M 静音。</small></p><div class="endrow">'+(this.mode==='home'?btn('demo.0',ico('play')+'看开法','secondary'):'')+btn('close','知道了','cta')+'</div>');
 }
 archive(){
  this.panel('archive','旧船票','<p>选张船票，看原来的手势，也可以自己试开。只有点「用这张」才会替换这条河的班次。</p>'+
   btn('backup','我的航图'+ico('right'),'option picked')+
   [0,3,4,1,8,2,5,6,7].map(i=>btn('sample.'+i,'<span><b>'+library[i]+'</b><small>'+notes[i]+'</small></span><i>'+ticket(i).p.name+'</i>','option')).join(''));
 }
 backup(){
  const intro=this.book.active?'这扇窗口会记住排好的班。换浏览器、换电脑或挪动游戏前，请先另存航图。':this.book.issue+' 现在的进度仅在本窗口有效，关窗前请另存航图。';
  this.panel('backup','我的航图','<p>'+intro+'</p><p>每份文件只装一条河。读入前能预览，替换后能撤回一次。</p>'+
   '<div class="endrow">'+btn('chooseFile',ico('load')+'读入船票','secondary')+btn('export',ico('save')+'另存'+this.p.name,'cta')+'</div>');
 }
 export(){
  download(new Blob([passageFile(this.p,this.now)],{type:'application/json'}),'末班渡-'+this.p.name+'-第'+this.now.night+'夜.json');
 }
 async importFile(){
  const file=$('file').files?.[0];if(!file)return;
  try{
   if(file.size>LIMIT)throw Error('这张船票超过 1 MB。');
   const v=readPassage(await file.text());
   if(this.sheet==='backup')this.offer(v,'我的航图');
  }catch(err){this.panel('backup','没能读入','<p>'+safe(err.message)+'</p><p>你的班次没有改变。</p><div class="endrow">'+btn('chooseFile','另选一张','cta')+'</div>')}
 }
 study(i,role,demo=true,previous){
  const s=lesson(i,role,demo,previous);
  this.enter('crossing');this.view.begin(s);this.audio.ring(1);
 }
 offer({p,now},name,index){
  this.dawn({incoming:{p,now,name,index}});
 }
}
