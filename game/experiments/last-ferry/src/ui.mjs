export const $=id=>document.getElementById(id);
export const art=JSON.parse($('media').textContent);
$('media').remove();
export const images={};
export async function loadArt(){
 await Promise.all(Object.entries(art).map(async ([n,url])=>{
  const pic=({lu:$('lu'),yun:$('yun'),logo:$('logotype')})[n]||new Image();
  images[n]=pic;pic.src=url;
  await pic.decode();
 }));
}
const paths={
 next:'M3 12h18m-7-6 7 6-7 6',back:'M21 12H3m7-6-7 6 7 6',
 down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',
 close:'M5 5l14 14M5 19 19 5',
 swap:'M2 7h18l-4-4m6 14H4l4 4',again:'M3 5v6h6M4 10a8 8 0 1 1 1 8',
 sound:'M3 9h4l5-5v16l-5-5H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
 mute:'M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m0-6-6 6',
 settings:'M3 6h4m4 0h10M3 18h4m4 0h10M3 12h11m4 0h3M11 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm7 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm-7 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
 ferry:'M1 13q11 3 22 0l-4 5H5Zm4 0 2-7h9l3 7M4 6h15m-9 0v8m4-8v8M2 21q3-2 6 0 3 1 6 0 3-2 8 0',
 log:'M3 5q5-2 9 1 4-3 9-1v14q-5-1-9 1-4-2-9-1Zm9 1v14',
 ticket:'M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6Zm12 1v1m0 4v2m0 4v1',
 map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3Zm6-3v15m6-12v15',
 moon:'M19 17a9 9 0 1 1-10-14q-3 15 10 14Z',
 light:'M5 7q7-9 14 0v9q-7 8-14 0Zm3-4h8M6 7h12M6 16h12M12 20v3',
 save:'M12 3v13l-5-5m10 0-5 5M3 15v5h18v-5',
 load:'M12 16V3l-5 5m10 0-5-5M3 15v5h18v-5',
 pause:'M7 5v14m10-14v14',play:'M7 4v16l13-8Z',
 undo:'M3 12l5-5m-5 5 5 5M4 12h10q7 0 7 7',
 eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
 check:'M4 12l5 5L20 6',pin:'M5 10a7 7 0 1 1 14 0q0 4-7 12-7-8-7-12Zm10 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 sun:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1'
};
export const ico=key=>'<svg class="i i-'+key+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7" aria-hidden="true"><path d="'+paths[key]+'"/></svg>';
export const btn=(action,label,style='',more='')=>'<button type="button" data-a="'+action+'" class="'+style+'" '+more+'>'+label+'</button>';
export const tool=(key,title,icon=key,style='tool')=>btn(key,ico(icon),style,'aria-label="'+title+'" title="'+title+'"');
export function show(name){
 for(const id of ['home','crossing','morning','ending'])$(id).hidden=name!==id;
 $('stage').dataset.scene=name;
}
let alarm=0;
export function toast(message,delay=2600){
 const b=$('toast');
 clearTimeout(alarm);b.textContent=message;b.hidden=false;
 alarm=setTimeout(()=>b.hidden=true,delay);
}
export function download(blob,name){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=name;
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),25000);
}
export function face(i){
 return '<span class="face" aria-hidden="true" style="--x:'+i%3*50+'%;--y:'+Math.floor(i/3)*100+'%"></span>';
}
export const person=(role)=>'<span class="portrait" aria-hidden="true" style="background-image:var(--'+(role?'yun':'lu')+')"></span>';
export const safe=s=>String(s).replace(/[&"<>]/g,q=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[q]));
