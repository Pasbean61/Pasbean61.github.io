// GLSL for the zoom. One small program per kind of picture; stage.js decides what is drawn and where.
// Every program outputs premultiplied colour.

const HEAD = `#version 300 es
precision highp float;
`;

const NOISE = `
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 dither(vec2 p){ return vec3(hash(p)+hash(p+7.7)-1.)/255.; }
`;

/* full-screen triangle */
export const FULL_VS = HEAD + `
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;

/* The planet is the one from Skill Orbit (skill-orbit.pages.dev), shaded the same way: continents, city lights, clouds and
   sea all come out of the same noise. What is added is depth: the closer the camera, the finer the lights it finds. */
export const PLANET_FS = HEAD + `
uniform vec2 uRes, uCen;            // canvas and the planet's middle, px, y down
uniform float uF, uC0, uTime, uCloud, uQuirk, uSky, uAlpha, uInland;
uniform vec3 uE, uR, uU, uB;        // the eye, and the picture's right, up and backwards, in planet radii
uniform vec3 uES;                   // the eye seen from the place we are heading for
uniform vec2 uSpin;                 // cos and sin of how far the planet has turned
uniform vec3 uTurn, uEast, uNorth; uniform vec4 uL, uFq, uFw;          // strength of the original lights; frequency and strength of the finer ones
out vec4 o;
const vec3 SUN=vec3(.60447,.25186,.75559), AMBER=vec3(1.,.47932,.19462), OCEAN=vec3(.001821,.006995,.042311), LAND=vec3(.003035,.004391,.008023);
float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
float noise(vec3 p){
  vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(
    mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z);
}
float fbm(vec3 p){ float v=0.0, a=0.5; for(int i=0;i<6;i++){ v+=a*noise(p); p*=2.07; a*=0.5; } return v; }
float fbmWarp(vec3 p){ vec3 q=vec3(fbm(p), fbm(p+vec3(5.2,1.3,2.8)), fbm(p+vec3(1.7,9.2,4.4))); return fbm(p+1.6*q); }
float lights(vec3 p, float size){
  vec3 i=floor(p), f=fract(p), c=0.25+0.5*vec3(hash(i), hash(i+19.7), hash(i+47.3));
  return smoothstep(size, size*0.15, length(f-c))*(0.35+0.65*hash(i+83.1));
}
/* What the original globe has no need for: the ground up close. Towns of every size, the roads that join them, and lamps along both,
   laid out on a grid around the place we fly to; each level is twice as fine as the one before. */
