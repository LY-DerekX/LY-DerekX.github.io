'use strict';
(()=>{
const one=(s,p=document)=>p.querySelector(s),all=(s,p=document)=>Array.from(p.querySelectorAll(s));
const zone=new Intl.DateTimeFormat('en-GB',{timeZone:'Pacific/Auckland',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function tick(){one('#time').textContent=zone.format(new Date())}
tick();setInterval(tick,1000);
const nav=one('nav'),menu=one('.menu');
function toggle(on){nav.classList.toggle('shown',on);menu.setAttribute('aria-expanded',String(on))}
menu.onclick=()=>toggle(!nav.classList.contains('shown'));
document.addEventListener('click',e=>{if(!menu.contains(e.target))toggle(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('shown')){toggle(false);menu.focus()}});
const links=all('nav a');
const spy=new IntersectionObserver(entries=>entries.forEach(e=>{
 const a=links.find(el=>el.hash==='#'+e.target.id);
 if(e.isIntersecting)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')
}),{rootMargin:'-18% 0px -75%'});
links.forEach(a=>spy.observe(one(a.hash)));
one('#socials').append(one('.profiles').cloneNode(true));
const portrait=one('.portrait img');
function missingPortrait(){portrait.hidden=true;portrait.parentNode.classList.add('placeholder')}
portrait.addEventListener('error',missingPortrait);if(portrait.complete&&!portrait.naturalWidth)missingPortrait();
const plate=one('.plate'), player=one('.research-player'), transport=one('.transport');
const studies=all('.study h3 button'), compact=matchMedia('(max-width:760px)'), softer=matchMedia('(prefers-reduced-motion: reduce)');
const filmRoot=new URL('research/',document.currentScript.src).href;
const films=[
 ['touch','A camera scans a curved breast phantom. An articulated probe indents it at two points. Orange contours spread from each touch, with less indentation over the stiff inclusion.'],
 ['tracking','A moving tissue mesh carries an orange target through space. A reticle tracks its centre and a fine line traces its path.'],
 ['grip','A gripper closes around a cube, lifts it across to a second platform and releases it after landing.'],
 ['causal','Light travels between nodes along two alternative paths. Unaffected nodes stay silver.']
];
let active=0, visible=false, stopped=softer.matches, blocked=false, source='', resumeAt=0;
const shouldRun=()=>visible&&!stopped&&!blocked&&!document.hidden&&!one('#lab').open&&!plate.hidden;
function showButton(playing){
 transport.setAttribute('aria-label',playing?'Pause research animation':'Play research animation');
 one('use',transport).setAttribute('href',playing?'#pause':'#play');
}
// Keep just one live decoder. Hold the outgoing frame briefly while the next scene loads.
let still=null, fallbackTimer;
function reveal(){
 if(!still)return;
 const frame=still;
 still=null;clearTimeout(fallbackTimer);
 if(softer.matches||!frame.animate){frame.remove();return}
 frame.animate([{opacity:1},{opacity:0}],{duration:320,easing:'ease-in-out'}).finished.then(()=>frame.remove());
}
function holdFrame(){
 clearTimeout(fallbackTimer);
 if(still){still.remove();still=null}
 if(softer.matches||!visible||player.readyState<2)return;
 const canvas=document.createElement('canvas');
 canvas.width=player.videoWidth;canvas.height=player.videoHeight;
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 ctx.drawImage(player,0,0);
 canvas.setAttribute('aria-hidden','true');
 transport.before(canvas);
 still=canvas;
 fallbackTimer=setTimeout(reveal,resumeAt>0?2600:420);
}
function prepare(){
 if(resumeAt>0)player.preload='auto';
 player.src=source+'.mp4';
 player.muted=true;
}
// Some browsers expose the duration before the requested frame is seekable.
// Wait for a valid time range, even if the user switched themes while paused.
function restorePose(){
 if(!resumeAt||player.readyState<1||player.seeking)return;
 for(let i=0;i<player.seekable.length;i++){
  if(player.seekable.start(i)<=resumeAt&&player.seekable.end(i)>=resumeAt){
   const time=resumeAt;
   resumeAt=0;
   player.currentTime=time;
   return
  }
 }
}
for(const event of ['loadedmetadata','loadeddata','canplay','progress','canplaythrough']){
 player.addEventListener(event,restorePose)
}
function playback(){
 if(resumeAt&&visible&&!plate.hidden&&!document.hidden&&!player.hasAttribute('src'))prepare();
 if(!shouldRun()){
  if(!player.paused)player.pause();
  showButton(false);
  return;
 }
 if(!player.hasAttribute('src'))prepare();
 if(!player.paused)return;
 const requested=source;
 player.play().catch(e=>{
  if(requested!==source||e.name==='AbortError')return;
  blocked=true;showButton(false)
 })
}
function placeFilm(){
 const target=compact.matches?studies[active].closest('article'):one('.work');
 if(plate.parentNode!==target){
  if(compact.matches)target.insertBefore(plate,one('div',target));
  else target.prepend(plate);
 }
 plate.hidden=compact.matches&&studies[active].getAttribute('aria-expanded')==='false';
 playback()
}
function setFilm(i){
 const next=filmRoot+document.documentElement.dataset.theme+'/'+films[i][0];
 if(next!==source){
  const sameScene=active===i&&source!=='';
  resumeAt=sameScene?(resumeAt||player.currentTime):0;
  holdFrame();
  player.pause();
  player.removeAttribute('src');
  player.preload='none';
  source=next;blocked=false;
  player.poster=source+'.webp';
  player.load();
 }
 active=i;
 player.setAttribute('aria-label',films[i][1]);
 placeFilm()
}
player.addEventListener('playing',()=>{restorePose();if(!resumeAt&&!player.seeking)reveal();showButton(true)});
player.addEventListener('seeked',()=>{if(!resumeAt)reveal()});
player.addEventListener('pause',()=>showButton(false));
transport.onclick=()=>{
 stopped=!player.paused;
 if(blocked&&player.error)player.removeAttribute('src');
 blocked=false;playback()
};
new IntersectionObserver(([entry])=>{
 visible=entry.isIntersecting;playback()
}).observe(plate);
document.addEventListener('visibilitychange',playback);
document.addEventListener('appearance',()=>setFilm(active));
new MutationObserver(playback).observe(one('#lab'),{attributes:true,attributeFilter:['open']});
softer.addEventListener('change',e=>{stopped=e.matches;playback()});
compact.addEventListener('change',placeFilm);
setFilm(0);
studies.forEach((btn,i)=>btn.onclick=()=>{
 const opening=btn.getAttribute('aria-expanded')!=='true';
 studies.forEach((b,j)=>{
  const expanded=opening&&i===j;
  b.setAttribute('aria-expanded',String(expanded));
  one('#'+b.getAttribute('aria-controls')).hidden=!expanded
 });
 setFilm(i);
 if(!opening)return;
 if(compact.matches)btn.scrollIntoView({block:'start'});
 else if(plate.getBoundingClientRect().top<one('header').offsetHeight-5||plate.getBoundingClientRect().bottom>innerHeight+5){
  one('.work').scrollIntoView({block:'center'})
 }
});
const awards=[
 ['2027–2029','MBIE Catalyst: Seeding General Grant','PI','Seeing and Feeling the Lumpectomy Cavity: AI-Driven Soft Robotic Palpation for Breast Cancer Surgery','Funded by New Zealand’s Ministry of Business, Innovation and Employment. Administered by Royal Society Te Apārangi.'],
 ['Jan–Jun 2027','Auckland Bioengineering Institute (ABI) Research Development Fund','AI','Embodied Conversational AI Companion for Healthy Ageing'],
 ['2026–2028','Health Research Council of New Zealand (HRC) Explorer Grant','PI','Physics-Constrained AI for Marker-less Tumour Localisation in Breast Surgery'],
 ['2026–2027','OpenAI ChatGPT for Academic Researchers Program','Lead Applicant','12 months of research access, USA'],
 ['2026','Gold Reviewer Award','Honour','International Conference on Machine Learning (ICML)'],
 ['2026–2027','Beijing Dajia Internet Information Technology Research Grant','PI','Supply Value and Cannibalization Effect of Recommendation System'],
 ['2025','ABI Research Project Fund (Consolidate)','AI','Foundation Models for Dynamic Human-Space Understanding in Clinical Environments'],
 ['2025','ABI Rapid-test Project Fund','PI','Force-Augmented Visual Tracking for Soft Tissue Deformation in Mixed-Reality Surgical Guidance'],
 ['2024–2025','Industry-Sponsored Research Grant','PI','Development of a Large Language Model Bridge Agent, China'],
 ['2025','Excellent Doctoral Dissertation','Honour','Tongji University']
];
const list=one('#award-rows'),more=one('#more-grants'),filters=all('[data-filter]');
let filter='all',expanded=false;
const create=(parent,tag,str,cl='')=>{const el=document.createElement(tag);if(str)el.textContent=str;el.className=cl;parent.append(el);return el};
function showGrants(){
 filters.forEach(f=>f.setAttribute('aria-pressed',String(filter===f.dataset.filter)));
 list.replaceChildren();
 let sel=awards.filter(a=>filter==='all'||a[2]===filter);
 more.hidden=sel.length<=6;
 more.textContent=expanded?'Show fewer':'Show all grants and honours ('+sel.length+')';
 more.setAttribute('aria-expanded',String(expanded));
 for(const [date,title,role,desc,admin] of sel.slice(0,expanded?sel.length:6)){
   const row=create(list,'article','','award');create(row,'time',date);const box=create(row,'div');create(box,'h3',title);create(box,'p',desc);
   if(admin)create(box,'p',admin,'admin');
   create(row,'span',role,'role '+role.toLowerCase()).title=({AI:'Associate Investigator',PI:'Principal Investigator'})[role]||role;
 }
}
filters.forEach(f=>f.onclick=()=>{filter=f.dataset.filter;expanded=false;showGrants()});
more.onclick=()=>{expanded=!expanded;showGrants();if(!expanded)more.scrollIntoView({block:'center'})};
showGrants();
const toast=one('#toast');let timer;
function notify(msg){clearTimeout(timer);toast.textContent=msg;toast.classList.add('open');timer=setTimeout(()=>toast.classList.remove('open'),2300)}
async function copy(text,message){
 try{await navigator.clipboard.writeText(text);notify(message)}
 catch{const dlg=one('#fallback');one('textarea',dlg).value=text;dlg.showModal();one('textarea',dlg).select()}
}
all('dialog').forEach(d=>{one('.close',d).onclick=()=>d.close();d.addEventListener('click',e=>{if(e.target===d&&!e.target.matches('#fallback'))d.close()})});
const extra=['International Conference on Learning Representations','Proceedings of the AAAI Conference on Artificial Intelligence, 39(12)','Robotics and Computer-Integrated Manufacturing, 86, 102664','Computers in Industry, 154, 104040'];
all('.cite').forEach((button,i)=>button.onclick=()=>{
 const art=button.closest('article'),title=one('h3 a',art),authors=one('p',art).textContent.replace(/ \([^)]+\)/g,'');
 const entry=authors+', “'+title.textContent+',” '+extra[i]+', '+one('time',art).textContent+'. '+title.href;
 copy(entry,'Citation copied')
});
one('.copy-mail').onclick=()=>copy(one('.reach>a').textContent,'Email copied');
let ctx,main;
const sound=one('#audio'),freeze=one('#freeze');
function startAudio(){
 ctx=new AudioContext();main=ctx.createGain();main.gain.value=0;main.connect(ctx.destination);
 [110,164.81,220.24,277.18,329.63].forEach((f,i)=>{
  const osc=ctx.createOscillator(),amp=ctx.createGain(),lfo=ctx.createOscillator(),mod=ctx.createGain();
  osc.frequency.value=f;amp.gain.value=.045/(1+i*.6);lfo.frequency.value=.035+i*.014;mod.gain.value=amp.gain.value*.73;
  lfo.connect(mod);mod.connect(amp.gain);osc.connect(amp);amp.connect(main);lfo.start();osc.start();
 });
}
let enabled=false;
sound.onclick=async()=>{
 try{if(!ctx)startAudio();await ctx.resume();enabled=!enabled;sound.setAttribute('aria-pressed',String(enabled));one('.audioLabel').textContent=enabled?'Sound on':'Sound off';main.gain.setTargetAtTime(enabled?.88:0,ctx.currentTime,.22)}
 catch{notify('Audio is unavailable in this browser')}
};
document.addEventListener('visibilitychange',()=>{if(ctx&&enabled){if(document.hidden)ctx.suspend();else ctx.resume()}});
document.addEventListener('note',e=>{
 if(!ctx||!enabled)return;
 const now=ctx.currentTime,osc=ctx.createOscillator(),a=ctx.createGain();osc.frequency.value=[293.66,329.63,440,493.88,554.37,659.25][Math.min(5,Math.floor(e.detail*6))]||440;
 a.gain.setValueAtTime(.00001,now);a.gain.exponentialRampToValueAtTime(.087,now+.024);a.gain.exponentialRampToValueAtTime(.00001,now+1.7);osc.connect(a);a.connect(main);osc.start();osc.stop(now+1.8)
});
})();
