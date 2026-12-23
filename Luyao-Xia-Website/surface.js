'use strict';
(()=>{
const stage=document.getElementById('stage'), hand=document.getElementById('hand'), canvas=document.getElementById('terrain'),ctx=canvas.getContext('2d',{alpha:true});
const toggles=[...document.querySelectorAll('[data-mode]')],freeze=document.getElementById('freeze'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const {sin,cos,exp,sqrt,PI,abs,min,max}=Math,clamp=(n,a,b)=>min(max(n,a),b),tau=PI*2;
let w,h,r,tipX,tipY,handW,mobile,shimmer,night,leftLimit;
let t=0,last=0,req=0,paused=reduce.matches,mode=0,hold=false,pressure=0,speed=0,dx=0,dy=0,aimX=0,aimY=0;
let waves=[],cursor=null,visible=true;
const isLink=e=>!!e.target.closest('a,button,.instruments,.intro');
const poke=(x,y)=>{waves.push({x,y,start:t});if(waves.length>4)waves.shift()};
const note=x=>document.dispatchEvent(new CustomEvent('note',{detail:clamp(x/w,0,1)}));
function size(){
 night=document.documentElement.dataset.theme==='night';
 leftLimit=document.querySelector('.quick').getBoundingClientRect().bottom-stage.getBoundingClientRect().top;
 w=stage.clientWidth;h=stage.clientHeight;mobile=w<=760;
 r=min(window.devicePixelRatio||1,2,Math.max(1,2200/w));canvas.width=Math.ceil(w*r);canvas.height=Math.ceil(h*r);ctx.setTransform(r,0,0,r,0,0);
 if(mobile){
  tipX=w*.374;handW=w*1.045;tipY=max(h*.724,leftLimit+handW*.574+12);
  tipY=min(h*.792,tipY);
 }else{
  tipX=w*(night?.57:.562);handW=clamp((night?1.14:1.07)*h,.551*w,.666*w);tipY=min(h*(night?.68:.662),handW*(night?.586:.627));
 }
 stage.style.setProperty('--mx',tipX+'px');stage.style.setProperty('--my',tipY+'px');stage.style.setProperty('--hw',handW+'px');
 desktopReset();
 shimmer=ctx.createLinearGradient(0,h*.80,0,h*.996);const bg=night?'1,1,1':'250,250,248';
 shimmer.addColorStop(0,'rgba('+bg+',0)');shimmer.addColorStop(.45,'rgba('+bg+',.54)');shimmer.addColorStop(1,'rgba('+bg+',1)');
 schedule();
}
function desktopReset(){
 dx=dy=aimX=aimY=0;waves=[];cursor=null;hold=false;pressure=speed=0;
}
function setPaused(v){
 paused=v;freeze.setAttribute('aria-label',v?'Play animation':'Pause animation');
 freeze.title=v?'Play animation':'Pause animation';freeze.querySelector('use').setAttribute('href',v?'#play':'#pause');
 if(v)desktopReset();schedule()
}
reduce.addEventListener('change',e=>setPaused(e.matches));
freeze.onclick=()=>setPaused(!paused);
toggles.forEach((btn,i)=>btn.onclick=()=>{
 mode=i;toggles.forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));waves=[];
 if(!paused)poke(tipX,tipY);note(w*(i+1)*.25);schedule()
});
function move(e){
 const b=stage.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
 if(!hold&&e.pointerType==='touch')return;
 if(!hold&&isLink(e)){aimX=aimY=0;cursor=null;return}
 aimX=clamp((x-tipX)*.105,-w*.04,w*.04);aimY=clamp((y-tipY)*.055,-h*.02,h*.015);
 if(y>tipY-h*.18)cursor={x,y};else cursor=null;
}
stage.addEventListener('pointerdown',e=>{
 if(e.button!==0||isLink(e)||paused)return;
 hold=true;move(e);const b=stage.getBoundingClientRect();let x=e.clientX-b.left,y=e.clientY-b.top;
 poke(x,y>tipY-h*.12?y:tipY);note(x);
});
stage.addEventListener('pointermove',move);
function release(){hold=false;cursor=null;aimX=aimY=0}
stage.addEventListener('pointerleave',release);
window.addEventListener('pointerup',e=>{hold=false;if(e.pointerType==='touch')release()});
window.addEventListener('pointercancel',release);
function schedule(){if(!req&&visible&&!document.hidden)req=requestAnimationFrame(draw)}
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0;schedule()}).observe(stage);
document.addEventListener('visibilitychange',()=>{last=0;schedule()});
new ResizeObserver(size).observe(stage);
document.addEventListener('appearance',size);
document.fonts.ready.then(size);
const lab=document.getElementById('lab');
new MutationObserver(()=>{if(!lab.open)schedule()}).observe(lab,{attributes:true,attributeFilter:['open']});
const gradient=(x,y,r,c1,c2,c3)=>{
 let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c1);g.addColorStop(.35,c2);g.addColorStop(1,c3);
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
};
function draw(now){
 req=0;if(!w||!visible||document.hidden||lab.open)return;
 if(!paused&&last&&now-last<24){schedule();return}
 const dt=min(.046,((now-last)||16)/1000);last=now;
 if(!paused){t+=dt;speed+=((hold?1:0)-pressure)*215*dt;speed*=exp(-12*dt);pressure+=speed*dt;dx+=(aimX-dx)*(1-exp(-4*dt));dy+=(aimY-dy)*(1-exp(-4*dt))}
 const centerX=tipX+dx, contact=tipY+dy+pressure*h*.046+2.6*sin(t*1.7),yScale=mobile?.60:.41;
 hand.style.transform=(night?'translate(-10.28%,-92.55%)':'translate(-10.55%,-98%)')+' translate('+dx.toFixed(2)+'px,'+(contact-tipY).toFixed(2)+'px)';
 ctx.clearRect(0,0,w,h);
 const unitX=mobile?1:max(.95,min(1.7,w/1350)),size=mobile?.87:unitX;
 const amp=mobile?min(h*.112,88):min(h*.167,w*.113);
 const sH=mobile?.61:.79;
 const spread=mobile?w*.84:w*.47;
 const low=mobile?h*.92:h*.94;
 const radius=mobile?w*.4:w*.24;
 waves=waves.filter(o=>t-o.start<2);
 // Orthographic projection of a deforming point lattice, from the far rows forward.
 const n=mobile?94:121, cols=Math.round(w/(mobile?3.8:5.1*unitX));

 const blue=mode===1,flow=mode===2;
 const tone=night?(blue?'140,211,246':flow?'255,96,36':'255,112,20'):(blue?'39,59,72':flow?'248,67,6':'251,79,7');
 const line=night?(blue?'120,196,245':'255,94,17'):(blue?'36,60,75':flow?'235,65,3':'255,96,18');
 const mist=blue?'89,119,130':flow?'255,90,7':'255,118,39';
 const scanner=(.50+.46*sin(t*.78))*w;
 ctx.save();ctx.translate(centerX,contact+5);ctx.scale(1,.43);
 gradient(0,0,radius,'rgba('+mist+',.37)','rgba('+mist+',.14)','rgba('+mist+',0)');
 ctx.restore();
 if(night){
   ctx.globalCompositeOperation='lighter';
   const haze=ctx.createLinearGradient(0,tipY-.15*h,0,h);
   haze.addColorStop(0,'#FF570000');haze.addColorStop(.42,blue?'#447aff1c':'#ff50001a');haze.addColorStop(1,'#ff660000');
   ctx.fillStyle=haze;ctx.fillRect(0,tipY-.15*h,w,h*.6)
 }
 const len=Math.ceil(cols*1.25+6);
 const rowX=new Float32Array(len),rowY=new Float32Array(len),light=new Float32Array(len);
 const phase=t*.53;
 for(let j=0;j<=n;j++){
  const p=j/n;
  const rz=(p-.475)*h*(mobile?.56:.78);
  const z=rz/yScale;
  const back=clamp(p*5,0,1),front=clamp((1-p)*4.6,0,1);
  const opacity=back*front*(.3+.7*sin(PI*p));
  let gap=w/cols*(.88+.28*p),amount=Math.ceil(w/gap)+5;
  if(amount>rowX.length){/* Coarser far rows are projected at the same field width. */amount=cols+3;gap=w/cols}
  const f1=sin(phase*.93+z*.009);
  const f2=cos(phase*.87-z*.012);
  for(let i=0;i<amount;i++){
   const x0=(i-amount*.5)*gap+w*.5;
   let xn=x0/w,rx=x0-centerX;
   let ds=sqrt(rx*rx+z*z);
   let heat=exp(-ds*ds/(spread*spread*.058)),halo=exp(-ds/(spread*.43));
   const local=ds/(mobile?155:230*unitX);
   let shift=sin(7*xn+z*.003+phase*.72)*w*.012;
   let x=x0+shift*(1-heat);
   let rim=sin(xn*10.9+z*.0042-phase*.8+1.2)*.34+.215*sin(xn*18.5+z*.009-phase*1.11)+.114*sin(xn*26-z*.012+phase*.67)+.15*f1+.055*f2;
   let side=mobile?.40:.62-.67*(xn-.36);
   const left=(1-clamp((xn-.36)/.15,0,1))*(mobile?.1:1);
   let off=amp*(side+rim+.12*sin(4*xn+phase))*sH;
   if(!mobile)off+=left*max(0,leftLimit+.18*h-tipY);
   // A bowl under the fingertip, encircled by outward travelling pressure waves.
   let d=sin(local*18-3.3*t+.45);
   let relief=(1-exp(-local*local*35))*halo*(d*amp*.19-amp*.41);
   let y=tipY+rz+(off*(1-heat))+relief+heat*(contact-tipY+1);
   if(flow){
     const s=sin(xn*11+z*.003-1.4*t);
     y+=amp*(.52*s+.32*cos(xn*19+z*.012+t)-.1)*(1-heat);
     x+=size*12*sin(xn*13+z*.009-1.3*t)*(1-heat);
   }
   if(blue)y+=amp*.06*sin(z*.023+xn*25-t);
   if(cursor){
    const a=cursor.x-x,b=(cursor.y-y)*1.9;const delta=(a*a+b*b)/9500;
    if(delta<9)y+=exp(-delta)*(pressure*19-7)*(1-heat)
   }
   for(let k=0;k<waves.length;k++){
    const o=waves[k],s=t-o.start,dist=Math.hypot(o.x-x0,(o.y-tipY-rz)*1.88);
    const offset=(dist-340*s)/29;
    if(abs(offset)<3.2)y-=28*exp(-offset*offset)*exp(-s*1.5)*cos(1.4*offset)*(1-heat)
   }
   let al=clamp((y-(mobile?tipY-h*.138:max(h*.462,left*(leftLimit+18))))/(h*.139),0,1);
   if(y>low)al*=clamp((h-y)/(h-low),0,1);
   rowX[i]=x;rowY[i]=y;light[i]=al*(.86+.14*sin(xn*11+phase+rz*.01))
  }
  const stripe=blue&&j%7===0;
  if((j%3===0||flow||stripe)&&j>4){
    ctx.lineWidth=(stripe?1:flow?.88:.67)*size;ctx.strokeStyle='rgb('+line+')';
    ctx.globalAlpha=opacity*(blue?.14:flow?.46:night?.25:.14);
    ctx.beginPath();
    for(let i=0;i<amount;i++){if(i===0||light[i-1]<.15)ctx.moveTo(rowX[i],rowY[i]);else ctx.lineTo(rowX[i],rowY[i])}
    ctx.stroke()
  }
  let dot=(night?.81+1.06*p:.92+1.48*p)*size;
  ctx.fillStyle='rgb('+tone+')';
  for(let i=0;i<amount;i++){
   if(light[i]<=0)continue;
   const x=rowX[i],y=rowY[i],hot=blue&&abs(x-scanner)<w*.048;
   const power=opacity*light[i];
   ctx.globalAlpha=power*(flow?.48:blue&&!hot?.68:night?.91:.98);
   let sz=dot;
   if(blue){if(hot){ctx.fillStyle='#ff5610';sz*=1.5}else ctx.fillStyle='rgb('+tone+')'}
   if(flow){ctx.fillRect(x,y,sz*1.8,sz*.66)}else ctx.fillRect(x,y,sz,sz);
  }
 }
 ctx.globalAlpha=1;
 if(night){
   // Warm, drifting specks above the contact zone.
   const nFlash=mobile?64:180;
   ctx.fillStyle=blue?'#aadfff':'#ffb765';
   for(let k=0;k<nFlash;k++){
    const age=(k*.618034+t*(.051+.014*(k%5)))%1;
    const shift=((k*17.788654)%1)*2-1;
    const x=centerX+shift*w*.515+sin(k*13+t*.7)*age*22;
    const y=contact+(abs(shift)*.06-.24*age*(.55+sin(k)*.5))*h;
    const s=(k%8===0?2.5:1.4)*size*(1-age*.55);
    ctx.globalAlpha=(.4+.38*cos(k+t*1.55))*(1-age*age)*clamp((x-w*.365)/(.16*w),0,1);
    ctx.fillRect(x,y,s,s)
   }
   ctx.globalAlpha=1;
   ctx.globalCompositeOperation='source-over'
 }
 if(blue){
  let beam=ctx.createLinearGradient(scanner-45,0,scanner+4,0);beam.addColorStop(0,'rgba(255,111,32,0)');beam.addColorStop(.92,'rgba(255,111,32,.16)');beam.addColorStop(1,'rgba(255,111,32,0)');
  ctx.fillStyle=beam;ctx.fillRect(scanner-45,h*.53,49,h*.40);
  ctx.fillStyle='#fa5a10';ctx.fillRect(scanner,h*.53,1,h*.40);
 }
 ctx.save();ctx.translate(centerX,contact+1);ctx.scale(1,.38);
 gradient(0,0,98*size,'rgba(255,93,0,.96)','rgba(255,105,16,.33)','rgba(255,102,21,0)');
 for(let k=0;k<3;k++){
   const q=((t*.35+k/3)%1),rad=(11+q*(mobile?123:187)*size);
   ctx.strokeStyle='rgba(255,81,7,'+(.9*(1-q)**2)+')';ctx.lineWidth=(1.8-.6*q)*size;ctx.beginPath();ctx.arc(0,0,rad,0,tau);ctx.stroke()
 }
 if(night){
  ctx.globalCompositeOperation='lighter';
  gradient(0,0,50*size,'#fffff5','#ff9908a9','#ff490000')
 }
 ctx.restore();
 ctx.fillStyle=shimmer;ctx.fillRect(0,h*.8,w,h*.2);
 if(!paused)schedule()
}
size();setPaused(paused);
})();
