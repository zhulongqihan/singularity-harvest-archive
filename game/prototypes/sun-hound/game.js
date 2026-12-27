(() => {
  'use strict'
  const $=selector=>document.querySelector(selector)
  const canvas=$('#sky'), stage=$('#game')
  const audio=globalThis.HoundSound
  const names={stray:'野犬',fang:'豁牙',drum:'吞锣'}
  const techniques={stray:'野犬 · 追上日轮，按住聚光，松手咬日',fang:'豁牙 · 轻蓄快咬能撕下两片日芒，追着捡，下一口更狠',drum:'吞锣 · 锣响时日轮会被颈下铜锣定住一秒'}
  const key='singularity-sun-hound:v1'
  let memory={}
  try {memory=JSON.parse(localStorage.getItem(key))||{}} catch {}
  const owned=new Set(['stray',...(Array.isArray(memory.owned)?memory.owned:[]).filter(v=>v==='fang'||v==='drum')])
  let form=owned.has(memory.form)?memory.form:'stray', muted=memory.muted===true
  function save() {
    memory={...memory,owned:[...owned],form,muted}
    try {localStorage.setItem(key,JSON.stringify(memory))} catch {}
  }
  const state={phase:'title',w:1,h:1,t:0,sun:{x:0,y:0,r:60},dog:{x:0,y:0},facing:1,charge:0,
    marks:[],ring:0,warn:0,flash:0,form,hero:true,hit:false}
  let age=0, previous=0, lastBeat=0, pressTime=null, activePointer=null, space=false, hits=0, bellHits=0, lastPaidBeat=-1
  let damage=0, kick=0, escapeDirection=1, flash=0, messageUntil=0, pin=null, pinUntil=0
  let splinters=[], swallowed=0, spawnAt=0, serial=0
  const aim={x:0,y:0}, arrows=new Set()
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
  const soundText=()=>{audio.mute(muted);$('#sound').textContent='声音 · '+(muted?'关':'开');$('#sound').setAttribute('aria-pressed',String(muted))}
  $('#sound').onclick=()=>{audio.unlock();muted=!muted;soundText();save()}
  function setPhase(phase) {
    state.phase=stage.dataset.phase=phase
    state.hero=phase==='title'
    $('#cover').hidden=phase!=='title';$('#flight').hidden=phase!=='play';$('#print').hidden=phase!=='result'
  }
  function cancelInput() {
    pressTime=null;activePointer=null;space=false;state.charge=0;swallowed=0;arrows.clear()
    audio.charge(false)
  }
  function resize() {
    const w=stage.clientWidth,h=stage.clientHeight,dpr=Math.min(2,devicePixelRatio||1)
    if(state.phase==='play') {
      aim.x*=w/state.w;aim.y*=h/state.h;state.dog.x*=w/state.w;state.dog.y*=h/state.h
    }
    state.w=w;state.h=h
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
  }
  function toolRack() {
    const rack=$('#portraits')
    rack.replaceChildren();rack.hidden=owned.size<2
    for(const type of owned) {
      const b=document.createElement('button')
      b.textContent=names[type];b.setAttribute('aria-pressed',String(type===form))
      b.onclick=()=>{form=state.form=type;save();toolRack()}
      rack.append(b)
    }
    $('#rumour').innerHTML=owned.size<2?'城里人都说，敲锣能吓跑天狗。<br>你就是那条狗。':techniques[form]
  }
  function say(text,duration=1.1){$('#shout').textContent=text;messageUntil=state.t+duration}
  function start() {
    audio.unlock();cancelInput()
    setPhase('play');state.t=0;state.form=form;state.hit=false;state.marks=[]
    hits=0;bellHits=0;lastPaidBeat=-1;damage=0;lastBeat=0;kick=0;flash=0;pin=null;pinUntil=0
    splinters=[];spawnAt=0;serial=0
    $('#shout').textContent='';messageUntil=0;state.ring=state.warn=0
    aim.x=state.w*.33;aim.y=state.h*.53;Object.assign(state.dog,aim)
    $('#sound').blur();$('#sky').dataset.form=form
    $('[data-stance]').textContent=names[form];$('[data-bites]').textContent='0'
    say(form==='stray'?'追上太阳，按住，再松口':techniques[form],2)
    positionSun();readout()
  }
  function finish() {
    cancelInput();setPhase('result');state.flash=0;state.ring=0;state.warn=0
    const earned=bellHits>=2?'drum':hits>=3?'fang':null
    const first=earned&&!owned.has(earned)
    if(earned){owned.add(earned);form=earned}
    state.form=form
    $('[data-result-name]').textContent=earned?names[earned]:hits?'日上有齿':'空口而归'
    $('#witness').textContent=earned==='drum'?'卖铜器的先认出了它：“锣敲得越响，它嚼得越香！”画匠便在它脖子底下添了一面小铜锣。'
      :earned==='fang'?'卖糖的说看见了满嘴牙。画匠数了数日头上的凿印，只给它刻了一根特别长的。'
      :hits?'更夫把牙印描了下来。画匠说，再看清两眼，才好给这东西起个名。':'更夫一口咬定自己听见了狗叫。画匠看了眼日头，把木版翻了个面。'
    $('#printstats').textContent='咬中 '+hits+' 口　·　抢锣 '+bellHits+' 口　·　饱腹 '+Math.round(damage)+'%'
    $('#ability').textContent=earned?(first?'新刻本领 · ':'本领 · ')+(earned==='fang'?'快咬撕下两片日芒，下一口更狠。':'每次锣响，太阳定住一秒。'):'咬中三口，或在两次锣响时松口，乡亲就会给你另画一副模样。'
    $('[data-replay]').firstChild.textContent=earned?'化作'+names[earned]+'再来 ':'再追一回 '
    if(hits){memory.lastPrint={marks:state.marks.slice(),hits,bellHits};save()}
  }
  function takeBite() {
    if(pressTime===null||state.phase!=='play')return
    const charged=state.t-pressTime, mouthful=swallowed
    swallowed=0
    pressTime=null;audio.charge(false);state.charge=0
    const dx=state.dog.x-state.sun.x,dy=state.dog.y-state.sun.y
    if(charged<.18 || Math.hypot(dx,dy)>state.sun.r+32) {
      audio.miss();say(charged<.18?'牙没合拢 · 多蓄一瞬':'咬空了 · 再靠近日轮');return
    }
    const beat=Math.floor(state.t/4)
    const onGong=beat>0&&state.t-beat*4<=.45&&beat!==lastPaidBeat
    if(onGong){bellHits++;lastPaidBeat=beat}
    const quickFang=form==='fang' && charged>=.2 && charged<=.8
    const bite=(onGong?18:quickFang?13:5)+Math.min(1,charged/1.15)*5+mouthful*2
    damage=Math.min(100,damage+bite);hits++
    state.marks.push({angle:Math.atan2(dy,dx),depth:Math.min(.95,.30+bite/32)})
    $('[data-bites]').textContent=String(hits);audio.bite(onGong||quickFang)
    state.hit=true;flash=1;kick=1;escapeDirection=dx<=0?1:-1
    if(quickFang){
      for(const side of [-1,1])splinters.push({x:state.sun.x+escapeDirection*state.sun.r*.65,
        y:state.sun.y+side*state.sun.r*.24,born:state.t,a:side*.38+(escapeDirection<0?Math.PI:0)})
    }
    say(onGong?'当！连锣声也咬下一口':quickFang?'一牙凿穿':'咔嚓 · 日头缺了一块')
    if(damage>=100)finish()
  }
  function press() {
    if(pressTime!==null||state.phase!=='play')return
    audio.unlock();pressTime=state.t;audio.charge(true)
  }
  function sweepSplinters(dt) {
    const {t,sun,dog,w,h}=state
    if(t>=spawnAt) {
      spawnAt=t+.52
      const a=++serial*2.4,r=sun.r*(1.42+.25*Math.sin(serial*3.2))
      splinters.push({x:sun.x+Math.cos(a)*r,y:sun.y+Math.sin(a)*r,born:t,a})
    }
    const reach=Math.min(115,w*.19,h*.2)
    splinters=splinters.filter(p=>{
      const dx=dog.x-p.x,dy=dog.y-p.y,d=Math.hypot(dx,dy)
      if(pressTime!==null&&d<reach&&swallowed<4){
        if(d<9){swallowed++;return false}
        const pull=Math.min(1,dt*(3+6*(1-d/reach)))
        p.x+=(dx-dy*.55)*pull;p.y+=(dy+dx*.55)*pull
      } else {p.x+=Math.cos(p.a)*dt*12;p.y+=Math.sin(p.a)*dt*12}
      return t-p.born<4
    })
  }
  function drawSplinters() {
    const c=canvas.getContext('2d')
    c.save();c.setTransform(canvas.width/state.w,0,0,canvas.height/state.h,0,0)
    for(const p of splinters){
      c.save();c.translate(p.x,p.y);c.rotate(p.a+state.t)
      c.fillStyle='#ffcd69';c.strokeStyle='#52311a';c.lineWidth=1
      c.beginPath();c.moveTo(0,-6);c.lineTo(3,0);c.lineTo(0,6);c.lineTo(-3,1);c.closePath();c.fill();c.stroke();c.restore()
    }
    for(let i=0;i<swallowed;i++){
      const a=state.t*5+i*Math.PI/2
      c.fillStyle='#ffe39a';c.fillRect(state.dog.x+Math.cos(a)*17-2,state.dog.y+Math.sin(a)*10-2,4,4)
    }
    c.restore()
  }
  function target(e) {
    const box=canvas.getBoundingClientRect()
    aim.x=e.clientX-box.left;aim.y=e.clientY-box.top-(e.pointerType==='touch'?23:0)
  }
  canvas.onpointerdown=e=>{
    if(state.phase!=='play'||e.button!==0||activePointer!==null)return
    activePointer=e.pointerId;canvas.setPointerCapture(e.pointerId);target(e);press()
  }
  canvas.onpointermove=e=>{if(state.phase==='play'&&(activePointer===null||activePointer===e.pointerId))target(e)}
  canvas.onpointerup=e=>{if(activePointer===e.pointerId){target(e);activePointer=null;if(!space)takeBite()}}
  canvas.onpointercancel=cancelInput
  window.addEventListener('keydown',e=>{
    if(state.phase!=='play'||e.altKey||e.metaKey||e.ctrlKey)return
    if(e.code==='Space'){e.preventDefault();if(!e.repeat){space=true;press()}}
    if(e.key.startsWith('Arrow')){e.preventDefault();arrows.add(e.key)}
  })
  window.addEventListener('keyup',e=>{
    arrows.delete(e.key)
    if(e.code==='Space'&&space){space=false;if(activePointer===null)takeBite()}
  })
  window.addEventListener('blur',cancelInput)
  document.addEventListener('visibilitychange',()=>{cancelInput();previous=0})
  function positionSun() {
    const {w,h,t}=state,portrait=w/h<.80
    if(state.phase!=='play') {
      state.sun.x=w*(portrait?.63:.735);state.sun.y=h*(portrait?.27:.44)
      state.sun.r=Math.min(w*(portrait?.176:.12),h*.22)
      if(!portrait && state.phase==='result'){state.sun.x=w*.775;state.sun.r*=.84}
      state.dog.x=state.sun.x-state.sun.r*.81;state.dog.y=state.sun.y+state.sun.r*.54;state.facing=1
      return
    }
    const r=Math.max(30,Math.min(w*.094,h*.102,72))
    state.sun.r=r
    const x=clamp(w*(.51+.25*Math.sin(t*.45)+.065*Math.sin(t*1.1))+escapeDirection*kick*r*.74,r+8,w-r-8)
    const y=clamp(h*(.43+.14*Math.sin(t*.61)+.048*Math.cos(t*1.25)),r+45,h-r-34)
    state.sun.x=pin&&t<pinUntil?pin.x:x;state.sun.y=pin&&t<pinUntil?pin.y:y
    canvas.dataset.sunX=state.sun.x.toFixed(1);canvas.dataset.sunY=state.sun.y.toFixed(1)
  }
  function readout() {
    const until=4-state.t%4
    $('[data-time]').textContent=Math.max(0,20-state.t).toFixed(1)
    $('#remaining').textContent='饱腹 '+Math.round(damage)+'%'
    const call=state.ring>.64?'锣响 · 松口！':until<=1?'锣手举槌　'+until.toFixed(1)+' 秒':'下声锣　'+Math.ceil(until)+' 秒'
    if($('[data-gong]').textContent!==call)$('[data-gong]').textContent=call
    if(state.t>messageUntil&&$('#shout').textContent)$('#shout').textContent=''
  }
  function frame(now) {
    const dt=previous?Math.min(.06,(now-previous)/1000):0
    previous=now
    if(!document.hidden){
      age+=dt
      if(state.phase==='play'){
        const prev=state.t;state.t+=dt
        kick=Math.max(0,kick-dt*1.9);flash=Math.max(0,flash-dt*4);state.flash=flash
        state.charge=pressTime===null?0:clamp((state.t-pressTime)/1.15,0,1)
        const cycle=state.t%4,beat=Math.floor(state.t/4)
        if(beat>lastBeat&&state.t<20){lastBeat=beat;audio.gong();if(form==='drum'){pin={x:state.sun.x,y:state.sun.y};pinUntil=state.t+1}}
        if(beat>0&&prev<beat*4+.45&&state.t>=beat*4+.45&&pressTime!==null&&pressTime<=beat*4){
          pressTime=state.t;state.charge=0;swallowed=0;say('锣震散了嘴里的碎光',.9)
        }
        state.ring=beat>0?Math.max(0,1-cycle/.95):0;state.warn=clamp(cycle-3,0,1)
        const speed=dt*Math.min(state.w,state.h)*1.15
        aim.x=clamp(aim.x+(Number(arrows.has('ArrowRight'))-Number(arrows.has('ArrowLeft')))*speed,4,state.w-4)
        aim.y=clamp(aim.y+(Number(arrows.has('ArrowDown'))-Number(arrows.has('ArrowUp')))*speed,5,state.h-5)
        const blend=1-Math.exp(-dt*18),dx=aim.x-state.dog.x
        if(Math.abs(dx)>2)state.facing=dx>0?1:-1
        state.dog.x+=dx*blend;state.dog.y+=(aim.y-state.dog.y)*blend
        positionSun();sweepSplinters(dt);readout()
        if(state.t>=20)finish()
      }
      if(state.phase!=='play'){state.t=age;positionSun()}
      globalThis.HoundArt.draw(canvas,state)
      if(state.phase==='play')drawSplinters()
    }
    requestAnimationFrame(frame)
  }
  $('[data-start]').onclick=start;$('[data-replay]').onclick=start
  $('#back').onclick=()=>{setPhase('title');toolRack()}
  window.addEventListener('resize',resize)
  resize();soundText();toolRack()
  if(Array.isArray(memory.lastPrint?.marks))state.marks=memory.lastPrint.marks.filter(m=>Number.isFinite(m?.angle)&&Number.isFinite(m?.depth)).slice(0,24)
  requestAnimationFrame(frame)
})()