vec2 h2(ivec2 p){ uvec2 u=uvec2(p)*uvec2(1597334677u,3812015801u); uint h=u.x^u.y; h=(h^(h>>16))*2246822519u; h^=h>>13; uint k=h*3266489917u; k^=k>>16; return vec2(float(h>>8),float(k>>8))/16777216.; }
float seg(vec2 p, vec2 a, vec2 b){ vec2 e=b-a, w=p-a; return length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.)); }
const ivec2 O[9]=ivec2[9](ivec2(-1,-1),ivec2(0,-1),ivec2(1,-1),ivec2(-1,0),ivec2(0,0),ivec2(1,0),ivec2(-1,1),ivec2(0,1),ivec2(1,1));
float fine(vec2 g, float f, float w, float px){
  if(w<.012) return 0.; vec2 p=g*f+vec2(31.4,-17.2); px*=f; p+=.07*vec2(sin(p.y*2.9+p.x*.7),sin(p.x*2.3-p.y*1.1))+.02*vec2(sin(p.y*11.),sin(p.x*9.7+1.));
  ivec2 k=ivec2(floor(p)); vec2 C[9]; float z[9]; float crowd=0., road=0., lane=9.;
  for(int n=0;n<9;n++){ ivec2 q=k+O[n]; vec2 h=h2(q); float r=h2(q+77).x; r=.10+.90*r*r*r; C[n]=vec2(q)+.14+.72*h; z[n]=r; vec2 e=p-C[n]; crowd+=r*exp(-dot(e,e)/(.006+.050*r)); }
  float th=max(px*.95,.0035);
  for(int n=0;n<12;n++){ int a=4, b=n<4?n:n+1; if(n>=8){ a=n<10?1:7; b=(n&1)==0?3:5; } ivec2 u=O[a]+O[b]+2*k, v=abs(O[a]-O[b]); float l=h2(u+v*19+5).x, big=min(z[a],z[b]); if(l<.30+.55*big){ float d=seg(p,C[a],C[b]); lane=min(lane,d); road+=exp(-d*d/(th*th))*(.35+1.3*big); } }
  float m=clamp(crowd*1.05+.62*exp(-lane*lane*2600.),0.,1.)+.003, s=px*26., v=crowd*crowd*.034+min(road,1.6)*.040;
  vec2 c=p*26.; ivec2 i=ivec2(floor(c)); vec2 h=h2(i+ivec2(311,97)), y=h2(i-ivec2(53,711)), e=c-vec2(i)-(.2+.6*h); float r=.10+.20*y.x*y.x, dot1=smoothstep(r+s*.5,max(r*.25-s*.2,0.),length(e))*step(y.y,m)*(.35+.65*h.x);
  return (v+mix(dot1,m*.075,smoothstep(.35,1.,s)))*w;
}
void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y), q=vec2(px.x-uCen.x,uCen.y-px.y)/uF;
  vec3 rd=normalize(q.x*uR+q.y*uU-uB); float b=-dot(uE,rd), disc=b*b-uC0, hw=fwidth(disc)*.75+1e-9;
  float y=rd.y*.5+.5; vec3 back=mix(vec3(0.),mix(vec3(.02,.04,.08),vec3(.10,.06,.02),y),.45)*uSky;
  float m2=uC0+1.-b*b; if(b>0.) back+=vec3(.0423,.0232,.0103)*.5*smoothstep(1.090+hw,1.070-hw,m2)*uSky;
  float cover=b>0.?smoothstep(-hw,hw,disc):0.;
  if(cover<=0.){ o=vec4(back,1.)*uAlpha; return; }
  float t=uC0/(b+sqrt(max(disc,0.)));                       // the stable way round: it stays exact close to the ground
  vec3 P=uE+rd*t, W=normalize(P), N=vec3(uSpin.x*W.x-uSpin.y*W.z, W.y, uSpin.y*W.x+uSpin.x*W.z);
  float land=1., coast=0.; if(uInland<1.){ float continents=fbm(N*1.8+3.1), detail=fbm(N*5.0); land=max(smoothstep(0.50,0.58,continents+detail*0.15),uInland); coast=1.0-smoothstep(0.0,0.06,abs(continents-0.55)); }
  float city=0.;
  if(land>.002){
    if(uL.x+uL.y+uL.z+uL.w>.003){ float n7=noise(N*7.0+21.0), crowd=smoothstep(0.46,0.74,n7)*0.85+0.15, glow=smoothstep(0.55,0.80,n7)*0.10, l=0.;
    if(uL.x>.003) l+=lights(N*34.0,0.26)*0.9*uL.x; if(uL.y>.003) l+=lights(N*58.0+9.0,0.27)*0.7*uL.y; if(uL.z>.003) l+=lights(N*96.0+31.0,0.30)*0.5*uL.z;
    city=(l*crowd+glow*uL.w)*land*(0.40+0.60*coast)*smoothstep(0.95,0.40,abs(N.y)); }
    if(uFw.x+uFw.y+uFw.z+uFw.w>.004){ vec3 g=uES+rd*t, d=vec3(uSpin.x*g.x-uSpin.y*g.z, g.y, uSpin.y*g.x+uSpin.x*g.z)+uTurn; vec2 e=vec2(dot(d,uEast),dot(d,uNorth)); float w=t/uF; city+=(fine(e,uFq.x,uFw.x,w)+fine(e+.37,uFq.y,uFw.y,w)+fine(e+.71,uFq.z,uFw.z,w)+fine(e-.53,uFq.w,uFw.w,w))*smoothstep(.0013,.0026,length(e))*smoothstep(.40,.90,land); }
  }
  vec3 sea=vec3(0.); if(land<.998) sea=mix(OCEAN*0.55, OCEAN*1.25+vec3(0.0,0.03,0.08), fbm(N*6.0+vec3(uTime*0.025,0.0,-uTime*0.02)));
  vec3 base=mix(sea,LAND,land); float nl=dot(N,SUN), diff=max(nl,0.0), night=smoothstep(0.25,-0.05,nl);
  vec3 col=mix(vec3(0.04,0.07,0.18),vec3(0.02,0.025,0.035),land)+base*(0.45+1.0*diff);
  col+=AMBER*city*(0.8+1.8*night)*3.2;
  if(uCloud>.003){
    float cloud=smoothstep(0.50,0.78,fbmWarp(N*2.4+vec3(uTime*0.012,uTime*0.004,0.0)))*uCloud, wisps=smoothstep(0.62,0.85,fbm(N*4.5+vec3(-uTime*0.02,0.0,uTime*0.01)))*uCloud;
    col+=vec3(0.10,0.10,0.12)*cloud*(0.18+0.7*diff); col+=vec3(0.08,0.08,0.10)*wisps*(0.10+0.6*diff)*0.5; col-=AMBER*city*cloud*0.35*night;
  }
  vec3 V=-rd, vn=vec3(dot(uR,W),dot(uU,W),dot(uB,W)); float mu=mix(max(dot(W,V),0.),max(dot(vn,V),0.),uQuirk);
  col+=vec3(0.18,0.28,0.55)*pow(1.0-mu,3.5)*0.22;
  o=vec4(mix(back,clamp(col,0.,1.),cover),1.)*uAlpha;
}`;

/* where is it brightest? asked once, so that the camera knows which light to fly to */
export const SEEK_FS = PLANET_FS.slice(0, PLANET_FS.indexOf('void main(){')) + `
void main(){ vec2 u=gl_FragCoord.xy/uRes; float l=(u.x-.5)*6.2831853, f=(u.y-.5)*3.14159265; vec3 N=vec3(cos(f)*sin(l),sin(f),cos(f)*cos(l));
  float c=fbm(N*1.8+3.1), land=smoothstep(.50,.58,c+fbm(N*5.)*.15), coast=1.-smoothstep(0.,.06,abs(c-.55)); o=vec4(land*(.4+.6*coast)*(smoothstep(.46,.74,noise(N*7.+21.))*.85+.15),land,0.,1.); }`;

/* stars, scattered as they are on Skill Orbit */
export const STARS_VS = HEAD + `
layout(location=0) in vec4 aP; layout(location=1) in vec3 aC;
uniform vec2 uRes, uCen; uniform float uF, uDpr; uniform vec3 uE, uR, uU, uB; out vec3 vC;
void main(){ vec3 d=aP.xyz-uE; float z=-dot(d,uB); vec2 p=vec2(dot(d,uR),dot(d,uU))*uF/z; vec2 s=vec2(uCen.x+p.x,uCen.y-p.y);
  float b=-dot(uE,normalize(d)), c=dot(uE,uE)-1.; bool hid=b>0.&&b*b>c; vC=aC;
  gl_Position=z<=0.||hid?vec4(2.,2.,2.,1.):vec4(s.x/uRes.x*2.-1.,1.-s.y/uRes.y*2.,0.,1.); gl_PointSize=aP.w*(300./z)*uDpr*.5; }`;
export const STARS_FS = HEAD + `in vec3 vC; uniform float uAlpha; out vec4 o; void main(){ float d=length(gl_PointCoord-.5), a=smoothstep(.5,0.,d); a*=smoothstep(.5,.42,d)+.5; a=min(a,1.)*uAlpha; o=vec4(vC*a,a); }`;

/* the orbits: hairlines of light with a trail behind each traveller */
export const ORBIT_VS = HEAD + `
uniform vec2 uRes, uCen; uniform float uF, uDpr, uRad, uWidth; uniform vec3 uE, uR, uU, uB, uX, uZ; out float vA, vPx, vD; out vec3 vP;
vec3 see(vec3 p){ vec3 d=p-uE; return vec3(dot(d,uR),dot(d,uU),dot(d,uB)); }
vec2 put(vec3 v){ return vec2(uCen.x+v.x*uF/-v.z, uCen.y-v.y*uF/-v.z); }
void main(){ float a=float(gl_VertexID>>1)/360.*6.28318531, s=float(gl_VertexID&1)*2.-1.; vec3 p=(uX*cos(a)+uZ*sin(a))*uRad, v=see(p), w=see((uX*cos(a+.01)+uZ*sin(a+.01))*uRad);
  vec2 h=put(v), n=normalize(put(w)-h+1e-6); h+=vec2(-n.y,n.x)*s*uWidth*uDpr; vA=a; vPx=s*uWidth; vP=p; vD=clamp((v.z-see(vec3(0.)).z)/uRad,-1.,1.);
  gl_Position=vec4(h.x/uRes.x*2.-1.,1.-h.y/uRes.y*2.,0.,1.); }`;
export const ORBIT_FS = HEAD + `
in float vA, vPx, vD; in vec3 vP; uniform vec3 uE, uLine, uTint; uniform float uHead, uBase, uTrail, uGlow, uOpacity, uCore; out vec4 o;
void main(){ vec3 d=vP-uE; float L=length(d); d/=L; float b=-dot(uE,d), q=b*b-dot(uE,uE)+1.; float hid=b>0.&&q>0.?step(b-sqrt(q),L):0.; if(hid>.5) discard;
  float px=abs(vPx), core=1.-smoothstep(uCore-.45,uCore+.55,px), halo=exp(-px*px*.42), behind=fract((uHead-vA)/6.283185), trail=exp(-behind*uTrail)*smoothstep(1.,.994,behind), near=mix(.22,1.,smoothstep(-.9,.75,vD));
  vec3 c=mix(uLine,uTint,clamp(trail*1.15,0.,.85)); float l=core*(uBase+trail)+halo*trail*uGlow; o=vec4(c*min(l*near*uOpacity,1.),0.); }`;

/* a point of light: a crisp centre in a soft halo */
export const SPARK_VS = HEAD + `
uniform vec2 uRes, uAt; uniform float uSize; out vec2 vU; void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); vU=c*2.-1.; vec2 p=uAt+vU*uSize; gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.); }`;
export const SPARK_FS = HEAD + `
in vec2 vU; uniform vec3 uTint; uniform float uAlpha; out vec4 o;
void main(){ float r=length(vU); if(r>1.) discard; float a=r<.13?1.:r<.19?mix(1.,.46,(r-.13)/.06):r<.36?mix(.46,.14,(r-.19)/.17):r<.65?mix(.14,.03,(r-.36)/.29):mix(.03,0.,(r-.65)/.35); o=vec4(uTint*a*uAlpha,0.); }`;

/* the route: one thin line of light through its stops, with a pulse running along it */
export const ROUTE_VS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform vec2 uRes, uCen; uniform float uF, uDpr; uniform vec3 uE, uR, uU, uB; out float vAt, vPx;
vec3 see(vec3 p){ vec3 d=p-uE; return vec3(dot(d,uR),dot(d,uU),dot(d,uB)); } vec2 put(vec3 v){ return vec2(uCen.x+v.x*uF/-v.z, uCen.y-v.y*uF/-v.z); }
void main(){ float s=float(gl_VertexID&1)*2.-1.; vec2 h=put(see(aP)), n=normalize(put(see(aN))-h+1e-6); h+=vec2(-n.y,n.x)*s*6.*uDpr; vAt=float(gl_VertexID>>1)/220.; vPx=s*6.; gl_Position=vec4(h.x/uRes.x*2.-1.,1.-h.y/uRes.y*2.,0.,1.); }`;
export const ROUTE_FS = HEAD + `
in float vAt, vPx; uniform float uDraw, uPulse, uAlpha; out vec4 o;
void main(){ if(vAt>uDraw) discard; float px=abs(vPx), core=1.-smoothstep(.25,1.15,px), halo=exp(-px*px*.30), g=uPulse-vAt, pulse=g>0.?exp(-g*14.):exp(g*160.); o=vec4(vec3(1.,.905,.759)*(core*(.42+pulse)+halo*(.06+pulse*.35))*uAlpha,0.); }`;

