(function(){
'use strict';
const $=sel=>document.querySelector(sel), $$=sel=>[...document.querySelectorAll(sel)];
const all=window.BINAS, lookup=Object.fromEntries(all.map(w=>[w.id,w]));
const q=new URLSearchParams(location.search);
const room=$('#room'), viewer=$('#viewer'), stage=$('.zoomable'), large=$('#large'), zoom=$('#zoom');
const page=document.body.dataset.page;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const pad=n=>String(n).padStart(2,'0');
const limit=(v,min,max)=>Math.max(min,Math.min(v,max));
const ref=w=>w.title||w.alt;
function animate(el,props,time=360){
 if(!reduced.matches && el.animate)el.animate(props,{duration:time,easing:'cubic-bezier(.2,.7,.2,1)'});
}
let selection=all, current=0, tour, detailList, detailIndex, variant=false;
const toggle=$('.toggle');
$('.skip').href=location.pathname+location.search+'#inhalt';
if(page==='Kontakt'&&q.get('anliegen')==='auftrag') $('#reach-label').textContent='Auftragsmalerei';
function menu(isOpen){
 document.body.classList.toggle('menu-open',isOpen);
 toggle.setAttribute('aria-expanded',String(isOpen));
 toggle.setAttribute('aria-label',isOpen?'Menü schliessen':'Menü öffnen');
 $('main').inert=isOpen;
 $('footer').inert=isOpen;
}
toggle.addEventListener('click',()=>menu(!document.body.classList.contains('menu-open')));
matchMedia('(min-width:941px)').addEventListener('change',()=>menu(false));
window.addEventListener('pageshow',()=>menu(false));
$$('[data-close]').forEach(btn=>btn.addEventListener('click',()=>btn.closest('dialog').close()));
function openRoom(items,start=0){
 room.showModal();
 tour=window.initRaum($('#hall'),items,start,i=>openViewer(items,i));
}
room.addEventListener('close',()=>{tour?.();tour=null});
const mount=$('.mount'), canvas=$('.canvas-art'), choose=ids=>ids.map(id=>lookup[id]);
const featured=mount?choose(mount.dataset.series.split(' ')):[];
if(page==='Neuste-Kunstwerke'||page==='Crazy-Rusty')selection=choose($$('.salon [data-view]').map(c=>c.dataset.view));
if(mount) {
 const face=$('.face');
 let hand=null,blockClick=false;
 function tilt(x,y){canvas.style.setProperty('--turn',x+'deg');canvas.style.setProperty('--pitch',y+'deg')}
 function rest(){canvas.style.removeProperty('--turn');canvas.style.removeProperty('--pitch');canvas.classList.remove('held')}
 canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  hand={x:e.clientX,y:e.clientY,id:e.pointerId};
  blockClick=false;
  canvas.setPointerCapture(e.pointerId);
 });
 canvas.addEventListener('pointermove',e=>{
  if(hand && hand.id===e.pointerId){
   const dx=e.clientX-hand.x,dy=e.clientY-hand.y;
   if(Math.hypot(dx,dy)>5)blockClick=true;
   if(blockClick){canvas.classList.add('held');tilt(limit(-8+dx*.32,-62,62),limit(-dy*.24,-37,37))}
  }else if(!hand&&e.pointerType==='mouse'&&!reduced.matches){
   const r=mount.getBoundingClientRect();
   tilt(-8+((e.clientX-r.left)/r.width-.5)*10,(.5-(e.clientY-r.top)/r.height)*8);
  }
 });
 ['pointerup','pointercancel','lostpointercapture'].forEach(ev=>canvas.addEventListener(ev,()=>{hand=null;rest()}));
 canvas.addEventListener('pointerleave',()=>{if(!hand)rest()});
 canvas.addEventListener('click',e=>{if(blockClick&&e.detail){e.stopPropagation();blockClick=false}});
 window.addEventListener('resize',sizePainting);
 function sizePainting(){
  const work=featured[current],ratio=work.w/work.h;
  const maxWidth=document.documentElement.clientWidth*(matchMedia('(max-width:760px)').matches ? .825 : .415);
  mount.style.setProperty('--w',`min(calc(var(--h) * ${ratio}), ${maxWidth}px)`);
  mount.style.setProperty('--height',`min(var(--h), ${maxWidth/ratio}px)`);
 }
 sizePainting();
 window.changeWork=step=>{
  current=(current+step+featured.length)%featured.length;
  const work=featured[current];
  rest();sizePainting();
  face.src=work.src;face.alt=work.alt;
  canvas.style.setProperty('--face',`url("${work.src}")`);
  canvas.dataset.view=work.id;
  canvas.setAttribute('aria-label',work.title+' vergrössern');
  $('.caption').dataset.view=work.id;
  $('.caption strong').textContent=work.title;
  $('.caption span span').textContent=work.size;
  $('.caption span span').hidden=!work.size;
  $('#num').textContent=pad(current+1);
  $('.track i').style.width=(current+1)/featured.length*100+'%';
  animate(canvas,[{opacity:.25,transform:`translateX(${Math.sign(step)*35}px) rotateY(${Math.sign(step)*-25}deg)`},{opacity:1,transform:'rotateY(-8deg)'}],480);
  animate($('.caption'),[{opacity:.1},{opacity:1}]);
 };
 $$('[data-slide]').forEach(b=>b.addEventListener('click',()=>window.changeWork(+b.dataset.slide)));
}
$$('[data-room]').forEach(b=>b.addEventListener('click',()=>{
 if(mount){
  const lead=featured[current];
  openRoom([lead,...all.filter(w=>w!==lead)]);
 }else openRoom(selection);
}));
const grid=$('#grid');
if(grid){
 const more=$('#more'), filters=$$('[data-filter]'), options=filters.map(b=>b.dataset.filter);
 let shown=0;
 const expand=$('.caption .ic-expand')?.outerHTML||'<svg class="ic" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5"/></svg>';
 function append(){
  const end=Math.min(shown+18,selection.length);
  const batch=selection.slice(shown,end);
  grid.insertAdjacentHTML('beforeend',batch.map(w=>`<button class="card" data-view="${w.id}" aria-label="${ref(w)}${w.sold?', verkauft':''} ansehen"><span class="photo"><img loading="lazy" src="${w.thumb}" width="${w.w}" height="${w.h}" alt="${w.alt}"><span class="zoom-cue">${expand}</span></span><span class="cap">${ref(w)}<small>${w.sold?'Verkauft':w.size}</small></span></button>`).join(''));
  shown=end;more.hidden=shown===selection.length;
 }
 function filter(key){
  if(!options.includes(key))key='Alle';
  filters.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===key)));
  selection=all.filter(w=>key==='Alle'||(key==='Verkauft'?w.sold:key==='Aktuell'?!w.sold:w.group===key));
  $('#total').textContent=selection.length+' Werke';
  shown=0;grid.replaceChildren();append();
 }
 more.addEventListener('click',e=>{const start=shown;append();if(e.detail===0)grid.children[start]?.focus()});
 filters.forEach(b=>b.addEventListener('click',()=>{
  filter(b.dataset.filter);
  if(location.protocol.startsWith('http')){
   const url=new URL(location.href);
   if(b.dataset.filter==='Alle')url.searchParams.delete('thema');else url.searchParams.set('thema',b.dataset.filter);
   history.replaceState(null,'',url);
   $('.skip').href=url.pathname+url.search+'#inhalt';
  }
 }));
 filter(q.get('thema'));
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-view]');
 if(!button)return;
 const work=lookup[button.dataset.view];
 let list=selection;
 if(mount)list=button.closest('.hero')?featured:choose($$('.subjects [data-view]').map(el=>el.dataset.view));
 openViewer(list,list.indexOf(work));
});
function email(w){
 const subject=w.sold?'Ähnliche Auftragsarbeit':'Anfrage zum Bild';
 const id=ref(w);
 const src=(w.variant&&variant?w.variant:w).id;
 const message=`Guten Tag Sabine\n\n${w.sold?'Ich interessiere mich für eine Auftragsarbeit, inspiriert von':'Ich interessiere mich für'} «${id}»${w.size?' ('+w.size+')':''}.\n${w.sold?'Welche Möglichkeiten gibt es dafür?':'Ist das Werk noch erhältlich und wie viel kostet es?'}\n\n${!w.title?'Bildreferenz: '+src+'\n\n':''}Freundliche Grüsse\n`;
 return 'mailto:bus.sab@bluewin.ch?subject='+encodeURIComponent(subject+' – '+id)+'&body='+encodeURIComponent(message);
}
function openViewer(list,i){
 detailList=list;
 detailIndex=Math.max(0,i);
 variant=false;
 showDetail();
 viewer.showModal();
}
viewer.addEventListener('close',()=>{
 if(room.open)tour?.select?.(detailIndex);
 else if(detailList===featured&&detailIndex!==current)window.changeWork(detailIndex-current);
});
function showDetail(){
 const w=detailList[detailIndex];
 setZoom(false);
 large.src=variant?w.variant.src:w.src;
 large.alt=w.alt+(variant?' – Aufnahme im Raum':'');
 $('#workTitle').textContent=ref(w);
 $('#workInfo').textContent=['Sabine Buser',w.group,w.size,w.sold?'Verkauft':''].filter(Boolean).join(' · ');
 $('#position').textContent=pad(detailIndex+1)+' / '+pad(detailList.length);
 $('#alternative').hidden=!w.variant;
 $('#alternative').textContent=variant?'Werkansicht':'Raumfoto';
 $('#ask').href=email(w);$('#ask span').textContent=w.sold?'Ähnliches anfragen':'Werk anfragen';
 animate(large,[{opacity:.25},{opacity:1}],240);
}
function move(step){
 detailIndex=(detailIndex+step+detailList.length)%detailList.length;
 variant=false;showDetail();
}
$$('[data-move]').forEach(b=>b.addEventListener('click',()=>move(+b.dataset.move)));
$('#alternative').addEventListener('click',()=>{variant=!variant;showDetail()});
let enlarged=false, drag=null, tx=0,ty=0,block=false;
const scale=2.45;
function pan(x,y){
 const r=stage.getBoundingClientRect();
 const ratio=large.naturalWidth/large.naturalHeight||1;
 const mx=Math.max(0,(scale*Math.min(r.width,r.height*ratio)-r.width)/2);
 const my=Math.max(0,(scale*Math.min(r.height,r.width/ratio)-r.height)/2);
 tx=limit(x,-mx,mx);ty=limit(y,-my,my);
 large.style.transform=enlarged?`translate(${tx}px,${ty}px) scale(${scale})`:'none';
}
function setZoom(to,x=0,y=0){
 enlarged=to;stage.classList.toggle('enlarged',to);
 zoom.setAttribute('aria-pressed',String(to));
 zoom.title=to?'Bild verkleinern':'Bild vergrössern';
 zoom.setAttribute('aria-label',zoom.title);
 pan(x,y);
}
zoom.addEventListener('click',()=>setZoom(!enlarged));
stage.addEventListener('click',e=>{
 if(block)return;
 const r=stage.getBoundingClientRect();
 setZoom(!enlarged,(r.left+r.width/2-e.clientX)*(scale-1),(r.top+r.height/2-e.clientY)*(scale-1));
});
stage.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;
 block=false;drag={id:e.pointerId,x:e.clientX,y:e.clientY,tx,ty};
 stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove',e=>{
 if(drag?.id!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(Math.hypot(dx,dy)>5)block=true;
 if(enlarged)pan(drag.tx+dx,drag.ty+dy);
});
stage.addEventListener('pointerup',e=>{
 if(drag?.id!==e.pointerId)return;
 const dx=e.clientX-drag.x;
 if(!enlarged&&Math.abs(dx)>48){block=true;move(dx<0?1:-1)}
 drag=null;
});
stage.addEventListener('pointercancel',()=>{drag=null});
window.addEventListener('resize',()=>{if(viewer.open&&enlarged)pan(tx,ty)});
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(document.body.classList.contains('menu-open')){
  if(e.key==='Escape'){menu(false);toggle.focus()}
  return;
 }
 if(viewer.open&&enlarged&&e.key==='Escape'){e.preventDefault();setZoom(false);return}
 const dir=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
 if(!dir)return;
 if(viewer.open){e.preventDefault();move(dir)}
 else if(!room.open&&mount&&window.scrollY<innerHeight*.6){e.preventDefault();window.changeWork(dir)}
});
$('[data-copy]')?.addEventListener('click',async()=>{
 try{await navigator.clipboard.writeText('bus.sab@bluewin.ch');$('#notice').textContent='Adresse kopiert.'}
 catch{
  const sel=window.getSelection();sel.selectAllChildren($('.mailrow a'));$('#notice').textContent='Die Adresse ist markiert. Bitte kopiere sie über das Menü.';
 }
});
})();
