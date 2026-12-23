'use strict';
(()=>{
const get=id=>document.getElementById(id);
const lab=get('lab'),canvas=get('lab-canvas'),ctx=canvas.getContext('2d'),bar=get('bar'),score=get('score'),result=get('result'),mark=get('mark');
const W=560,H=456,pad=36,sw=W-2*pad,sh=H-2*pad;
let spot,probe,down=false,known=false,marked=false,depth=0,handle,previous=0,shouldReduce=matchMedia('(prefers-reduced-motion: reduce)');
let lastNote=0;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function newSurface(){
 spot={x:75+Math.random()*(W-150),y:75+Math.random()*(H-150)};
 probe={x:W/2,y:H/2};known=down=marked=false;depth=0;
 result.textContent='One hidden spot. Unlimited probes.';mark.disabled=true;mark.textContent='Mark this spot';score.textContent='—';bar.style.width='0%';draw()
}
document.querySelectorAll('[data-lab]').forEach(el=>el.addEventListener('click',()=>{
 lab.showModal();newSurface();canvas.focus({preventScroll:true})
}));
lab.addEventListener('close',()=>{cancelAnimationFrame(handle);handle=0;down=false});
get('reset').onclick=()=>{newSurface();canvas.focus({preventScroll:true})};
function radius(){return Math.hypot(spot.x-probe.x,spot.y-probe.y)}
function stiffness(){return .12+.88*Math.exp(-((radius()/78)**2))}
function measure(){
 known=true;mark.disabled=false;
 const val=stiffness();
 bar.style.width=score.textContent=Math.round(100*val)+'%';
 result.textContent=val>.79?'Very firm. Check around the edges.':val>.38?'Getting firmer. Try nearby.':'Soft here. Explore further away.';
 if(performance.now()-lastNote>200){document.dispatchEvent(new CustomEvent('note',{detail:val}));lastNote=performance.now()}
 request()
}
function locate(e){
 const r=canvas.getBoundingClientRect();probe.x=clamp((e.clientX-r.left)/r.width*W,pad,W-pad);probe.y=clamp((e.clientY-r.top)/r.height*H,pad,H-pad);measure()
}
canvas.onpointerdown=e=>{
 if(marked||e.button!==0)return;
 down=true;canvas.setPointerCapture(e.pointerId);locate(e);
};
canvas.onpointermove=e=>{if(down&&!marked)locate(e)};
function up(){if(down){down=false;request()}}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=canvas.onblur=up;
canvas.onkeydown=e=>{
 if(marked)return;
 if(e.key.startsWith('Arrow')){
  e.preventDefault();const step=e.shiftKey?28:11;
  probe.x=clamp(probe.x+(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))*step,pad,W-pad);
  probe.y=clamp(probe.y+(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))*step,pad,H-pad);
  if(down)measure();else{known=false;mark.disabled=true;score.textContent='—';bar.style.width='0';result.textContent='Hold space here to measure stiffness.';request()}
 }else if(e.code==='Space'){e.preventDefault();down=true;measure()}
 else if(e.key==='Enter'&&known){e.preventDefault();mark.click()}
};
canvas.onkeyup=e=>{if(e.code==='Space'){e.preventDefault();up()}};
mark.onclick=()=>{
 if(marked){newSurface();canvas.focus({preventScroll:true});return}
 if(!known)return;
 marked=true;down=false;const hit=radius()<=47;
 result.textContent=hit?'Found it! Your mark is inside the stiff region.':'The orange circle shows the stiff spot. The cross marks your guess.';
 mark.textContent='Try again';document.dispatchEvent(new CustomEvent('note',{detail:hit?.9:.1}));request()
};
function request(){if(!handle&&lab.open)handle=requestAnimationFrame(draw)}
function draw(now=performance.now()){
 handle=0;const scale=Math.min(2,devicePixelRatio||1);
 if(canvas.width!==Math.round(W*scale)){canvas.width=Math.round(W*scale);canvas.height=Math.round(H*scale)}
 ctx.setTransform(scale,0,0,scale,0,0);
 ctx.clearRect(0,0,W,H);
 const goal=down?(1.1-stiffness())*63:0;
 const dt=Math.min(40,Math.max(1,now-previous));previous=now;
 depth+=shouldReduce.matches?(goal-depth):(goal-depth)*(1-Math.exp(-dt*.014));
 if(Math.abs(goal-depth)>.07)request();else depth=goal;
 // Gaussian indentation on an elastic sheet. The same probe load depresses softer areas more.
 const point=(x,y)=>{
   const dx=x-probe.x,dy=y-probe.y,bend=depth*Math.exp(-(dx*dx+dy*dy)/4750);
   return [x-dx*bend/228,y+(.76-dy/220)*bend]
 };
 if(marked){
   const g=ctx.createRadialGradient(spot.x,spot.y,4,spot.x,spot.y,92);
   g.addColorStop(0,'#ff6708de');g.addColorStop(.48,'#ff791a91');g.addColorStop(1,'#ff7d2f00');
   ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
   ctx.strokeStyle='#dc4300';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(spot.x,spot.y,47,0,Math.PI*2);ctx.stroke()
 }
 ctx.lineWidth=1;
 for(let row=0;row<=48;row++){
  ctx.beginPath();
  for(let col=0;col<=61;col++){
   let [x,y]=point(pad+col*8,pad+row*8);if(!col)ctx.moveTo(x,y);else ctx.lineTo(x,y);
   ctx.fillStyle=marked?(document.documentElement.dataset.theme==='night'?'#f7e2ceab':'#4e3119a1'):'#ec5209';ctx.fillRect(x-1.25,y-1.25,2.5,2.5)
  }
  ctx.strokeStyle=marked?'#6e4c3319':'#f16c313d';ctx.stroke()
 }
 for(let col=0;col<=61;col++){
  ctx.beginPath();
  for(let row=0;row<=48;row++){
   let [x,y]=point(pad+col*8,pad+row*8);if(!row)ctx.moveTo(x,y);else ctx.lineTo(x,y)
  }
  ctx.stroke()
 }
 const [x,y]=point(probe.x,probe.y);
 ctx.strokeStyle=document.documentElement.dataset.theme==='night'?'#ffffff':'#191919';ctx.lineWidth=1.7;ctx.beginPath();ctx.arc(x,y,17,0,Math.PI*2);ctx.stroke();
 ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(x-9,y);ctx.lineTo(x+9,y);ctx.moveTo(x,y-9);ctx.lineTo(x,y+9);ctx.stroke();
 if(down){ctx.fillStyle=ctx.strokeStyle;ctx.fillRect(x-1.2,y-65,2.4,40);ctx.beginPath();ctx.arc(x,y-65,6,0,Math.PI*2);ctx.fill()}
}
})();
