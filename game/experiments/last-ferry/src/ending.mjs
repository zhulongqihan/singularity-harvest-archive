import {$,images,btn,ico,download,toast,face} from './ui.mjs';
import {getDay,toPier,via} from './passengers.mjs';
import {backdrop,boat,route,shoreline,mark,wing,cast,lamp,ribbons} from './harbour.mjs';

function coda(d){
 if(d.moths.every(m=>m.dock!==null))return ['四只都住下了。','明晚，再去看看它们。'];
 if(d.direct===15)return ['六个渡口，一船就到。','今天谁也不用换船。'];
 if(d.light?.transfer)return ['灯还挂在'+d.p.docks[d.light.id].name+'。','先去看戏，散场再来取。'];
 if(d.light)return ['他赶上了第一声锣。','戏台外面，多了一盏灯。'];
 if(d.path[1])return ['周师傅买到了葱。','“明儿还从澡堂过吗？”'];
 if(d.path[0])return ['饭盒里的粥还热着。','厂里的夜班，散了。'];
 return ['河上多了一道浪。','岸边还有人在等船。'];
}
export function ticket(d){
 const canvas=document.createElement('canvas');canvas.width=1560;canvas.height=1790;
 const c=canvas.getContext('2d');c.scale(1.2,1.2);
 c.fillStyle='#091e2a';c.fillRect(0,0,1300,1500);
 const f=images.finish;
 c.drawImage(f,0,0,1300,732);
 const g=c.createLinearGradient(0,407,0,705);g.addColorStop(0,'#091e2a00');g.addColorStop(1,'#091e2a');
 c.fillStyle=g;c.fillRect(0,405,1300,335);
 const label=(x,y,txt,size=28,color='#fff1d5',align='left')=>{
  c.font='600 '+size+'px "STSong","SimSun",serif';c.fillStyle=color;c.textAlign=align;c.fillText(txt,x,y);
 };
 const tile=d.p.name+'   ／   '+(d.s.night?'第 '+d.s.night+' 夜':'旧船票');
 label(82,115,'奇 点 收 割',24,'#ffc679');
 c.drawImage(images.logo,70,146,377,138);
 label(84,350,tile,34);
 const words=coda(d);label(82,461,words[0],30);label(82,513,words[1],30);
 c.save();c.translate(90,625);
 c.drawImage(backdrop(d.p,true,false,1.25),0,0,1120,630);
 d.lines.forEach((l,i)=>route(c,l.track,ribbons[i],5,i?[14,8]:[]));
 d.p.docks.forEach((q,i)=>shoreline(c,d.p,i,0,d.served.has(i)?1:.38,d.served.has(i),1.08));
 d.lines.forEach((l,i)=>boat(c,d.p.regular(l,i,136),l.role,86));
 d.p.docks.forEach((q,i)=>mark(c,d.p,i,0,d.served.has(i)?0:3,1.17,1.25));
 lamp(c,d.light,0,.4);d.moths.filter(m=>m.visible).forEach(m=>wing(c,m,0,0,41));
 c.strokeStyle='#e7bd7cbd';c.strokeRect(4,4,1112,622);c.restore();
 const riders=d.path.flatMap((v,i)=>v?[i]:[]);
 if(riders.length){
  const step=1110/riders.length;
  riders.forEach((i,n)=>{
   const x=95+step*(n+.5);cast(c,i,x,1334,40);
   label(x,1412,d.p.residents[i]+' · '+d.p.docks[toPier[i]].name,22,'#f6dfbb','center');
  });
 }else label(648,1362,'班次已经挂上，等着第一位乘客。',26,'#f6dfbb','center');
 c.strokeStyle='#ffdda25c';c.strokeRect(33,31,1234,1430);
 return canvas;
}
export class Ending{
 constructor(a){this.a=a}
 begin(){
  const d=this.d=getDay(this.a.p,this.a.now),[first,second]=coda(d);
  const pax=d.path.flatMap((v,i)=>v?[i]:[]);
  $('ending').innerHTML='<div class="sunup"></div><div class="credits"><div class="ribbon">'+d.p.name+'　'+(d.s.night?'第 '+d.s.night+' 夜':'旧船票')+'</div>'+
   '<h2>天亮了</h2><p>'+first+'<br>'+second+'</p><div class="arrival">'+
   pax.map(i=>btn('follow.'+i,face(i),'','aria-label="看'+d.p.residents[i]+'的早班" title="'+d.p.residents[i]+' · '+via(d,i)+'"')).join('')+'</div>'+
   '<div class="sun-buttons">'+btn('start','再开一夜 '+ico('next'),'board')+btn('print',ico('save')+'留张票根','stow')+'</div>'+
   '<div class="return">'+btn('home',ico('back')+'回渡口')+btn('morning',ico('sun')+'看早班')+'</div></div>';
 }
 act(id){
  const [k,i]=id.split('.');
  if(k==='follow')this.a.dawn({guest:+i});
  if(k==='print'){
   const d=this.d,canvas=ticket(d);
   canvas.toBlob(blob=>{
    if(!blob){toast('没能画出票根，请再试一次。');return}
    download(blob,'末班渡-'+d.p.name+'-早班票根.png');
   },'image/png');
  }
 }
 key(e){
  if(e.code==='Escape')this.a.home();
  if(e.code==='Enter'&&!e.repeat)this.a.action('start');
 }
 frame(){}
}
