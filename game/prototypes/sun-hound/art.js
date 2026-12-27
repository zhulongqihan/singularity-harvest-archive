/* Ink, ochre and vermilion. All plates are cut locally and cached in memory. */
(() => {
  'use strict'
  const TAU = Math.PI * 2
  const ink = '#171719'
  const gold = '#e4b879'
  const cache = new WeakMap()
  const paths = new Map()

  function random(seed) {
    return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
  }
  function sheet(w, h) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(w)
    canvas.height = Math.ceil(h)
    return canvas
  }
  function path(d) {
    if (!paths.has(d)) paths.set(d, new Path2D(d))
    return paths.get(d)
  }
  function cut(c, d, fill, edge, width = 1) {
    const shape = path(d)
    if (fill) { c.fillStyle = fill; c.fill(shape) }
    if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(shape) }
  }
  function circle(c, x, y, r, color) {
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = color; c.fill()
  }
  function ring(c, x, y, r, color, width, start = 0, end = TAU) {
    c.beginPath(); c.arc(x, y, r, start, end)
    c.strokeStyle = color; c.lineWidth = width; c.stroke()
  }
  function poly(c, pts, color) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1])
    for (let j = 1; j < pts.length; j++) c.lineTo(pts[j][0], pts[j][1])
    c.closePath(); c.fillStyle = color; c.fill()
  }
  function glow(c, x, y, r, color, fade) {
    const grad = c.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, color); grad.addColorStop(1, fade)
    c.fillStyle = grad; c.fillRect(x-r,y-r,2*r,2*r)
  }

  // Curled cloud heads with long parallel gouges, as on an old printing block.
  function cloud(c,x,y,s,mirror,brightness) {
    c.save(); c.translate(x,y); c.scale(mirror*s,s)
    c.strokeStyle = brightness; c.lineWidth = 1.2
    const cloudPath='M-6 15 C19 19 33 14 49 10 C70 3 86 4 110 4 C89 1 77 -1 67 -3 C51 -7 42 -5 31 -1 C37 -8 33 -16 25 -18 C14 -22 8 -16 7 -12 C3 -19 -10 -17 -12 -9 C-20 -12 -31 -5 -29 1 C-31 8 -39 10 -65 13 C-44 17 -28 17 -6 15 Z'
    cut(c,cloudPath,'#241f20',brightness,1)
    cut(c,'M-49 13 C-33 12 -20 11 -19 4 C-19 -2 -11 -5 -6 -2 C-8 -11 0 -15 7 -9 C10 -18 22 -18 26 -11 C31 -1 20 2 15 -2',null,brightness,.85)
    cut(c,'M-36 13 C-19 14 -8 9 -5 4 C-3 0 0 2 5 2 C7 -2 14 -7 19 -5 M4 11 C21 10 31 7 44 3 C59 -1 73 1 86 2',null,brightness,.75)
    c.restore()
  }

  function roof(c,x,y,width,height,light) {
    const e = width/2
    c.fillStyle = '#282122'; c.fillRect(x-e*.72,y,e*1.44,height)
    c.beginPath(); c.moveTo(x-e*1.12,y-4)
    c.quadraticCurveTo(x-e*.66,y+1,x-e*.22,y-height*.65)
    c.lineTo(x+e*.22,y-height*.65)
    c.quadraticCurveTo(x+e*.7,y+1,x+e*1.12,y-4)
    c.lineTo(x+e*.98,y+2); c.quadraticCurveTo(x,y+5,x-e*.98,y+2)
    c.closePath(); c.fillStyle='#211e20'; c.fill(); c.strokeStyle=light;c.lineWidth=.9;c.stroke()
    c.beginPath()
    for(let i=-4;i<=4;i++){
      const t=i/5
      c.moveTo(x+e*t*.55,y-height*.61*(1-Math.abs(t*.5)))
      c.quadraticCurveTo(x+e*t*.74,y-1,x+e*t,y+1)
    }
    c.strokeStyle='#7e5944';c.lineWidth=.65;c.stroke()
    c.fillStyle=light
    for(let i=-2;i<=2;i++) c.fillRect(x+i*e*.235-1,y+6,1.7,height*.39)
  }

  function village(c,w,h) {
    const rand=random(0x51ed)
    const scale=Math.max(.56,Math.min(1.55,h/710,w/780))
    const ground=h*.946
    c.save()
    for(let band=0;band<3;band++){
      const ridge=new Path2D(), step=5, baseline=h*(.78+band*.069)
      ridge.moveTo(-5,h+2)
      const ridgeline=[]
      for(let x=-5;x<=w+step;x+=step){
        const z=x/(h*.6)+band*.79
        const peak=Math.sin(z*3.2)*.38+Math.cos(z*8.6+band)*.20+Math.sin(z*18.4)*.1+ Math.sin(z*37.5)*.024
        const y=baseline-(peak+.22)*h*.13+(rand()-.5)*2.2*scale
        ridgeline.push([x,y]);ridge.lineTo(x,y)
      }
      ridge.lineTo(w+5,h+2);ridge.closePath()
      c.fillStyle=['#42302e','#3b2928','#251f21'][band];c.fill(ridge)
      c.beginPath();for(const [i,p] of ridgeline.entries()) if(i)c.lineTo(...p);else c.moveTo(...p)
      c.strokeStyle=['#765044','#684436','#513a30'][band];c.lineWidth=1.1;c.stroke()
      c.save();c.clip(ridge);c.beginPath()
      for(let i=0;i<w*.45;i++){
        const x=rand()*w;const y=ridgeline[Math.min(ridgeline.length-1,Math.floor(x/step))][1]+rand()*h*.12
        const len=(4+rand()**2*39)*scale
        c.moveTo(x,y);c.quadraticCurveTo(x-len*.2,y+len*.35,x-len*.74,y+len)
      }
      c.strokeStyle=band===2?'#8c60532e':'#bc86603a';c.lineWidth=.65;c.stroke();c.restore()
    }
    for(let x=-40*scale;x<w+30*scale;){
      const b=(20+rand()*26)*scale,y=ground-(10+rand()*13)*scale
      roof(c,x,y,b,(11+rand()*13)*scale,rand()>.6?'#b88864':'#745644')
      x+=b*(.70+rand()*.33)
    }
    // A triple-bay city gate with curved eaves, the lit arch and two sentries.
    const gx=w*.72
    c.save();c.translate(gx,ground);c.scale(scale,scale)
    c.fillStyle='#332622';c.fillRect(-76,-26,152,45)
    c.beginPath();c.moveTo(-84,-24);c.lineTo(-71,-28);c.lineTo(71,-28);c.lineTo(84,-24)
    c.strokeStyle='#a77652';c.lineWidth=1.4;c.stroke()
    roof(c,0,-37,125,17,'#bd8d60');roof(c,0,-52,87,15,'#d39e68')
    c.fillStyle='#b97743';c.beginPath();c.arc(0,-3,12,Math.PI,TAU);c.lineTo(12,15);c.lineTo(-12,15);c.fill()
    c.strokeStyle='#6c4833';c.beginPath()
    for(let i=-9;i<=9;i+=3){c.moveTo(i,-3-Math.sqrt(144-i*i));c.lineTo(i,14)}
    c.stroke();for(const s of [-1,1]){
      c.fillStyle='#5c3b2b';c.fillRect(s*19,-24,2,13)
      circle(c,s*25,-36,3,'#df7744')
    }
    c.restore()
    c.beginPath();c.moveTo(0,ground+9*scale)
    for(let x=0;x<=w+15;x+=15)c.lineTo(x,ground+scale*(10+4*Math.sin(x*.03)+rand()*2))
    c.lineTo(w,h);c.lineTo(0,h);c.fillStyle='#19191b';c.fill()
    c.restore()
  }

  function landscape(w,h) {
    const out=sheet(w,h), c=out.getContext('2d',{alpha:false}), rand=random(782132)
    const night=c.createLinearGradient(0,0,w*.22,h)
    night.addColorStop(0,'#19191d'); night.addColorStop(.46,'#302324');night.addColorStop(1,'#72503b')
    c.fillStyle=night;c.fillRect(0,0,w,h)
    glow(c,w*.69,h*.46,h*.75,'#9353323c','#93533200')
    for(let i=0;i<Math.min(950,w*h/860);i++) {
      const x=rand()*w,y=rand()*h*.83,r=rand()
      c.fillStyle=r>.95?'#e3c898ab':'#c6ae8261';c.fillRect(x,y,.4+r*.84,.55+r*.7)
      if(r>.982){c.fillRect(x-2.4,y+.35,5.6,.55);c.fillRect(x+.35,y-2.2,.55,5.2)}
    }
    const scale=Math.max(.58,Math.min(1.6,h/690,w/720))
    for(const [x,y,s,mirror] of [[.025,.27,1.12,-1],[.32,.16,.64,1],[.58,.63,.97,-1],[.93,.28,1.45,1],
      [.91,.73,.78,-1],[.14,.70,1.52,1],[.73,.14,.52,1]]) {
      cloud(c,w*x,h*y,scale*s,mirror,'#95745172')
    }
    village(c,w,h)
    // Flecks and dragged ink are burnt into the stationary background once.
    const count=Math.min(70000,w*h*.048)
    for(let i=0;i<count;i++){
      const x=rand()*w,y=rand()*h,grain=rand()
      c.fillStyle=grain>.47?'#edcf9b10':'#0b090f24'
      c.fillRect(x,y,.55+rand()**3*3.9,rand()>.92?1.65:.64)
    }
    return out
  }

  const haloRadius=226, discRadius=176
  function solarPlate() {
    const n=haloRadius*2, out=sheet(n,n),c=out.getContext('2d')
    const img=c.createImageData(n,n),rnd=random(0x385616)
    for(let iy=0;iy<n;iy++)for(let ix=0;ix<n;ix++){
      const u=(ix+.5-haloRadius)/discRadius,v=(iy+.5-haloRadius)/discRadius
      const r=Math.hypot(u,v)
      if(r>1.005)continue
      const angle=Math.atan2(v,u)
      const bend=Math.sin(u*7+v*5)+.39*Math.sin(v*12-u*8)+.21*Math.cos(u*28+v*21)
      const eddy=Math.sin(u*6+v*3+bend+1.1*Math.sin(angle*2-r*4))
      const line=.5+.5*Math.sin(v*72+u*34+9*bend+eddy*7)
      const secondary=.5+.5*Math.cos(r*105-angle*4+3*eddy+2*bend)
      const ink=.21*line**6+.10*secondary**8
      const grain=rnd(), heat=Math.max(0,Math.min(1,.44+.20*eddy+.23*(-v*.62-u*.40)+.18*(1-r)+.14*grain-ink))
      const edge=Math.max(0,1-Math.abs(1-r)*45)
      const i=(iy*n+ix)*4
      img.data[i]=190+heat*62+edge*13
      img.data[i+1]=64+heat*105+edge*32
      img.data[i+2]=35+heat*56+edge*22
      img.data[i+3]=Math.max(0,Math.min(255,(1.003-r)*40000))
    }
    c.putImageData(img,0,0);c.translate(haloRadius,haloRadius)
    c.lineCap='round'
    ring(c,0,0,discRadius-1.3,'#f8cc83',1.8)
    ring(c,0,0,discRadius+4,'#d3965d',.84)
    ring(c,0,0,discRadius+16,'#c5a06e7a',.7)
    for(let i=0;i<140;i++){
      const a=TAU*(i+rnd()*.24)/140,len=3+rnd()**2*13
      const r=discRadius+7+rnd()*3,d=r+len
      c.beginPath();c.moveTo(Math.cos(a)*r,Math.sin(a)*r)
      c.lineTo(Math.cos(a-.008)*d,Math.sin(a-.008)*d)
      c.strokeStyle=i%7===0?'#f3b76eaa':'#b77f50b0';c.lineWidth=i%9===0?1.55:.75;c.stroke()
    }
    // Three prominences drawn as paired, hooked brush cuts on the limb.
    for(const a of [-1.06,.61,2.70]){
      c.save();c.rotate(a);c.translate(discRadius,0);c.scale(.72,.72)
      cut(c,'M-1 -33 C16 -17 3 -7 14 7 C22 15 22 21 16 28 C21 13 1 18 1 5 C-5 -9 9 -16 -1 -33Z','#dd8050')
      cut(c,'M10 -23 C30 -9 11 6 24 16 C30 23 29 28 23 33',null,'#f9c47b',1.4)
      c.restore()
    }
    return out
  }

  function bitten(base,marks) {
    if(!marks.length)return base
    const out=sheet(base.width,base.height),c=out.getContext('2d')
    c.drawImage(base,0,0)
    c.translate(haloRadius,haloRadius)
    for(const mark of marks){
      if(!Number.isFinite(mark.angle)||!Number.isFinite(mark.depth))continue
      const d=Math.max(0,Math.min(1,mark.depth)), r=discRadius
      const half=r*(.15+d*.13), nip=r*(.10+d*.27)
      c.save();c.rotate(mark.angle)
      c.beginPath();c.moveTo(r+59,-half*1.34);c.lineTo(r*.99,-half)
      c.quadraticCurveTo(r-nip*.55,-half*.9,r-nip*.36,-half*.52)
      c.lineTo(r-nip*.85,-half*.35);c.lineTo(r-nip,-half*.14)
      c.quadraticCurveTo(r-nip*.89,half*.02,r-nip*.56,half*.08)
      c.quadraticCurveTo(r-nip*.68,half*.51,r-nip*.38,half*.56)
      c.quadraticCurveTo(r-nip*.24,half*.88,r*.985,half)
      c.lineTo(r+59,half*1.4);c.closePath()
      c.globalCompositeOperation='destination-out';c.fillStyle='#000';c.fill()
      c.restore()
    }
    return out
  }

  const body='M-58 -7 C-65 2 -73 13 -94 19 C-110 24 -132 17 -148 18 C-169 15 -188 22 -193 34 C-201 51 -189 66 -173 64 C-160 63 -151 54 -139 51 C-127 47 -118 61 -101 64 C-84 70 -67 58 -63 43 C-56 34 -49 32 -42 25 C-37 19 -31 13 -27 10 L-39 -1 Z'
  const head='M-60 5 C-63 -1 -60 -13 -53 -19 L-60 -46 Q-49 -43 -40 -28 L-35 -49 Q-24 -34 -29 -22 C-18 -21 -15 -14 -12 -12 L-2 -9 Q4 -10 5 -5 Q6 0 -2 2 L-17 2 Q-23 1 -26 3 C-20 11 -12 12 -1 8 Q4 7 2 12 Q-7 22 -20 22 Q-35 23 -41 17 L-48 26 L-51 22 L-58 25 L-55 17 L-64 19 L-60 11 L-66 12 Z'
  const tail='M-181 37 C-202 35 -207 23 -207 10 C-209 -1 -213 -7 -224 -10 C-215 -12 -209 -9 -206 -5 C-209 -16 -218 -22 -229 -20 C-218 -28 -207 -22 -201 -12 C-199 -20 -203 -28 -211 -32 C-199 -31 -194 -21 -195 -8 C-196 7 -187 13 -177 16 C-166 20 -170 31 -181 37 Z'
  const backNear='M-177 33 Q-199 35 -201 53 L-211 64 L-234 66 Q-244 66 -247 73 L-245 77 L-240 74 L-241 78 L-234 76 L-230 73 L-205 73 Q-202 73 -196 67 L-175 56 L-160 47Z'
  const backFar='M-159 40 Q-177 49 -180 63 L-166 75 L-182 91 Q-186 94 -188 99 L-184 101 L-178 98 L-177 95 L-156 81 Q-150 77 -154 72 L-162 62 L-145 50Z'
  const frontNear='M-97 38 Q-83 35 -70 48 L-59 57 Q-49 55 -32 43 L-21 36 Q-15 28 -9 29 Q-6 28 -5 32 L-7 35 L-4 34 L-6 38 L-12 42 L-22 43 L-56 68 Q-62 71 -67 68 L-85 62 Q-105 60 -105 51Z'
  const frontFar='M-82 35 Q-69 41 -56 48 L-40 43 L-23 32 Q-18 27 -13 26 L-8 27 L-7 30 L-12 32 L-10 33 L-18 36 L-37 50 L-56 59 L-82 51 Z'
  function hound(c,state) {
    const {dog,sun,t,charge,form}=state
    const still=state.phase!=='play'
    const size=still?Math.max(.50,Math.min(1.55,sun.r*.0098,state.w*.00224)):Math.max(.45,Math.min(.85,sun.r*.0115))
    const face=state.facing<0?-1:1
    c.save();c.translate(dog.x,dog.y);c.scale(face*size,size)
    const lunge=state.hit?state.flash:0
    const pose=still?-.085+.014*Math.sin(t*1.9):-.025+.045*Math.sin(t*7)-.085*lunge
    c.rotate(pose);c.lineJoin='round';c.lineCap='round'
    // The red scarf and the four legs have separate, overlapping silhouettes.
    // Each leg turns about its own shoulder or haunch.
    const stride=still?Math.sin(t*1.8)*.15:Math.sin(t*(7.4+charge*2))*.64
    function limb(d,x,y,turn,fill,line) {
      c.save();c.translate(x,y);c.rotate(turn);c.translate(-x,-y)
      cut(c,d,fill,line,1.35);c.restore()
    }
    limb(backFar,-162,49,-stride*.26,'#47352f','#ac845c')
    limb(frontFar,-83,42,stride*.22,'#49352d','#ad835b')
    c.save();c.translate(-181,32);c.rotate(Math.sin(t*(still?1.9:6.2))*.075);c.translate(181,-32)
    cut(c,tail,ink,'#c8a070',1.5)
    cut(c,'M-186 24 C-209 18 -192 -6 -214 -18 M-187 29 C-204 24 -209 7 -208 2',null,'#967353',1.15)
    c.restore()
    limb(backNear,-174,44,stride*.20,'#1c1c20','#d5ae79')
    cut(c,body,ink,'#deb77f',1.8)
    // Knife streaks follow the muscle sheet instead of tracking the canvas axes.
    c.save();c.clip(path(body))
    c.fillStyle='#303034'
    cut(c,'M-196 39 Q-184 18 -157 20 Q-122 24 -106 24 Q-73 22 -57 -9 Q-57 18 -80 32 Q-95 41 -113 35 Q-153 19 -179 40Z','#333031')
    const rand=random(101)
    c.beginPath()
    for(let i=0;i<135;i++){
      const x=-195+rand()*153,y=15+rand()*55
      const len=rand()*14+3
      const bend=(x<-142?-1:1)*(2+Math.sin(x*.07+y*.11)*3)
      c.moveTo(x,y);c.quadraticCurveTo(x+len*.47,y+bend*.25,x+len,y+bend)
    }
    c.strokeStyle='#99867866';c.lineWidth=.70;c.stroke()
    c.restore()
    // Negative-space ornament carved as two cloud curls on flank and shoulder.
    cut(c,'M-186 41 C-179 25 -158 23 -149 30 C-143 35 -150 42 -156 40 C-162 38 -158 32 -153 33 M-185 46 C-179 36 -172 34 -169 36 C-164 41 -172 44 -176 49 M-169 50 C-160 47 -153 46 -146 40 M-144 29 C-132 31 -122 35 -111 32',null,'#d0a671',1.5)
    cut(c,'M-108 41 C-91 45 -80 38 -78 28 C-70 34 -77 49 -91 52 C-100 54 -105 50 -101 47 C-98 44 -93 46 -94 49 M-113 46 Q-103 65 -78 54 M-73 22 Q-64 18 -60 10',null,'#c8a170',1.35)
    limb(frontNear,-94,44,-stride*.24,'#1a1a1d','#dfbb86')
    cut(c,'M-92 48 Q-76 48 -63 62 M-221 70 L-234 71',null,'#a28767',1.05)
    // Wind catches the two cut ends of a vermilion neckcloth.
    cut(c,'M-52 14 C-69 9 -74 11 -86 7 Q-99 0 -117 6 Q-102 -7 -89 -1 Q-75 4 -65 4 L-53 7Z','#b94733','#d97950',.7)
    cut(c,'M-54 15 C-73 16 -87 7 -101 14 Q-91 6 -79 9 Q-65 9 -53 11Z','#d45c3a')
    c.save();c.translate(-44,8);c.rotate(-.10*lunge-.040*charge);c.translate(44,-8)
    cut(c,head,'#19191b','#edc88d',1.65)
    cut(c,'M-55 -40 L-44 -27 L-50 -25Z M-35 -42 Q-28 -31 -31 -23 L-37 -26Z','#b98d68')
    cut(c,'M-49 -24 C-43 -32 -36 -26 -35 -23 M-42 -18 Q-35 -23 -28 -19 M-62 9 Q-53 1 -52 -7 M-56 14 Q-46 10 -45 5',null,'#bd9770',1.1)
    cut(c,'M-29 1 Q-22 1 -14 2 L1 1 Q-5 11 -17 12 Q-26 9 -29 1Z','#8e392d')
    cut(c,'M-17 9 Q-7 10 1 4 Q4 4 3 7 Q-3 14 -16 13Z','#da6949')
    if(form==='fang'){
      cut(c,'M-12 -.2 L-5 0 Q-4 13 -11 24 Q-10 12 -15 2Z','#ffdc98','#6e4d38',.6)
    }else{
      cut(c,'M-14 .4 L-8 .4 L-10 10Z M-21 1 L-17 1 L-17 5Z M-5 1 L-2 1 L-3 5Z','#f7d9a0')
    }
    cut(c,'M-22 12 L-20 7 L-17 13Z','#e9c88f')
    cut(c,'M-31 -12 Q-25 -18 -19 -13 Q-22 -7 -31 -12Z','#efc478')
    circle(c,-23.5,-12.8,1.55,'#2a2020')
    cut(c,'M-31 -17 Q-25 -21 -18 -17',null,'#d6b383',1.4)
    cut(c,'M-3 -8 Q3 -11 5 -7 Q6 -3 1 -2 L-4 -4Z','#0c1013','#ceaa78',.75)
    cut(c,'M-31 -3 L-22 -5 M-37 0 L-28 -1 M-48 2 L-39 -2',null,'#a48665',.80)
    circle(c,-14,-4.4,.75,'#d1ae7a');circle(c,-10,-3.7,.65,'#d1ae7a')
    c.restore()
    cut(c,'M-66 8 Q-52 11 -42 23 L-45 31 Q-52 19 -70 13Z','#c44934','#f1955c',.9)
    cut(c,'M-66 11 Q-56 14 -48 22',null,'#f4b778',.95)
    circle(c,-58,17,2.1,'#efd192');circle(c,-50,22,1.8,'#edd098')
    if(form==='drum'){
      const sw=Math.sin(t*(still?2.8:7))*.10
      c.save();c.translate(-49,25);c.rotate(sw)
      cut(c,'M-4 -2 L-6 11 L4 12 L4 0',null,'#ecc58d',1.5)
      circle(c,-1,22,13,'#cf8d4e')
      ring(c,-1,22,12.5,'#ffe1a0',1.5);ring(c,-1,22,9,'#866041',1.1)
      circle(c,-1,22,3.6,'#f6c77c');ring(c,-1,22,17.2+2*Math.sin(t*4),'#f0bc7380',.90)
      c.restore()
    }
    c.restore()
    if(charge>.02||lunge>.02){
      c.save();c.translate(dog.x,dog.y)
      const force=charge||lunge
      for(let i=0;i<33;i++){
        const beat=(i*.618034+t*.89)%1
        const a=i*2.399+beat*4+t*.16
        const r=size*(8+(1-beat)**1.25*(22+force*38))
        const x=face*(3+Math.cos(a)*r),y=Math.sin(a)*r*.66
        c.globalAlpha=force*(.3+.7*beat)
        poly(c,[[x,y-1.6],[x+2.6,y],[x,y+1.45],[x-2.4,y]],i%4?'#f1b869':'#ffefd2')
      }
      c.restore()
    }
  }

  function gong(c,s) {
    const {w,h,t,ring:wave,warn}=s
    const z=Math.max(.62,Math.min(1.4,w/950,h/675))
    const x=w*.86,y=h*.948-16*z
    if(wave>.005){
      c.save()
      for(let i=0;i<3;i++){
        const r=14+(1-wave)*Math.hypot(w,h)*.63-i*21*z
        if(r<=0)continue
        ring(c,x,y,r,'rgba(250,197,115,'+(wave*.49/(1+i*.48))+')',i===0?2.2:1.0)
      }
      c.restore()
    }
    c.save();c.translate(x,y);c.scale(z,z)
    cut(c,'M-20 11 L-18 -20 L16 -20 L20 11 M-22 -21 L19 -21 M-7 -19 L-4 -12 M4 -19 L6 -12',null,'#bc8f60',1.55)
    circle(c,0,-2,11.1,'#b6814e');ring(c,0,-2,11,'#f0c281',1.2)
    ring(c,0,-2,8,'#7b563a',1.35);circle(c,0,-2,2.6,'#e3ac69')
    circle(c,-31,-9,3.2,'#d0a47c')
    cut(c,'M-33 -6 L-28 -6 L-26 2 L-28 11 L-34 11 L-32 0 L-36 4 L-38 2Z','#7d5947','#b58f68',.75)
    const tip=-14+warn*7+wave*9
    c.strokeStyle='#d6ad79';c.lineWidth=1.45;c.beginPath()
    c.moveTo(-31,-3);c.lineTo(-24,-4);c.lineTo(tip,-9+warn*3);c.stroke()
    circle(c,tip,-9+warn*3,2.25,'#db935c')
    if(warn>.05){
      c.globalAlpha=warn*(.45+.4*Math.sin(t*9)**2)
      ring(c,0,-2,16+warn*5,'#ffcf82',1.4)
    }
    c.restore()
  }

  function printFrame(c,s) {
    const portrait=s.w/s.h<.8
    const x=portrait?s.w*.05:s.w*.446, y=s.h*(portrait?.075:.115)
    const w=portrait?s.w*.90:s.w*.503, h=s.h*(portrait?.375:.655)
    c.save();c.translate(x,y)
    c.fillStyle='#412d24be';c.fillRect(0,0,w,h)
    c.strokeStyle='#b18b5f';c.lineWidth=1.25;c.strokeRect(0,0,w,h)
    c.strokeStyle='#916347';c.lineWidth=.65;c.strokeRect(5,5,w-10,h-10)
    c.beginPath()
    for(const [px,py,sx,sy] of [[0,0,1,1],[w,0,-1,1],[0,h,1,-1],[w,h,-1,-1]]){
      c.moveTo(px+sx*3,py+sy*20);c.lineTo(px+sx*3,py+sy*3);c.lineTo(px+sx*20,py+sy*3)
      c.moveTo(px+sx*9,py+sy*15);c.lineTo(px+sx*15,py+sy*15);c.lineTo(px+sx*15,py+sy*9)
    }
    c.strokeStyle='#d4ad78';c.lineWidth=1.45;c.stroke()
    // The print shop's small red paw seal changes the frame into an object.
    c.translate(w-31,h-33);c.rotate(-.055);c.fillStyle='#a74732';c.fillRect(-10,-10,20,20)
    c.strokeStyle='#df9870';c.lineWidth=.75;c.strokeRect(-8.5,-8.5,17,17)
    cut(c,'M-5 4 Q-3 0 0 -.5 Q3 0 5 4 Q3 6 0 4.5 Q-3 6 -5 4Z','#edbf8c')
    for(const [dx,dy] of [[-4.7,-1.8],[-2,-4],[1.6,-4.4],[4.7,-2]])circle(c,dx,dy,1.25,'#edbf8c')
    c.restore()
  }

  function draw(canvas,s) {
    if(!canvas||!s||s.w<=0||s.h<=0)return
    const c=canvas.getContext('2d')
    if(!c)return
    let plates=cache.get(canvas)
    if(!plates){plates={solar:solarPlate()};cache.set(canvas,plates)}
    if(plates.w!==s.w||plates.h!==s.h){
      const scale=Math.min(1,1900/s.w,1250/s.h)
      plates.sky=landscape(s.w*scale,s.h*scale);plates.w=s.w;plates.h=s.h
    }
    const marks=Array.isArray(s.marks)?s.marks:[]
    const key=marks.map(m=>m.angle+'/'+m.depth).join('|')
    if(plates.key!==key){
      plates.stamped=bitten(plates.solar,marks);plates.key=key
    }
    const {w,h,sun,t}=s
    c.save()
    c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
    c.globalAlpha=1;c.globalCompositeOperation='source-over'
    c.drawImage(plates.sky,0,0,w,h)
    if(s.phase==='result')printFrame(c,s)
    const rr=Math.max(.5,sun.r), diam=rr*(haloRadius/discRadius)*2
    glow(c,sun.x,sun.y,rr*1.67,'#ef803723','#ec873700')
    c.drawImage(plates.stamped,sun.x-diam/2,sun.y-diam/2,diam,diam)
    if(s.phase!=='result'){
      c.save();c.translate(sun.x,sun.y)
      for(let i=0;i<47;i++){
        const life=(t*.089+i*.618034)%1
        const angle=i*2.39996+.19*life
        const r=rr*(1.03+life*life*.31)
        c.globalAlpha=Math.sin(life*Math.PI)*.66
        const x=Math.cos(angle)*r, y=Math.sin(angle)*r
        const length=1.2+rr*.021*life
        poly(c,[[x,y],[x+Math.cos(angle)*length,y+Math.sin(angle)*length],
          [x-Math.sin(angle)*.88,y+Math.cos(angle)*.88]],i%5?'#d98f50':'#ffe2a2')
      }
      c.restore()
    }
    hound(c,s);gong(c,s)
    if(s.flash>.01){
      c.save();c.translate(s.dog.x,s.dog.y);c.globalAlpha=s.flash
      for(let i=0;i<9;i++){
        const a=i*2.4+t*.08,r=5+(1-s.flash)*29
        poly(c,[[Math.cos(a)*r,Math.sin(a)*r],[Math.cos(a)*(r+13),Math.sin(a)*(r+13)],
          [Math.cos(a+.14)*(r+3),Math.sin(a+.14)*(r+3)]],i%3?'#f1bf76':'#fff0c6')
      }
      c.restore()
    }
    c.restore()
  }
  globalThis.HoundArt = Object.freeze({draw})
})()
