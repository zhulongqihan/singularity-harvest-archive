// Game art is sampled from the painted sheets. Positions and headings belong to the simulation.
import {images} from './ui.mjs';
import {W,H,TAU,clamp,toward,distance} from './field.mjs';
export const amber='#ffbf64',cream='#fff4d3',jade='#86eed6',ink='#05141e';
export const ribbons=['#ffc16f','#74e8de'];
// Downsample a painted cell once for the largest on-screen use. The full sheets
// remain intact for portraits and the exported postcard.
const sprites=new Map();
function sprite(name,id){
 const key=name+id;
 let tile=sprites.get(key);
 if(tile)return tile;
 const pic=images[name],h=pic.height/2,boat=name==='vessels';
 const w=boat?pic.width:h, size=boat?432:name==='piers'?272:name==='cast'?208:192;
 tile=document.createElement('canvas');
 tile.width=size;tile.height=Math.round(size*h/w);
 const b=tile.getContext('2d');
 b.imageSmoothingQuality='high';
 b.drawImage(pic,boat?0:(id%3)*w+1,boat?id*h:Math.floor(id/3)*h+1,
  boat?w:w-2,boat?h:h-2,0,0,size,tile.height);
 sprites.set(key,tile);
 return tile;
}
export function cell(c,name,id,x,y,d,rotation=0,alpha=1){
 c.save();c.globalAlpha*=alpha;c.translate(x,y);if(rotation)c.rotate(rotation);
 c.drawImage(sprite(name,id),-d/2,-d/2,d,d);
 c.restore();
}
export function stroke(c,ps,color,width,dash=[],offset=0){
 if(!ps?.length)return;
 c.save();c.strokeStyle=color;c.lineWidth=width;c.lineJoin=c.lineCap='round';
 if(dash.length){c.setLineDash(dash);c.lineDashOffset=offset}
 c.beginPath();c.moveTo(ps[0].x,ps[0].y);
 for(let i=1;i<ps.length;i++)c.lineTo(ps[i].x,ps[i].y);
 c.stroke();c.restore();
}
export function circle(c,x,y,r,color,width=0){
 c.beginPath();c.arc(x,y,r,0,TAU);
 if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}else{c.fillStyle=color;c.fill()}
}
const glows=new Map();
export function glow(c,x,y,d,color,opacity=1){
 let sprite=glows.get(color);
 if(!sprite){
  sprite=document.createElement('canvas');sprite.width=sprite.height=144;
  const b=sprite.getContext('2d');const g=b.createRadialGradient(72,72,0,72,72,72);
  g.addColorStop(0,color+'ee');g.addColorStop(.18,color+'99');g.addColorStop(.5,color+'29');g.addColorStop(1,color+'00');
  b.fillStyle=g;b.fillRect(0,0,144,144);glows.set(color,sprite);
 }
 c.save();c.globalAlpha*=opacity;c.drawImage(sprite,x-d,y-d,d*2,d*2);c.restore();
}
export function textAt(c,x,y,word,size,color=cream,angle=0,bg=true){
 c.save();c.translate(x,y);if(angle)c.rotate(angle);
 c.font='600 '+size+'px "Microsoft YaHei UI","PingFang SC",sans-serif';
 c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
 if(bg){c.strokeStyle='#051823ee';c.lineWidth=Math.max(4,size*.32);c.strokeText(word,0,1)}
 c.fillStyle=color;c.fillText(word,0,1);c.restore();
}
export function route(c,track,color,width=4,dash=[],offset=0){
 stroke(c,track.pts,'#04101a99',width+4,dash,offset);
 stroke(c,track.pts,color,width,dash,offset);
}
export function cast(c,id,x,y,r,rotation=0){
 c.save();c.translate(x,y);if(rotation)c.rotate(rotation);
 circle(c,0,0,r+4,'#031926e6');circle(c,0,0,r+1,amber,2);
 circle(c,0,0,r,ink);c.clip();cell(c,'cast',id,0,0,r*2.06);c.restore();
}
export function boat(c,q,role,d=78,alpha=1){
 c.save();c.globalAlpha*=alpha;
 const theta=Math.atan2(q.dir.y,q.dir.x);
 c.translate(q.x,q.y);c.rotate(theta);
 if(d>60)glow(c,0,0,d*.75,'#ffe199',.48);
 cell(c,'fleet',role,0,0,d);
 if(role<2)glow(c,d*.38,1,d*.3,'#ffae47',.89);
 c.restore();
}
export function wing(c,m,angle,t,d=31,f=1){
 const s=Math.sin(t*3+m.x*.13)*.16;
 c.save();c.globalAlpha*=f;
 glow(c,m.x,m.y,d*.95,'#ffaf53',.68);
 cell(c,'fleet',5,m.x,m.y,d,angle+s);
 c.restore();
}
export function lamp(c,p,angle,t,scale=1){
 if(!p)return;
 glow(c,p.x,p.y,64*scale,'#ffa137',.8+.13*Math.sin(3*t));
 cell(c,'fleet',4,p.x,p.y,54*scale,angle+Math.sin(2*t)*.07);
}
export function landscape(c,day,vertical){
 const pic=day?images.day:images.night;
 if(!vertical)c.drawImage(pic,-3,-3,W+6,H+6);
 else{
  c.save();c.translate(0,H);c.rotate(-Math.PI/2);
  const w=pic.height*H/W;
  c.drawImage(pic,(pic.width-w)*.5,0,w,pic.height,-3,-3,H+6,W+6);c.restore();
 }
}
export function backdrop(p,day,portrait,factor=1){
 const canvas=document.createElement('canvas');
 canvas.width=Math.round((portrait?H:W)*factor);canvas.height=Math.round((portrait?W:H)*factor);
 const c=canvas.getContext('2d',{alpha:false});c.scale(factor,factor);
 if(portrait){c.translate(H,0);c.rotate(Math.PI/2)}
 landscape(c,day,portrait);
 c.fillStyle=day?'#06233133':'#02121f22';c.fillRect(0,0,W,H);
 const a=portrait?-Math.PI/2:0;
 for(const [x,y,r] of p.reefs){
  c.save();c.globalAlpha=day?.29:.87;
  circle(c,x,y,r,'#041a27a6');
  c.beginPath();c.arc(x,y,r,0,TAU);
  c.strokeStyle='#ef9d6caa';c.lineWidth=1.8;c.setLineDash([5,5]);c.stroke();
  cell(c,'fleet',3,x,y,r*2.25,a);c.restore();
 }
 return canvas;
}
export function shoreline(c,p,i,ang,level=1,shine=false,scale=1){
 const {x,y}=p.docks[i],k=(i===3?90:94)*scale;
 c.save();c.translate(x,y);c.rotate(ang);
 if(shine)glow(c,0,-16,k,'#ffa540',.87);
 c.beginPath();c.ellipse(0,4,k*.49,11,0,0,TAU);c.fillStyle='#051421b3';c.fill();
 if(shine){c.lineWidth=3;c.strokeStyle=amber;c.stroke()}
 cell(c,'piers',i,0,4-k*.409,k,0,level);
 if(level>.85)glow(c,0,7,28,'#ffba50',.45);
 c.restore();
}
export function mark(c,p,i,ang,kind=0,scale=1,zoom=1){
 const {x,y,name}=p.docks[i];
 c.save();c.translate(x,y);c.rotate(ang);
 const tone=[cream,amber,jade,'#99aaaf','#ffe795'][kind];
 const dy=(kind===4?35:26)*scale;
 textAt(c,0,dy,name,Math.round((ang?24:20)*zoom),tone);
 if(kind===2||kind===1){
  const x=zoom*(ang?34:29);
  c.beginPath();c.moveTo(x-4,dy);c.lineTo(x-1,dy+3);c.lineTo(x+5,dy-4);
  c.strokeStyle=ink;c.lineWidth=6;c.stroke();c.strokeStyle=tone;c.lineWidth=3.2;c.stroke();
 }
 c.restore();
}
export function lightWake(c,p,w,bright,t,dim){
 const tail=w.tail;
 if(tail.len<1)return;
 stroke(c,tail.pts,dim?'#547a8048':bright?'#69ffce55':'#48e3c633',24);
 stroke(c,tail.pts,dim?'#95c9cb66':'#a3efd966',2);
 if(dim)return;
 for(let j=15+(25-(t*42)%25);j<tail.len;j+=25){
  const q=p.at(tail,j);
  c.save();c.translate(q.x,q.y);c.rotate(Math.atan2(-q.v.y,-q.v.x));
  stroke(c,[{x:-6,y:-9},{x:2,y:0},{x:-6,y:9}],bright?'#fff7a3':'#85e4ca',3);
  c.restore();
 }
}
export function tow(c,g,p,aim,t){
 if(!aim?.path.len)return;
 const last=aim.stops.at(-1);
 const live=last?p.sub(aim.path,0,last.d):aim.path.pts;
 if(last){
  stroke(c,live,'#401b0b',8);stroke(c,live,'#ffd26d',4.5);
  stroke(c,live,cream,2,[7,18],-t*64);
  if(last.d<aim.path.len-3)stroke(c,p.sub(aim.path,last.d,aim.path.len),'#ffe8a777',2,[4,8]);
 }else stroke(c,live,'#ffac80dd',3.4,[7,7],-t*26);
 const q=aim.path.pts.at(-1);
 if(aim.why==='shoal'){
  for(const s of [-1,1])stroke(c,[{x:q.x-7,y:q.y+s*7},{x:q.x+7,y:q.y-s*7}],'#ff8b63',4);
 }else circle(c,q.x,q.y,5,'#fff0bf',2);
 for(const o of aim.stops){
  const z=p.at(aim.path,o.d);
  if(distance(z,p.docks[o.id])>8)stroke(c,[z,p.docks[o.id]],'#ffeea8aa',2,[4,5]);
  circle(c,z.x,z.y,7,ink);circle(c,z.x,z.y,5,amber);
 }
}
export function drawSpray(c,g,t,still){
 if(still)return;
 for(let i=g.spray.length-1;i>=1;i-=2){
  const a=g.spray[i],b=g.spray[i-1],h=(g.t-a.t)/53;
  const angle=Math.atan2(a.y-b.y,a.x-b.x);
  const z=8+24*h;
  c.globalAlpha=.55*(1-h);
  for(const s of [-1,1]){
   const x=a.x+Math.sin(angle)*z*s,y=a.y-Math.cos(angle)*z*s;
   circle(c,x,y,1.2+.86*Math.sin(i*3.21+t*2),cream);
  }
 }
 c.globalAlpha=1;
 for(const b of g.bursts){
  const u=clamp((g.t-b.t)/42,0,1);
  c.globalAlpha=.76*(1-u);
  circle(c,b.x,b.y,6+Math.sqrt(u)*57,b.color,2.2);
 }
 c.globalAlpha=1;
}
export function constellations(c,g,a,t){
 const basin=g.basin;
 if(basin?.hot.length)for(const pt of basin.hot){
  glow(c,pt.x,pt.y,28,'#66ffeb',.75);circle(c,pt.x,pt.y,16,'#aff8e8',1.6)
 }
 lamp(c,g.lamp,a,t,.88);
 for(const m of g.moths){
  if(m.hp<=0||!g.sim.crystals.includes(m))continue;
  wing(c,m,a,t,32);
 }
 if(g.voyage?.leg?.fliers){
  pips(c,g.ship,a,t,g.voyage.leg.fliers);
 }else for(const l of g.routes)if(l.homecoming){
  const q=l.track.pts.at(-1);pips(c,q,a,t,l.fliers)
 }
}
function pips(c,m,a,t,mask){
 let n=0;
 for(let i=0;i<4;i++)if(mask&(1<<i)){
  const v=t*2+n++*3.14;
  wing(c,{x:m.x+Math.cos(v)*28,y:m.y+Math.sin(v)*25},a,t,26);
 }
}