/* every street lamp of Edinburgh, where it would stand: metres from one person on the Castle Esplanade */
export const LAMPS_VS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec2 aB;
uniform mat4 uM, uMk; uniform float uDpr, uTime, uGain, uSize, uHide; uniform vec2 uLoHi; uniform highp sampler2D uZ; uniform ivec2 uN; out float vB, vH;
void main(){ vec4 p=vec4(aP.x/3.,aP.z/20.,-aP.y/3.,1.), c=uM*p; gl_Position=c; float vis=c.w>1.?1.:0.;
  if(uHide>.5){ vec4 k=uMk*p; vec2 u=vec2(k.x/k.w*.5+.5,.5-k.y/k.w*.5); if(k.w>0.&&u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ vec4 e=texelFetch(uZ,ivec2(u*vec2(uN-1)+.5),0); float z=exp(uLoHi.x+(e.r*65280.+e.g*255.)/65535.*uLoHi.y); vis*=smoothstep(26.,8.,k.w-z); } }
  vB=vis*uGain*(.35+.65*aB.x)*(.88+.12*sin(uTime*1.6+aB.y*44.)); vH=aB.y; gl_PointSize=vB<.004?0.:uDpr*uSize*(.62+.55*aB.x)+1.; }`;
export const LAMPS_FS = HEAD + `
in float vB, vH; out vec4 o; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=(smoothstep(.42,.12,d)+.34*exp(-d*d*5.)*smoothstep(1.,.7,d))*vB; o=vec4(mix(vec3(1.,.50,.18),vec3(1.,.82,.56),smoothstep(.55,1.,vH)+smoothstep(.45,.1,d)*.35)*a,0.); }`;

/* Edinburgh: each picture is laid over the distances it was taken at, so the camera can move through it */
export const RELIEF_VS = HEAD + `
uniform highp sampler2D uZ; uniform ivec2 uN; uniform int uStep; uniform vec4 uK; uniform vec2 uLoHi; uniform mat4 uM; uniform vec3 uEye, uRt, uUp, uBk; uniform vec4 uWho; out vec3 vQ;
void main(){ ivec2 p=min(ivec2(gl_VertexID>>1,gl_InstanceID+(gl_VertexID&1))*uStep,uN-1); vec4 e=texelFetch(uZ,p,0); float z=exp(uLoHi.x+(e.r*65280.+e.g*255.)/65535.*uLoHi.y); vec2 u=vec2(p)/vec2(uN-1);
  if(uWho.z>0.){ u=uWho.xy+u*uWho.zw; vec3 n=vec3(uEye.x,0.,uEye.z), r=(u.x-uK.z)*uK.x*uRt+(uK.w-u.y)*uK.y*uUp-uBk; z=-dot(uEye,n)/dot(r,n); }
  vec3 P=vec3((u.x-uK.z)*z*uK.x,(uK.w-u.y)*z*uK.y,-z); gl_Position=uM*vec4(P,1.); vQ=vec3(u*z,z); }`;
export const RELIEF_FS = HEAD + `
in vec3 vQ; uniform sampler2D uA, uC; uniform float uMix, uAlpha, uGain, uRound; uniform vec4 uWho; uniform vec3 uFeather; out vec4 o;
${NOISE}void main(){ vec2 u=vQ.xy/vQ.z; if(uWho.z>0.){ vec4 s=texture(uA,(u-uWho.xy)/uWho.zw); s.a*=uAlpha; o=vec4(s.rgb*uGain*s.a,s.a); return; }
  vec3 c=texture(uA,u).rgb; if(uMix>.001) c=mix(c,texture(uC,u).rgb,uMix); float a=uAlpha;
  if(uFeather.x+uFeather.y+uFeather.z>0.){ vec3 e=smoothstep(vec3(0.),max(uFeather,vec3(1e-4)),vec3(min(u.x,1.-u.x),u.y,1.-u.y)); a*=e.x*e.y*e.z; if(uRound>0.){ vec2 q=(u-.5)*2.; a*=mix(1.,smoothstep(1.02,.42,length(q)),uRound); } }
  c+=dither(gl_FragCoord.xy)*.8; o=vec4(c*uGain*a,a); }`;

/* the table, seen from above */
export const TABLE_FS = HEAD + `
uniform vec2 uRes, uF; uniform float uRad, uLit, uAlpha, uTime, uPaper; uniform vec3 uTalk; uniform vec2 uSheet; out vec4 o;
${NOISE}
float box(vec2 p, vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
mat2 rot(float a){ return mat2(cos(a),-sin(a),sin(a),cos(a)); }
void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y), q=(px-uF*uRes)/uRad;   // table radius = 1, y down
  float aa=1.5/uRad, r=length(q);
  vec2 s=px/uRes;
  vec3 floorC=mix(vec3(.700,.775,.965),vec3(.985,.855,.785),smoothstep(-.1,1.15,s.x*.55+s.y*.65));
  floorC=mix(floorC,vec3(.93,.93,.96),.22);
  float sh=smoothstep(1.55,.55,length(q-vec2(.10,.20)));
  floorC*=1.-.30*sh; floorC=mix(floorC,vec3(.36,.38,.62)*floorC*1.5,.22*sh);
  vec3 col=floorC*uLit;
  // sun through a window, falling across the table and the floor
  vec2 g=rot(-.40)*q; float sun=0.;
  for(int i=0;i<3;i++){ float y0=-1.62+float(i)*.86; sun+=smoothstep(-.05,.05,g.y-y0)*smoothstep(.05,-.05,g.y-y0-.76)*(smoothstep(-.05,.05,g.x+1.55)*smoothstep(.05,-.05,g.x+.62)+smoothstep(-.05,.05,g.x+.52)*smoothstep(.05,-.05,g.x-.41)); }
  col*=1.+vec3(.115,.085,.03)*sun;
  // the top
  float top=smoothstep(aa,-aa,r-1.);
  vec3 wood=mix(vec3(.865,.872,.905),vec3(.945,.95,.968),smoothstep(1.2,-1.,q.x*.55+q.y));
  wood+=vec3(.070,.062,.040)*sun;
  wood*=1.-.07*smoothstep(.945,1.,r);
  wood+=.07*smoothstep(.980,.992,r)*smoothstep(.1,-1.,q.y+q.x*.4);
  // voices: rings in the colour of whoever is speaking
  vec3 pal[3]; pal[0]=vec3(.70,.17,.15); pal[1]=vec3(.72,.50,.14); pal[2]=vec3(.13,.33,.80);
  vec2 seat[3]; seat[0]=vec2(-.69,-.10); seat[1]=vec2(.08,-.70); seat[2]=vec2(.69,.10);
  float turn[3]; turn[0]=2.5; turn[1]=-.5; turn[2]=.75;
  vec3 ink=vec3(0.);
  for(int i=0;i<3;i++){
    float d=length(q-seat[i]), k=uTalk[i];
    float w=sin(d*44.-uTime*5.-float(i)), ln=smoothstep(.80,1.,w);
    ink+=(1.-pal[i])*ln*k*exp(-d*1.45)*smoothstep(.17,.25,d)*.60;
  }
  wood-=ink;
  vec2 lamp=normalize(vec2(-.55,-.84));
  for(int i=0;i<3;i++){
    vec2 e=q-seat[i]; float d=length(e); vec2 n=e/max(d,1e-4); float li=dot(n,lamp);
    vec2 hd=vec2(cos(turn[i]),sin(turn[i])); float hp=clamp(dot(e,hd),.085,.155), hh=length(e-hd*hp)-.0165;
    wood*=1.-.36*smoothstep(.235,.115,length(e-vec2(.030,.046)));
    // saucer
    vec3 c=pal[i]*(.96+.10*li*smoothstep(.09,.17,d)); c*=1.-.16*smoothstep(.020,.0,abs(d-.112)); c+=.20*smoothstep(.010,.0,abs(d-.158))*smoothstep(-.1,1.,li);
    c*=1.-.42*smoothstep(.150,.085,length(e-vec2(.020,.030)));
    wood=mix(wood,c,smoothstep(aa,-aa,d-.165));
    // handle, cup, coffee
    wood=mix(wood,pal[i]*(1.12+.12*li),smoothstep(aa,-aa,hh));
    vec3 cup=mix(pal[i]*1.10,vec3(1.),.10+.26*smoothstep(-.4,1.,li)); wood=mix(wood,cup,smoothstep(aa,-aa,d-.104));
    vec3 brew=mix(vec3(.115,.050,.028),vec3(.31,.155,.075),smoothstep(.052,.088,d)); brew*=1.-.50*smoothstep(.2,-.2,length(e-lamp*.03)-.066+.02)*0.; brew*=.72+.28*smoothstep(.06,-.10,dot(e,lamp));
    brew+=vec3(.85,.80,.72)*smoothstep(.0065,.0,abs(length(e+lamp*.012)-.060))*smoothstep(.55,.95,li)*.65;
    wood=mix(wood,pal[i]*.55,smoothstep(aa,-aa,d-.091)); wood=mix(wood,brew,smoothstep(aa,-aa,d-.086));
  }
  // the sheet of paper
  vec2 z=rot(.075)*q; float sd=box(z,uSheet);
  wood*=1.-.20*smoothstep(.10,-.02,box(rot(.075)*(q-vec2(.018,.034)),uSheet));
  vec3 pap=vec3(1.)-.012*hash(floor(px*.5));
  wood=mix(wood,mix(pap,vec3(1.),uPaper),smoothstep(aa,-aa,sd));
  col=mix(col,wood*mix(1.,1.,uLit),top);
  float a=max(top,uLit);
  o=vec4(col+dither(px),1.)*uAlpha; o.a=a*uAlpha; o.rgb=mix(wood*top*uAlpha,o.rgb,step(.001,uLit));
}`;

/* paper, and the full stop that opens in it */
export const PAGE_FS = HEAD + `
uniform vec2 uRes, uDot; uniform float uR, uHole, uAlpha; out vec4 o;
${NOISE}
void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec3 c=vec3(1.);
  if(uR>0.){
    float d=length(px-uDot), disc=smoothstep(1.,-1.,d-uR);
    float hole=uHole>0.?smoothstep(1.,-1.,d-uR*uHole):0.;
    c=mix(c,vec3(0.),disc*(1.-hole));
  }
  o=vec4(c,1.)*uAlpha;
}`;
