/* The first screen. The name is printed on a soft sheet and the robot's fingertip is its full stop.
   The sheet is an elastic membrane on a springy bed. One hidden spot in the bed is stiffer, so under the
   same force the finger sinks less there and the sheet stays up around it.
   Plain WebGL2, no library. Without WebGL2 the page simply keeps its ordinary text. */
(() => {
'use strict';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const pause = ms => new Promise(done => setTimeout(done, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)'), hovers = matchMedia('(hover: hover)');
const folder = new URL('.', document.currentScript.src).href;

// Feel of the sheet, in px on a 1440 x 780 stage
const SPREAD = 92, DEEPEST = 64, BLUR = 15, PULL = 40, SPOT = 46;
const OVER = 1.74;                    // over-relaxation: the solver overshoots a little so that it settles in fewer passes
// Where the fingertip sits in each picture of the hand, as a share of its width and height
const HANDS = { day: ['hand-day.webp', .0905, .965], night: ['hand-night.webp', .0885, .965] };

const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

const FRAG = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform vec2 uSize,uPad;             // stage in css px; grid origin
uniform float uPx,uCell,uNight,uUnit,uForce,uPull;
uniform sampler2D uZ,uInk,uHand;     // depth of the sheet; printed type; picture of the hand
uniform vec4 uBall;                  // x, y, radius, height of its lowest point (+ above the sheet, - pressed in)
uniform vec4 uSpot;                  // hidden stiff spot: x, y, radius, glow
uniform vec4 uTip;                   // fingertip x, y, width of the picture, how far the light has climbed
uniform vec2 uAnchor,uTurn,uAxis;    // fingertip in the picture; cos and sin of its turn; which way the arm leads away
uniform vec4 uKey[4],uDown;          // raised keys: centre x, y, half length, half height; how far each is pressed
uniform float uKeyTop;               // nothing raised above this line
out vec4 o;
const vec3 HOT=vec3(1.,.0823,.0052); // #ff510f in linear light
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec4 bw(float f){float g=1.-f;return vec4(g*g*g,3.*f*f*f-6.*f*f+4.,-3.*f*f*f+3.*f*f+3.*f+1.,f*f*f)/6.;}
vec4 bd(float f){float g=1.-f;return vec4(-g*g,3.*f*f-4.*f,-3.*f*f+2.*f+1.,f*f)*.5;}
// depth and its slope, cubic B-spline so the light stays smooth on a coarse grid
float gSoft;vec2 gPull;              // smoothed depth and slope: how far the print is drawn in, without letters folding over
vec3 field(vec2 p){
  vec2 t=p/uCell+uPad,i=floor(t),f=t-i;ivec2 b=ivec2(i)-1,m=textureSize(uZ,0)-1;
  vec4 wx=bw(f.x),wy=bw(f.y),dx=bd(f.x),dy=bd(f.y);vec3 s=vec3(0.);gPull=vec2(0.);gSoft=0.;
  for(int j=0;j<4;j++){vec4 r,q;for(int k=0;k<4;k++){vec2 v=texelFetch(uZ,clamp(b+ivec2(k,j),ivec2(0),m),0).rg;r[k]=v.x;q[k]=v.y;}
    s+=vec3(wy[j]*dot(wx,r),wy[j]*dot(dx,r),dy[j]*dot(wx,r));gPull+=vec2(wy[j]*dot(dx,q),dy[j]*dot(wx,q));gSoft+=wy[j]*dot(wx,q);}
  gPull/=uCell;return vec3(s.x,s.yz/uCell);}
float depth(vec2 p){return texture(uZ,(p/uCell+uPad+.5)/vec2(textureSize(uZ,0))).g;}
float ink(vec2 p){return texture(uInk,p/uSize).r;}
float inkSoft(vec2 p,float l){return textureLod(uInk,p/uSize,l).r;}
vec2 artUV(vec2 p){vec2 q=p-uTip.xy;q=vec2(q.x*uTurn.x-q.y*uTurn.y,q.x*uTurn.y+q.y*uTurn.x);return q/vec2(uTip.z,uTip.z*.66667)+uAnchor;}
vec4 art(vec2 p,float l){vec2 uv=artUV(p);
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
  vec4 c=l<0.?texture(uHand,uv):textureLod(uHand,uv,l);
  c.a=max(c.a-.05,0.)/.95;           // drop the faint veil and the hard lower edge left in the cut-out
  return c*smoothstep(0.,.035,1.-uv.x)*smoothstep(0.,.05,uv.y)*smoothstep(0.,.018,1.-uv.y)*smoothstep(0.,.01,uv.x);}
// the hand is monochrome until it feels something: then light climbs its channels from the fingertip
vec3 handLight(vec3 c,vec2 p){vec2 uv=artUV(p)-uAnchor;
  float orange=clamp((c.r-c.b)*1.7-.12,0.,1.)*step(c.b,c.r);vec3 l=lin(c);float y=dot(l,vec3(.25,.60,.15));
  float cold=pow(y,uNight>.5?1.05:.94)*(1.-(uNight>.5?.86:.45)*orange),d=length(uv*vec2(1.,.92)),reach=uTip.w;
  float on=smoothstep(reach,reach-.16,d)*step(.001,reach);
  vec3 lit=l*(1.25+.55*smoothstep(reach-.02,reach-.10,d)*smoothstep(reach-.34,reach-.12,d));
  return mix(vec3(cold),lit,orange*on)+HOT*orange*on*.30+HOT*exp(-d*d*620.)*(.55+1.2*uForce);}
// the arm rises away from its fingertip, so its shadow is a sheared copy that slides off, blurs and fades as it climbs
float handShade(vec2 p){vec2 off=vec2(6.,9.)*uUnit+max(uBall.w,0.)*vec2(.84,1.06),L=vec2(.84,1.06)*.5,s=p-uTip.xy-off;
  float along=dot(s,uAxis),lead=along/max(1.+dot(L,uAxis),.3);vec2 q=uTip.xy+s-lead*L;
  float up=max(lead,0.)/uTip.z,soft=clamp(up*2.4,0.,1.);vec2 uv=artUV(q);
  float a=art(q,clamp(3.4+up*8.,3.4,7.)).a*smoothstep(0.,.012+.085*soft,uv.x)*smoothstep(0.,.012+.085*soft,1.-uv.y);
  return a*(1.-smoothstep(.10,.74,up))*smoothstep(uUnit*-30.,uUnit*10.,along);}
// four soft keys moulded into the sheet
struct Keys{vec2 slope,back;float shade,ring,spill,face;};
Keys keys(vec2 p){
  Keys o=Keys(vec2(0.),vec2(0.),0.,0.,0.,0.);if(p.y<uKeyTop)return o;
  for(int i=0;i<4;i++){
    vec4 k=uKey[i];float down=uDown[i],up=1.-.86*down,H=9.*up;vec2 q=p-k.xy;
    vec2 v=vec2(sign(q.x)*max(abs(q.x)-(k.z-k.w),0.),q.y);float l=length(v),d=l-k.w;if(d>70.)continue;
    vec2 n=v/max(l,1e-3);float e=.7/uPx,in1=1.-smoothstep(-e,e,d);
    vec2 m=q/k.zw;                   // a short rolled edge, then a gently domed top
    o.slope+=in1*(n*2.1*up*exp(min(d,0.)/2.5)+vec2(4.*m.x*m.x*m.x/k.z,2.*m.y/k.w)*3.3*mix(.35,1.,up));
    vec2 c=q-vec2(.84,1.06)*H*1.2;float s=length(vec2(max(abs(c.x)-(k.z-k.w),0.),c.y))-k.w,b=4.+H*.9;
    float thrown=1.-smoothstep(-b,b,s),touch=exp(-max(d,0.)/2.6);
    o.shade=max(o.shade,(1.-in1)*max(thrown*.82,touch*.74)*mix(.45,1.,up));
    float out1=max(d,0.);o.ring=max(o.ring,down*exp(-abs(d-.4)/1.7));o.spill=max(o.spill,down*exp(-out1/13.)*smoothstep(70.,22.,out1)*(1.-in1*.80));
    o.back+=in1*q*.05*smoothstep(.55,1.,down);o.face=max(o.face,in1);}      // pushed all the way in, a key is further away and its label a little smaller
  return o;}
float ballShadow(vec3 ro,vec3 rd,vec4 s,float k){   // k: apparent size of the light, so the edge blurs with distance
  vec3 oc=s.xyz-ro;float t=dot(oc,rd);if(t<=0.)return 1.;
  float d=length(oc-rd*t),e=k*t+.8;return smoothstep(-e,e,d-s.w);}
float ballOcc(vec3 p,vec3 n,vec4 s){vec3 r=s.xyz-p;float l=max(length(r),s.w*.6);return clamp(dot(n,r)*s.w*s.w/(l*l*l),0.,1.);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uSize.y*uPx-gl_FragCoord.y)/uPx;
  vec3 f=field(p);float z=f.x;Keys K=keys(p);vec2 g=f.yz+K.slope;
  vec2 X=p-uPull*gPull*(1.-K.face)+K.back;   // the sheet, and the type on it, is drawn in toward the probe. The keys keep their shape
  float k=pow(ink(X),uNight>.5?1.12:.72);
  float e=uUnit*1.6;                 // type is debossed a hair, so its edges catch the light
  vec2 bev=vec2(inkSoft(X+vec2(e,0.),2.2)-inkSoft(X-vec2(e,0.),2.2),inkSoft(X+vec2(0.,e),2.2)-inkSoft(X-vec2(0.,e),2.2));
  bev*=1.-.7*K.face;                 // small type on a key stays crisp
  float hc=uBall.w+uBall.z;          // height of the ball's centre above the resting sheet
  vec3 P=vec3(p,-z);vec4 S=vec4(uBall.xy,hc,uBall.z);
  vec2 qs=(p-uSpot.xy)/uSpot.z;float qd=dot(qs,qs),glow=uSpot.w*(.80*exp(-pow(qd,1.5)*1.25)+.20*exp(-qd*.28));
  vec3 col;
  vec2 q=p-uBall.xy;float r=length(q),R=uBall.z*(1.+uBall.w/(uUnit*(uBall.w>0.?420.:760.)));
  float disc=1.-smoothstep(R-.5/uPx,R+.7/uPx,r);
  vec3 N=vec3(q/max(r,R),sqrt(max(1.-r*r/(R*R),0.)));
  vec4 h=art(p,-1.);h.a*=smoothstep(36.,128.,p.y);       // the arm dissolves before it reaches the menu
  float hs=handShade(p);
  if(uNight<.5){                     // day: matte silicone
    vec3 L=normalize(vec3(-.52,-.66,.62));
    vec2 b=g*1.22+bev*.30;
    // light travels under the surface: red spreads furthest, so shadows stay warm
    vec3 lam=vec3(dot(normalize(vec3(b*.60,1.)),L),dot(normalize(vec3(b*.86,1.)),L),dot(normalize(vec3(b,1.)),L));
    lam=max(lam,0.)/L.z;
    float sh=1.;vec2 dir=normalize(L.xy);float rise=L.z/length(L.xy);
    for(int i=1;i<9;i++){float s=float(i)*uUnit*8.;sh=min(sh,1.-smoothstep(-.25,.45,(gSoft-depth(p+dir*s))/s*1.25-rise));}
    sh*=mix(1.,ballShadow(P,L,S,.42),.80*smoothstep(uUnit*230.,uUnit*20.,hc));
    vec3 n=normalize(vec3(g,1.));
    float ao=1.-.66*ballOcc(P,n,S);ao*=1.-.34*smoothstep(0.,uUnit*62.,z);
    vec3 paper=lin(vec3(.925,.925,.915))*(1.045-.10*length((p/uSize-vec2(.22,.12))*vec2(.9,.8)));
    vec3 soft=mix(vec3(1.),vec3(.98,.80,.70),(1.-ao)*.9);
    vec3 lit=.36*ao*soft+.64*lam*mix(vec3(.40,.22,.16)*.55,vec3(1.),sh);
    col=paper*lit;
    vec3 T=normalize(S.xyz-P);float d2=dot(S.xyz-P,S.xyz-P);
    col+=paper*vec3(1.,.13,.01)*.62*max(dot(n,T),0.)*uBall.z*uBall.z/d2*(1.-.6*k)*(1.15-.5*sh);
    float level=z/(uUnit*7.),w=fwidth(level);             // lines of equal depth
    float line=(1.-smoothstep(.55,1.45,abs(fract(level-.5)-.5)/max(w,1e-4)))*smoothstep(.75,1.6,level)*smoothstep(.55,.2,w);
    col=mix(col,vec3(1.,.105,.008)*(.72+.28*lit),line*.80*(1.-k)*uForce);
    vec3 H=normalize(L+vec3(0.,0.,1.));vec3 nk=normalize(vec3(g+bev*.5,1.));
    vec3 black=vec3(.0040)+vec3(.0125)*lit+vec3(.42)*pow(max(dot(nk,H),0.),26.)*sh*.30;
    col=mix(col,black,k);
    col=mix(col,mix(vec3(1.,.27,.055),vec3(1.,.44,.15),exp(-qd*2.6))*(.72+.28*lit),clamp(glow*1.05,0.,1.)*(1.-.62*k));
    col*=mix(vec3(1.),vec3(.50,.465,.45),K.shade*sh);
    col=mix(col,vec3(1.,.13,.012)*(.74+.26*lit),clamp(K.ring*.92+K.spill*.24,0.,1.));
    col*=mix(vec3(1.),vec3(.56,.525,.515),hs);
    float a=lin(vec3(.93)).x;col=mix(col,a+(1.-a)*tanh((col-a)/(1.-a)),step(a,col));
    if(h.a>.002)col=mix(col,handLight(h.rgb,p),h.a);
    float df=max(dot(N,L)*.82+.18,0.);                    // the ball: soft-touch, not glossy
    vec3 bc=mix(vec3(.60,.030,.002),vec3(1.,.105,.010),smoothstep(.0,.85,df))*(.62+.46*df)+paper*vec3(.16,.05,.03)*pow(1.-N.z,1.5);
    bc+=vec3(1.,.80,.66)*(.20*pow(max(dot(N,H),0.),22.)+.09*pow(max(dot(N,H),0.),4.));
    bc*=mix(1.,.72,smoothstep(.72,1.,r/R)*smoothstep(0.,uUnit*30.,-uBall.w));
    col=mix(col,bc,disc);
  }else{                             // night: black gel, lit by the ball
    vec3 V=vec3(0.,0.,1.),L=normalize(vec3(-.60,-.52,.50));
    vec3 n=normalize(vec3(g*1.15,1.)),nb=normalize(vec3(g*1.15+bev*.55,1.));
    vec2 w=p/uSize;
    float key=mix(1.,.34,smoothstep(.05,1.02,w.x*.92+w.y*.18));   // the key light falls off across the name
    float ao=1.-.45*smoothstep(0.,uUnit*80.,z);
    float sheen=max(dot(n,L)/L.z-1.,0.);
    vec3 H=normalize(L+V);float gl=pow(max(dot(n,H),0.),34.)*.9+pow(max(dot(n,H),0.),7.)*.05;
    float g0=pow(H.z,34.)*.9+pow(H.z,7.)*.05;
    vec3 gel=vec3(.0021,.0021,.0023)*(1.+1.6*key)+vec3(.86,.93,1.)*(max(gl-g0,0.)*.40+sheen*.018)*key*ao;
    vec3 white=vec3(.86,.85,.83)*(.10+.80*max(dot(nb,L),0.)/L.z)*mix(key,1.,K.face)*ao+vec3(.80,.90,1.)*max(gl-g0,0.)*.35*key;
    col=mix(gel,white,k);
    vec3 to=S.xyz-P;float d2=dot(to,to),d1=sqrt(d2);vec3 T=to/d1;
    float on=.80+.70*uForce;
    float irr=max(dot(nb,T)*.80+.20,0.)*uBall.z*uBall.z/d2;
    float wide=exp(-r/(uUnit*170.))*.062;                         // glow carried by the air and the gel
    col+=HOT*(irr*on*mix(.20,2.6,k)+wide*on*mix(.30,2.4,k));
    col+=vec3(1.,.42,.16)*irr*irr*on*mix(.03,1.5,k);
    float level=z/(uUnit*7.),fw=fwidth(level);
    float line=(1.-smoothstep(.55,1.45,abs(fract(level-.5)-.5)/max(fw,1e-4)))*smoothstep(.75,1.6,level)*smoothstep(.55,.2,fw);
    col=mix(col,HOT*1.15,line*.85*(1.-k)*uForce);
    vec3 kl=vec3(.90,.95,1.)*K.face*(.0042+max(gl-g0,0.)*.50+sheen*.034);   // the keys keep their share of the light on the dark side
    col+=kl*(1.-.35*key)*(1.-k);col*=1.-.80*K.shade;col+=HOT*(K.ring*.95+K.spill*.17)+vec3(1.,.42,.14)*K.ring*K.ring*.22;
    vec3 lamp=mix(HOT*1.05,vec3(1.,.50,.20),exp(-qd*2.4));
    col=mix(col,lamp*mix(.95,1.1,k),clamp(glow,0.,1.)*mix(.86,.80,k));
    col*=1.-.55*hs;if(h.a>.002)col=mix(col,handLight(h.rgb,p)*1.45,h.a);
    vec3 bc=mix(vec3(.52,.018,.0),vec3(1.,.115,.012),pow(N.z,.8))*(.55+.60*on);
    bc+=vec3(1.,.55,.22)*pow(N.z,4.)*(.05+.34*uForce)+vec3(.75,.85,1.)*(.32*pow(max(dot(N,H),0.),26.)+.05*pow(max(dot(N,H),0.),4.))*key*1.4;
    col=mix(col,bc,disc);
  }
  o=vec4(srgb(col)+(hash(gl_FragCoord.xy)-.5)/255.*1.6,1.);
}`;

class Sheet {
  /* Markup: h1 with the name, [data-print] on every text printed on the sheet, [data-probe] on the full stop, [data-key] on up to four links that become raised keys */
  constructor(stage, { night = false, say = () => {} } = {}) {
    this.stage = stage; this.say = say; this.night = night;
    this.canvas = stage.querySelector('canvas'); this.name = stage.querySelector('h1');
    this.dot = stage.querySelector('[data-probe]'); this.texts = [...stage.querySelectorAll('[data-print]')];
    this.keys = [...stage.querySelectorAll('[data-key]')].slice(0, 4); this.sunk = [0, 0, 0, 0]; this.down = false;
    this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true });
    this.p = { x: 0, y: 0, vx: 0, vy: 0, b: 0, vb: 0 };                     // the ball: place, speed, height of its lowest point
    this.aim = { x: 0, y: 0, force: 0, gap: 0, rest: true, quick: false };   // where it should be, and how hard it should press
    this.force = this.glow = this.reach = this.held = this.time = 0; this.scale = 1; this.pictures = {};
    this.trial = { sum: 0, n: 0, was: 0, old: 1 }; this.quiet = calm.matches; this.opening = 9; this.busy = this.after = this.left = 0; this.next = 2.4; this.plan = null;
  }

  /* Graphics card: program, textures, picture of the hand. Runs again if the browser takes the card away and gives it back */
  async setup() {
    const gl = this.gl, wait = gl.getExtension('KHR_parallel_shader_compile'), prog = gl.createProgram();
    const parts = [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].map(([type, source]) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(prog, s); return s; });
    gl.linkProgram(prog);
    const picture = this.picture(this.night);                                // download while the shader compiles
    while (wait && !gl.isContextLost() && !gl.getProgramParameter(prog, wait.COMPLETION_STATUS_KHR)) await pause(16);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(parts.map(s => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(prog));
    this.u = {}; for (let i = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i--;) { const { name } = gl.getActiveUniform(prog, i); this.u[name] = gl.getUniformLocation(prog, name); }
    gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    ['uZ', 'uInk', 'uHand'].forEach((name, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(this.u[name], unit);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, unit ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    });
    this.wear(await picture);
  }
  /* Pictures of the hand load only when their theme is shown */
  picture(night) {
    const key = night ? 'night' : 'day', [file, ...tip] = HANDS[key];
    return this.pictures[key] ||= (async () => { const img = new Image(); img.src = folder + file; await img.decode(); return { night, img, tip }; })().catch(e => { delete this.pictures[key]; throw e; });
  }
  wear({ night, img, tip }) {
    if (night !== this.night) return;                                        // the theme changed again while this was loading
    const gl = this.gl; this.tip = tip; gl.activeTexture(gl.TEXTURE2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); this.stir();
  }
  stir() { if (this.still) this.draw(); else this.dirty = true; }
  async setNight(night) { if (night === this.night) return; this.night = night; this.stir(); this.wear(await this.picture(night)); }

  /* Layout: once the fonts are in, and whenever the stage changes size */
  box(el) { const a = this.canvas.getBoundingClientRect(), b = el.getBoundingClientRect(); return { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height }; }
  fit() {
    const r = this.canvas.getBoundingClientRect(); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    const css = getComputedStyle(this.stage), set = name => css.getPropertyValue(name).trim();             // two switches live in the style sheet
    this.side = set('--arm') === 'side'; this.fixed = set('--tour') === 'off';
    this.unit = clamp(this.side ? parseFloat(getComputedStyle(this.name).fontSize) / 296 : Math.min(this.w / 1440, this.h / 780), .56, 1.35);
    this.cell = clamp(Math.sqrt(this.w * this.h / 34000), 4, 7); this.pad = 5; this.tap = null;
    this.nx = Math.ceil(this.w / this.cell) + 11; this.ny = Math.ceil(this.h / this.cell) + 11;
    const grid = (k = 1) => new Float32Array(k * this.nx * this.ny); this.s = grid(); this.z = grid(); this.q = grid(); this.t1 = grid(); this.t2 = grid(); this.zz = grid(2);
    const d = this.box(this.dot), n = this.box(this.name); this.home = { x: d.x + d.w / 2, y: d.y + d.h / 2, r: d.w / 2 }; this.D = DEEPEST * this.unit;
    // the arm comes from above on a wide screen, and from the side on an upright one so that it stays clear of the name
    const turn = this.side ? -.78 : .62; this.turn = [Math.cos(turn), Math.sin(turn)]; this.axis = [Math.cos(.82 + turn), -Math.sin(.82 + turn)];
    this.arm = this.side ? this.h * .74 : Math.max(this.h * 1.02, this.w * .54); this.plan = null;
    this.rest(true); this.force = this.reach = this.glow = 0; this.hide(this.side ? { x: n.x + n.w * .80, y: n.y + n.h * .60 } : { x: n.x + n.w * .636, y: n.y + n.h * .55 });
    this.pads = new Float32Array(16).fill(-1e4); this.keys.forEach((el, i) => { const b = this.box(el); this.pads.set([b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2], i * 4); });
    if (this.still) { this.relax(80); this.z.set(this.s); this.reach = .10; this.force = .06; }
    this.resolve();
  }
  resolve() {
    this.px = Math.min(devicePixelRatio || 1, 2) * this.scale;
    this.canvas.width = Math.round(this.w * this.px); this.canvas.height = Math.round(this.h * this.px); this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.coarse = this.px < Math.min(devicePixelRatio || 1, 1.5) * .9; if (this.live) this.show();   // on a slow machine the small type would blur, so it stays ordinary text
    this.print(); this.draw();                                               // resizing clears the canvas, so repaint in the same frame
  }
  show() { this.live = true; this.stage.dataset.live = this.still ? 'still' : this.coarse ? 'name' : 'all'; }
  /* Too slow to move well: one crisp picture of the finger on the full stop */
  freeze() { this.still = true; this.scale = 1; this.stop(); this.stage.style.cursor = ''; this.fit(); this.show(); }
  rest(now) { const { aim: a, home: h, p } = this; a.x = h.x; a.y = h.y; a.force = .17; a.gap = 0; a.rest = true; a.quick = false; if (now) { p.x = h.x; p.y = h.y; p.vx = p.vy = p.vb = 0; p.b = -a.force * this.D; } }
  /* Hide the stiff spot: here, or somewhere new on the name, away from the last one and from the full stop */
  hide(at) {
    if (!at) { const n = this.box(this.name), far = (q, d) => Math.hypot(at.x - q.x, at.y - q.y) > d * this.unit;
      for (let i = 0; i < 40; i++) { at = { x: n.x + n.w * (.06 + .80 * Math.random()), y: n.y + n.h * (.10 + .72 * Math.random()) }; if (far(this.spot, 190) && far(this.home, 150)) break; } }
    const { nx, ny, q, cell, pad } = this, r = SPOT * this.unit, soft = (cell / (SPREAD * this.unit)) ** 2; this.spot = { ...at, r }; this.found = false; this.held = 0;
    for (let j = 0, i = 0; j < ny; j++) for (let c = 0; c < nx; c++, i++) { const x = (c - pad) * cell - at.x, y = (j - pad) * cell - at.y; q[i] = OVER / (4 + soft * (1 + 46 * Math.exp(-(((x * x + y * y) / (r * r)) ** 1.6)))); }
  }
  firm(x, y) { const s = this.spot; return Math.exp(-((x - s.x) ** 2 + (y - s.y) ** 2) / (s.r * s.r * 1.55)); }

  /* Draw the marked text into a texture, glyph by glyph, exactly where the browser put it */
  print() {
    const gl = this.gl, c = this.page ||= document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), q = this.px, o = this.canvas.getBoundingClientRect(), range = document.createRange();
    c.width = this.canvas.width; c.height = this.canvas.height; x.fillRect(0, 0, c.width, c.height); x.textBaseline = 'alphabetic';
    for (const el of this.coarse ? [this.name] : this.still ? this.texts.filter(el => !this.keys.includes(el)) : this.texts) {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let t; (t = walk.nextNode());) {
        const link = t.parentElement.closest('a:not([data-key])'), css = getComputedStyle(t.parentElement), size = parseFloat(css.fontSize) * q; x.font = `${css.fontStyle} ${css.fontWeight} ${size}px ${css.fontFamily}`;
        const rise = x.measureText('x').fontBoundingBoxAscent;
        for (let i = 0; i < t.length; i++) {
          range.setStart(t, i); range.setEnd(t, i + 1); const r = range.getBoundingClientRect(); if (!r.width) continue;
          const left = (r.left - o.left) * q, base = (r.top - o.top) * q + rise;
          if (link) { x.fillStyle = '#777'; x.fillRect(left, Math.round(base + size * .2), r.width * q + .5, Math.max(1, Math.round(q))); }
          if (t.data[i].trim()) { x.fillStyle = '#fff'; x.fillText(t.data[i], left, base); }
        }
      }
    }
    gl.activeTexture(gl.TEXTURE1); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); c.width = 0;   // hand the memory back
  }

  /* Shape of the sheet: neighbours pull on each other, the bed pushes back, and nothing may pass through the ball */
  relax(sweeps) {
    const { s, q, nx, ny, cell, pad, p } = this, R = this.home.r * 1.02, deep = -p.b, keep = 1 - OVER;
    const cx = p.x / cell + pad, cy = p.y / cell + pad, rc = R / cell, x0 = Math.max(1, Math.ceil(cx - rc)), x1 = Math.min(nx - 2, Math.floor(cx + rc)), y0 = Math.max(1, Math.ceil(cy - rc)), y1 = Math.min(ny - 2, Math.floor(cy + rc));
    for (let n = 0; n < sweeps; n++) {
      if (n & 1) for (let j = ny - 2; j > 0; j--) { let i = j * nx + nx - 2, v = s[i + 1]; for (const e = j * nx; i > e; i--) s[i] = v = (s[i - 1] + s[i - nx] + s[i + nx] + v) * q[i] + keep * s[i]; }
      else for (let j = 1; j < ny - 1; j++) { let i = j * nx + 1, v = s[i - 1]; for (const e = j * nx + nx - 1; i < e; i++) s[i] = v = (s[i + 1] + s[i - nx] + s[i + nx] + v) * q[i] + keep * s[i]; }
      if (deep > 0) for (let j = y0; j <= y1; j++) for (let c = x0; c <= x1; c++) { const dx = (c - cx) * cell, dy = (j - cy) * cell, m = R * R - dx * dx - dy * dy; if (m <= 0) continue; const f = deep - R + Math.sqrt(m), i = j * nx + c; if (s[i] < f) s[i] = f; }
      for (let c = 0; c < nx; c++) { s[c] = s[c + nx]; s[(ny - 1) * nx + c] = s[(ny - 2) * nx + c]; } for (let j = 0; j < ny; j++) { s[j * nx] = s[j * nx + 1]; s[j * nx + nx - 1] = s[j * nx + nx - 2]; }
    }
  }
  /* One moment of time */
  step(dt) {
    const p = this.p, a = this.aim; this.time += dt;
    const pull = this.tap ? 680 : a.quick ? 420 : 95, drag = 2 * Math.sqrt(pull), [lift, damp] = this.tap ? [640, 43] : [210, 21];
    p.vx += ((a.x - p.x) * pull - p.vx * drag) * dt; p.vy += ((a.y - p.y) * pull - p.vy * drag) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    const firm = this.firm(p.x, p.y), want = a.force > 0 ? -a.force * this.D / (1 + 1.9 * firm) : a.gap * this.unit;
    p.vb += ((want - p.b) * lift - p.vb * damp) * dt; p.b += p.vb * dt;
    const pressed = p.b < 0 && a.force > .5;
    this.force += ((p.b < 0 ? a.force * (a.rest ? .35 : 1) : 0) - this.force) * ease(9, dt);
    if (pressed && firm > .74) { this.held += dt; if (this.held > .42 && !this.found) { this.found = true; this.lit = this.spot; this.after = 3.2; this.say('found'); } } else this.held = Math.max(0, this.held - dt * 2);
    this.glow += ((this.found ? 1 : 0) - this.glow) * ease(this.found ? 4 : 2.4, dt);
    if (this.tap?.hit) this.reach = Math.max(this.reach, Math.min(1.35, this.reach + 2.6 * dt));      // on a key the light climbs steadily until it fills the hand, in half a second
    else this.reach += ((this.found ? 1.35 : p.b < 0 && !a.rest ? .22 + .62 * firm + .08 * a.force : p.b < 0 ? .10 : 0) - this.reach) * ease(5.5, dt);
    this.relax(5);
    // the sheet follows a press at once and comes back slowly, like flesh
    const { s, z } = this, up = ease(38, dt), slow = Math.exp(-2.1 * dt), more = -7 * dt / this.D; let e = 0;
    for (let i = 0, n = s.length; i < n; i++) {
      const d = s[i] - z[i]; if (d > 0) { z[i] += d * up; if (d > e) e = d; continue; }
      const x = Math.min(7 * dt, d * more); z[i] += d * (1 - slow * (1 - x + x * x / 2)); if (-d > e) e = -d;   // 1 - exp(-(2.1 + 7 * depth) * dt)
    }
    this.energy = e + Math.abs(p.vx) + Math.abs(p.vy) + Math.abs(p.vb) + Math.abs(a.x - p.x) + Math.abs(a.y - p.y) + Math.abs(want - p.b) + Math.abs((this.found ? 1 : 0) - this.glow) * 9;
  }
  smooth() {
    const { z, zz, nx, ny, t1, t2 } = this, r = Math.max(2, Math.round(BLUR * this.unit / this.cell)), q = 1 / (2 * r + 1);
    const pass = (a, b, n, m, st, ln) => { for (let l = 0; l < m; l++) { const o = l * ln; let v = 0; for (let i = -r; i <= r; i++) v += a[o + clamp(i, 0, n - 1) * st]; for (let i = 0; i < n; i++) { b[o + i * st] = v * q; v += a[o + Math.min(n - 1, i + r + 1) * st] - a[o + Math.max(0, i - r) * st]; } } };
    pass(z, t1, nx, ny, 1, nx); pass(t1, t2, ny, nx, nx, 1); pass(t2, t1, nx, ny, 1, nx); pass(t1, t2, ny, nx, nx, 1);
    for (let i = 0, n = z.length; i < n; i++) { zz[2 * i] = z[i]; zz[2 * i + 1] = t2[i]; }
  }
  draw() {
    const { gl, u, p, unit } = this, lit = this.lit || this.spot;             // a found spot fades where it was, not where the next one hides
    this.smooth(); gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, this.nx, this.ny, 0, gl.RG, gl.FLOAT, this.zz);
    gl.uniform2f(u.uSize, this.w, this.h); gl.uniform2f(u.uPad, this.pad, this.pad); gl.uniform1f(u.uPx, this.px); gl.uniform1f(u.uCell, this.cell); gl.uniform1f(u.uNight, this.night ? 1 : 0); gl.uniform1f(u.uUnit, unit);
    gl.uniform1f(u.uForce, clamp(this.force, 0, 1)); gl.uniform1f(u.uPull, PULL * unit);
    gl.uniform4f(u.uBall, p.x, p.y, this.home.r, p.b); gl.uniform4f(u.uSpot, lit.x, lit.y, lit.r * 1.25, this.glow);
    gl.uniform4f(u.uTip, p.x, p.y, this.arm * (1 + p.b / (1600 * unit)), this.reach); gl.uniform2f(u.uAnchor, ...this.tip); gl.uniform2f(u.uTurn, ...this.turn); gl.uniform2f(u.uAxis, ...this.axis);
    gl.uniform4fv(u['uKey[0]'], this.pads); gl.uniform4f(u.uDown, ...this.sunk); gl.uniform1f(u.uKeyTop, Math.min(...this.keys.map((_, i) => this.pads[i * 4 + 1])) - 95);
    gl.drawArrays(gl.TRIANGLES, 0, 3); this.dirty = false;
  }

  /* What the hand does by itself: it sets the ball down as the full stop, then feels around for the spot now and then */
  enter() {
    const { p, aim: a, home: h, axis: [x, y] } = this, far = (this.side ? 464 : 560) * this.unit; this.opening = 0;
    p.x = h.x + x * far; p.y = h.y + y * far; p.b = 120 * this.unit; Object.assign(a, { x: h.x + x * far * .26, y: h.y + y * far * .26, gap: 64, force: 0, rest: false, quick: false });
  }
  tour() {
    const n = this.box(this.name), m = this.side, u = this.unit, { x, y } = this.spot, at = (a, b) => [n.x + n.w * a, n.y + n.h * b];
    const A = m ? at(.88, .26) : at(.245, .45), B = m ? at(.66, .24) : at(.83, .40), C = [x - (m ? 44 : 62) * u, y + (m ? 26 : 46) * u], S = [x, y], away = [x + 96 * u, y - 190 * u];
    return [[.95, A, 0], [1.25, A, 1], [.30, A, 0], [1.05, B, 0], [1.05, B, 1], [.30, B, 0], [.95, C, 0], [1.05, C, 1], [1.55, S, 1], [1.7, away, 0]];
  }
  /* The raised keys sink under the pointer or the keyboard focus, quickly, and come back slowly */
  press(dt) {
    this.keys.forEach((el, i) => {
      const want = this.tap?.key === el ? (this.tap.hit ? 1 : .55) : el.matches(':active') ? 1 : el.matches(hovers.matches ? ':hover,:focus-visible' : ':focus-visible') ? .55 : 0, gap = want - this.sunk[i];
      if (Math.abs(gap) > .003) { this.sunk[i] += gap * (calm.matches ? 1 : ease(gap > 0 ? 20 : 8, dt)); this.dirty = true; } else this.sunk[i] = want;
    });
  }
  /* A key was pressed: the finger flies over and taps it too */
  send(key, x) {
    const b = this.box(key), edge = Math.min(b.w / 2, b.h / 2 + 6); this.plan = null; this.opening = 9; this.busy = 0; this.down = false;
    this.tap = { key, x: clamp(x ?? b.x + b.w / 2, b.x + edge, b.x + b.w - edge), y: b.y + b.h / 2, t: 0, hit: 0, sure: false, gone: 0 };
    this.next = 6; if (!this.found) this.say('');
  }
  /* Then it lifts off, flies home and sets the ball down again: the end of the opening */
  lift() { this.tap = null; this.opening = 1.04; this.aim.force = 0; this.aim.quick = false; }
  /* Runs every frame, before the physics */
  think(dt) {
    const a = this.aim, h = this.home, tap = this.tap;
    if (tap) {
      tap.t += dt; const there = tap.hit || tap.t > .36 || Math.hypot(this.p.x - tap.x, this.p.y - tap.y) < 16;
      Object.assign(a, { x: tap.x, y: tap.y, force: there ? .12 : 0, gap: 24, rest: false, quick: true });
      if (tap.hit || there && this.p.b < 6) tap.hit += dt;
      if (tap.gone && (tap.gone += dt) > .22) this.lift();                                          // the link has opened, so let go
      return;
    }
    if (this.opening < 9) {
      const was = this.opening, now = this.opening += dt, passed = t => was < t && now >= t;
      if (this.busy > 0) this.opening = 9; else if (passed(1.05)) Object.assign(a, { x: h.x, y: h.y, gap: 30 }); else if (passed(1.6)) a.force = .92; else if (passed(2.15)) { this.rest(); this.opening = 9; }
      if (this.opening < 9) return;
    }
    if (this.after > 0 && (this.after -= dt) <= 0) { this.hide(); this.say(''); }
    if (this.busy > 0 && (this.busy -= dt) <= 0 && !this.down && !a.rest) this.rest();
    if (!this.found) this.say(a.force > .5 && (this.plan || this.busy > 0) ? this.firm(this.p.x, this.p.y) > .30 ? 'near' : 'soft' : '');
    if (this.busy > 0 || this.quiet || this.fixed) return;
    if (!this.plan) { if ((this.next -= dt) > 0) return; this.plan = this.tour(); this.left = 0; }
    if ((this.left -= dt) > 0) return;
    const leg = this.plan.shift(); if (!leg) { this.plan = null; this.next = 14; this.rest(); return; }
    const [sec, [x, y], force] = leg; this.left = sec; Object.assign(a, { x, y, force, gap: 36, rest: false, quick: false });
  }
  /* Stop or allow the hand's own movements. It still follows the pointer */
  hush(quiet) { this.quiet = quiet; if (quiet && this.busy <= 0) { this.plan = null; this.opening = 9; this.rest(); } else this.next = .6; }

  listen() {
    const { stage, canvas, aim: a } = this, on = (el, type, fn) => el.addEventListener(type, fn);
    const free = e => !e.target.closest('a,button');
    const go = (e, force) => { const r = canvas.getBoundingClientRect(); Object.assign(a, { x: e.clientX - r.left, y: e.clientY - r.top, force, gap: 0, rest: false, quick: true }); this.plan = null; this.busy = 9; };
    const home = () => { this.down = false; this.rest(); };
    on(stage, 'pointermove', e => {
      if (this.still || this.tap && !this.tap.gone || e.pointerType === 'touch' && !this.down) return;
      const press = free(e) || this.down; stage.style.cursor = press && e.pointerType === 'mouse' ? 'none' : '';   // the finger is the cursor
      if (press) { this.tap = null; go(e, this.down ? 1 : .46); } else if (!a.rest && !this.tap) home();
    });
    on(stage, 'pointerdown', e => { if (this.still || e.button || !free(e)) return; this.down = true; if (e.pointerType === 'mouse') e.preventDefault(); go(e, 1); });
    on(window, 'pointerup', () => { if (this.down) { this.down = false; if (a.quick) a.force = .46; } });
    on(window, 'pointercancel', () => { if (this.down) home(); }); on(stage, 'pointerleave', () => { if (!this.down && !this.tap) home(); });
    // the keys: the finger sets off as soon as one is pressed, and the link opens once the light has filled the hand.
    // Safari and Firefox only let a click open a tab within a second, so this must stay below 1000
    const full = 920;
    let left = 0, late, waiting = false, pass = false;
    const plain = e => !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && this.live && !this.still && !calm.matches;
    const call = (key, e) => { clearTimeout(late); left = performance.now(); this.send(key, e.detail || e.type !== 'click' ? e.clientX - canvas.getBoundingClientRect().left : undefined); };   // from the keyboard: the middle
    const visit = key => {
      waiting = false; if (this.tap) this.tap.gone = .001; if (window !== window.top) { pass = true; key.click(); pass = false; return; }
      const tab = window.open(key.href, '_blank'); if (tab) tab.opener = null; else location.assign(key.href);   // if the browser refuses a new tab, use this one
    };
    this.keys.forEach(key => {
      on(key, 'pointerdown', e => { if (plain(e) && !waiting) call(key, e); });
      on(key, 'click', e => {
        if (pass || !plain(e)) return; e.preventDefault(); if (waiting) return;                           // a double click opens one tab
        if (this.tap?.key !== key || this.tap.sure) call(key, e);
        this.tap.sure = waiting = true; setTimeout(visit, Math.max(160, full - (performance.now() - left)), key);
      });
    });
    const recall = () => { if (this.tap && !this.tap.sure) this.lift(); };                              // let go somewhere else: no click came, so the finger goes home
    on(window, 'pointerup', () => { late = setTimeout(recall, 350); }); on(window, 'pointercancel', recall);   // a touch reports its click a moment late
    // redraw when something moves the type: a new size, a late font, a translated page, another screen
    const type = () => [this.name, ...this.keys].reduce((sum, el) => sum + this.box(el).w, 0);
    const size = new ResizeObserver(() => { const n = type(); if (Math.abs(canvas.clientWidth - this.w) > .5 || Math.abs(canvas.clientHeight - this.h) > .5 || Math.abs(n - this.wide) > 1.5) { this.wide = n; this.fit(); } });
    this.wide = type(); [canvas, this.name, ...this.keys].forEach(el => size.observe(el));
    this.keys.forEach(el => el.addEventListener('touchstart', () => {}, { passive: true }));             // iPhones only report a press on elements that listen for touch
    const text = new MutationObserver(() => { this.print(); this.stir(); }); this.texts.forEach(el => text.observe(el, { characterData: true, subtree: true, childList: true }));
    on(document, 'visibilitychange', () => { this.drew = false; });                                    // time spent in another tab says nothing about speed
    const view = new IntersectionObserver(([e]) => { this.away = !e.isIntersecting; }); view.observe(canvas);
    const screen = () => { const m = matchMedia(`(resolution: ${devicePixelRatio}dppx)`), changed = () => { this.resolve(); screen(); }; m.addEventListener('change', changed, { once: true }); }; screen();
    // the browser may take the graphics card away: show the ordinary text until it is back
    on(canvas, 'webglcontextlost', e => { e.preventDefault(); this.stop(); this.live = false; delete stage.dataset.live; });
    on(canvas, 'webglcontextrestored', async () => { await this.setup(); this.fit(); if (this.still) this.show(); else this.start(); });
  }

  start() {
    let last = 0; this.drew = false; this.show(); this.energy = 9;
    const tick = now => {
      this.raf = requestAnimationFrame(tick); const gap = (now - last) / 1000 || .016, dt = Math.min(.05, gap); last = now;
      if (document.hidden || this.away) { this.drew = false; return; }
      if (this.drew) this.pace(gap); if (this.still) return;
      this.press(dt); this.think(dt); const a = this.aim, moved = a.x !== this.ax || a.y !== this.ay || a.force !== this.af || a.gap !== this.ag; this.ax = a.x; this.ay = a.y; this.af = a.force; this.ag = a.gap;
      if (moved || this.energy > .02) { const n = clamp(Math.round(dt * 120), 1, 5); for (let i = 0; i < n; i++) this.step(dt / n); }   // asleep while nothing moves
      if ((this.drew = this.energy > .06 || this.dirty)) this.draw();
    }; this.raf = requestAnimationFrame(tick);
  }
  stop() { cancelAnimationFrame(this.raf); }
  /* Too slow? Draw fewer pixels, and take it back if that did not help: some phones cap the frame rate to save power */
  pace(gap) {
    const t = this.trial; if (t.done || gap > 2) return;
    t.sum += gap; if (++t.n < 45 && (t.sum < 1.2 || t.n < 8)) return;
    const mean = t.sum / t.n, { was, old } = t; t.sum = t.n = t.was = 0;
    const full = Math.min(devicePixelRatio || 1, 2), least = Math.max(.75, .6 * full) / full;       // below this the name looks blurred
    if (was && mean > was * .9 && mean < .04) { t.done = true; this.scale = old; this.resolve(); }
    else if (mean > .026 && this.scale > least + .01) { t.was = mean; t.old = this.scale; this.scale = Math.max(least, this.scale * clamp(Math.sqrt(.018 / mean), .5, .85)); this.resolve(); }
    else if (mean > .05) this.freeze();
  }
  /* Is there a real graphics card? Time one frame's worth of small patches, without holding up the page */
  async able() {
    const { gl, canvas: { width: w, height: h } } = this, patches = async n => {
      const t = performance.now(); gl.enable(gl.SCISSOR_TEST); gl.scissor(w * .6, h * .3, w / 4, h / 4); while (n--) gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
      const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
      do await new Promise(requestAnimationFrame); while (!gl.isContextLost() && gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED);
      gl.deleteSync(done); return performance.now() - t; };
    await patches(1);                                                        // the first one also warms the shader up
    const t = await patches(16); return t < 100 || t < 400 && await patches(16) < 100;   // ask twice if close: a page that is still loading can be busy
  }

  static async mount(stage, options) {
    if (matchMedia('(forced-colors: active)').matches) return null;
    const sheet = new Sheet(stage, options); if (!sheet.gl) return null;
    // the type is measured and printed, so wait for the real letters; until then the page shows ordinary text
    const faces = sheet.texts.map(el => { const c = getComputedStyle(el); return document.fonts.load(`${c.fontWeight} ${c.fontSize} ${c.fontFamily}`, el.textContent).catch(() => {}); });
    await Promise.all([sheet.setup(), ...faces]); await document.fonts.ready;
    sheet.fit(); sheet.listen(); if (!await sheet.able()) { sheet.freeze(); return sheet; }
    if (!sheet.quiet) sheet.enter(); sheet.start(); return sheet;
  }
}

/* On the page: keep in step with the theme, the pause button and the line of help */
const stage = document.getElementById('stage'), help = stage.querySelector('[data-say]'), button = stage.querySelector('[data-still]');
const words = { '': help.textContent, soft: 'Soft here.', near: 'Getting firmer.', found: 'Found it.' }, isNight = () => document.documentElement.dataset.theme === 'night';
Sheet.mount(stage, { night: isNight(), say: key => { if (help.textContent !== words[key]) help.textContent = words[key]; } }).then(sheet => {
  if (!sheet) return;
  const quiet = on => { sheet.hush(on); button.setAttribute('aria-label', on ? 'Play animation' : 'Pause animation'); button.title = on ? 'Play' : 'Pause'; button.querySelector('use').setAttribute('href', on ? '#play' : '#pause'); };
  button.onclick = () => quiet(!sheet.quiet); if (sheet.quiet) quiet(true); button.hidden = false;
  calm.addEventListener('change', e => quiet(e.matches));
  const follow = () => sheet.setNight(isNight()).catch(() => {}); document.addEventListener('appearance', follow); follow();
  document.querySelector('.look').addEventListener('pointerenter', () => sheet.picture(!sheet.night).catch(() => {}), { once: true });   // a head start on the other hand
  stage.sheet = sheet;                  // handy in the console
}).catch(error => console.warn('The soft sheet could not start, so the page keeps its ordinary text.', error));
})();