// A piloted side view for the player's skiff. Keep the deck level even in portrait.
// The icon above each scheduled wake remains top-down so its heading is unambiguous.
export function ferry(c,q,role,ang,t,size=137,moored=false){
 const pic=sprite('vessels',role),srcH=pic.height;
 const screenX=ang?-q.dir.y:q.dir.x;
 const screenY=ang?q.dir.x:q.dir.y;
 const right=screenX<-.02?-1:1;
 const bank=moored?0:clamp(.14*screenY+.08*(q.tilt||0),-.21,.21);
 const bob=Math.sin(t*2.8+q.x*.008)*1.45;
 c.save();c.translate(q.x,q.y);c.rotate(ang);c.translate(0,(moored?18:0)+bob);
 c.scale(right,1);c.rotate(bank);
 c.beginPath();c.ellipse(0,10,size*.45,9,0,0,TAU);
 c.fillStyle='#02101dd9';c.fill();
 stroke(c,[{x:-size*.43,y:9},{x:size*.35,y:8}],'#7fddd5cc',1.6);
 glow(c,0,-6,size*.58,'#ffbf48',.22);
 c.drawImage(pic,-size*.51,-size*.36,size,size*srcH/pic.width);
 glow(c,size*.374,-size*.117,size*.2,'#ffb540',.76);
 c.restore();
}
