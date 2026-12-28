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

/* the planet: sphere, air, orbits and stars, all found by following one ray per pixel */
export const PLANET_FS = HEAD + `
uniform vec2 uRes, uF;          // canvas size in px, where the planet sits on it (0..1 from top left)
uniform float uTan, uAlt, uTime, uOrb, uDay, uAlpha, uQuiet;
uniform vec3 uC, uR, uU;        // unit vector to the viewer, and the picture's right and up
uniform sampler2D uEarth;
out vec4 o;
${NOISE}
const float PI=3.14159265;
const vec3 N=vec3(.1737,.8169,.55);      // tilt of the orbits, in view space
vec3 ringColor(int i){
  if(i==0) return vec3(.49,.82,.92); if(i==1) return vec3(.95,.66,.40); if(i==2) return vec3(.66,.58,.95);
  if(i==3) return vec3(.94,.82,.42); if(i==4) return vec3(.58,.68,.95); if(i==5) return vec3(.58,.86,.61);
  if(i==6) return vec3(.86,.56,.56); return vec3(.93,.50,.78);
}
float star(vec2 p, float n, float lim){
  vec2 c=floor(p*n), f=fract(p*n)-.5; float h=hash(c); if(h<lim) return 0.;
  vec2 j=vec2(hash(c+3.1),hash(c+8.3))*.7-.35; float d=length(f-j)*(uRes.y/n)*.5;
  return smoothstep(1.5,.2,d)*(.25+.75*hash(c+1.7));
}
void main(){
  vec2 px=gl_FragCoord.xy, p=(px-vec2(uF.x,1.-uF.y)*uRes)/(.5*uRes.y);
  vec2 q=p*uTan;
  vec3 rv=normalize(vec3(q,-1.));                         // ray in view space: x right, y up, z towards us
  float D=1.+uAlt, b=-rv.z*D, m2=D*D-b*b;                 // closest approach to the centre, squared
  float hit=1.-m2, hw=fwidth(hit)*1.2+1e-6;
  // the plane of the orbits; worked out for every pixel so that its derivatives hold at the planet's edge
  vec3 eye=vec3(0.,0.,D); float tO=-dot(eye,N)/dot(rv,N); vec3 pos=eye+rv*tO; float r=length(pos), fw=max(fwidth(r),1e-5);
  vec3 col=vec3(0.); float cover=0.;
  vec3 sun=normalize(vec3(-.62,.66,-.46));
  float tS=1e9;
  if(hit>0.){
    float t=b-sqrt(hit); tS=t;
    vec3 n=vec3(0.,0.,D)+rv*t;                            // point on the unit sphere, view space
    vec3 w=n.x*uR+n.y*uU+n.z*uC;                          // the same point in the planet's own axes
    vec2 uv=vec2(atan(w.x,w.z)/(2.*PI)+.5, acos(clamp(w.y,-1.,1.))/PI);
    vec3 land=textureLod(uEarth,uv,0.).rgb; land=land*land*1.25+land*.16;
    float nl=dot(n,sun), day=smoothstep(-.10,.55,nl);
    float mu=clamp(dot(n,-rv),0.,1.), fres=pow(1.-mu,3.2);
    vec3 air=mix(vec3(.05,.12,.46),vec3(.42,.62,1.),day);
    col=land*(1.-.55*day);
    col+=vec3(.16,.27,.52)*day*day*.75;
    col+=air*fres*(.16+1.15*smoothstep(-.35,.6,nl));
    col+=vec3(1.,.46,.18)*fres*smoothstep(-.30,.02,nl)*smoothstep(.34,.0,nl)*.38;
    col*=1.-.55*uDay; col+=uDay*vec3(.020,.022,.050);
    cover=smoothstep(0.,hw,hit);
    col*=cover;
  }
  if(hit<=0. || cover<1.){
    float m=sqrt(max(m2,0.)); vec3 nn=normalize(vec3(0.,0.,D)+rv*b); float nl=dot(nn,sun);
    float glow=exp(-(m-1.)*(34.-14.*smoothstep(-.1,.8,nl)));
    vec3 air=mix(vec3(.06,.14,.55),vec3(.50,.70,1.),smoothstep(.0,.75,nl));
    vec3 sky=air*glow*(.10+1.25*smoothstep(-.35,.7,nl));
    sky+=vec3(1.,.55,.28)*exp(-(m-1.)*70.)*smoothstep(.3,.95,nl)*.5;
    float s=star(p+vec2(uTime*.0006,0.),46.,.972)+star(p*1.0+vec2(4.2+uTime*.0011,1.),92.,.985)*.7;
    sky+=vec3(.86,.90,1.)*s*(1.-glow)*uOrb*.9;
    col+=sky*(1.-cover);
  }
  if(uOrb>.002){
    if(tO>0. && tO<tS){
      float fi=(r-1.46)/.118; int i=int(clamp(floor(fi+.5),0.,7.)); float R=1.46+float(i)*.118;
      vec3 e1=normalize(cross(N,vec3(0.,0.,1.))), e2=cross(N,e1);
      float a=atan(dot(pos,e2),dot(pos,e1));
      float w=.10+.030*float(7-i), head=float(i)*2.399+uTime*w;
      float tail=fract((head-a)/(2.*PI));
      float d=abs(r-R)/fw, line=smoothstep(1.35,.25,d)*smoothstep(9.,6.,abs(fi-3.5)*2.);
      float lit=exp(-tail*5.2);
      vec3 c=ringColor(i);
      vec3 hp=R*(cos(head)*e1+sin(head)*e2); float dp=length(pos-hp)/fw;
      vec2 at=px/uRes; float quiet=1.-.78*(uQuiet<.5?smoothstep(.52,.30,at.x)*smoothstep(.62,.50,at.y):smoothstep(.45,.33,at.y));
      vec3 ring=mix(vec3(.55,.58,.68),c,lit)*line*(.17+.95*lit);
      ring+=mix(c,vec3(1.),.75)*(exp(-dp*dp*.10)*1.25+.32*exp(-dp*.33));
      col+=ring*uOrb*quiet;
      cover=max(cover,0.);
    }
  }
  col=1.-exp(-col*1.18);
  o=vec4(col+dither(px),1.)*uAlpha;
}`;

/* the lights on the planet, one point each */
export const LIGHTS_VS = HEAD + `
layout(location=0) in vec2 aUV; layout(location=1) in vec2 aB;
uniform vec2 uRes, uF; uniform float uTan, uAlt, uDpr, uTime, uGrow, uGain; uniform vec3 uC, uR, uU;
out float vB; out float vH;
void main(){
  float l=(aUV.x-.5)*6.2831853, f=(.5-aUV.y)*3.14159265, D=1.+uAlt;
  vec3 w=vec3(cos(f)*sin(l), sin(f), cos(f)*cos(l));
  vec3 v=vec3(dot(w,uR),dot(w,uU),dot(w,uC)); float z=D-v.z;
  float vis=smoothstep(1./D, 1./D+.10*min(1.,uAlt*3.)+1e-5, v.z);
  vec2 p=v.xy/z/uTan;
  gl_Position=vec4(p.x*uRes.y/uRes.x+2.*uF.x-1., p.y+1.-2.*uF.y, 0., 1.);
  float tw=.86+.14*sin(uTime*1.7+aB.y*40.);
  vB=vis*tw*(.42+.72*aB.x)*uGain; vH=clamp(aB.x*1.15+aB.y*.25-.22,0.,1.);
  gl_PointSize=vis<=0.?0.:uDpr*(1.25+1.25*aB.x)*uGrow+1.;
}`;
export const LIGHTS_FS = HEAD + `
in float vB; in float vH; uniform float uAlpha; out vec4 o;
void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.15,d)*vB*uAlpha;
  o=vec4(mix(vec3(1.,.47,.17),vec3(1.,.90,.72),vH*vH)*a,0.); }`;

/* Edinburgh's own street lights, pinned to the first city picture */
export const STREETS_VS = HEAD + `
layout(location=0) in vec2 aUV; layout(location=1) in vec2 aB;
uniform vec2 uRes, uCen, uHalf; uniform float uDpr, uTime, uGain; out float vB; out float vH;
void main(){ vec2 p=uCen+(aUV*2.-1.)*uHalf; gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);
  vB=uGain*(.45+.75*aB.x)*(.85+.15*sin(uTime*2.+aB.y*50.)); vH=clamp(aB.x*1.1-.1,0.,1.); gl_PointSize=uDpr*(1.2+1.3*aB.x)+1.; }`;

/* a picture placed on the screen: centre, half size, two textures that can be mixed, soft edges */
export const IMG_VS = HEAD + `
uniform vec2 uCen, uHalf, uRes; out vec2 vUV;    // in canvas px, y down
void main(){ vec2 c=vec2(gl_VertexID&1, gl_VertexID>>1); vUV=c;
  vec2 p=uCen+(c*2.-1.)*uHalf; gl_Position=vec4(p.x/uRes.x*2.-1., 1.-p.y/uRes.y*2., 0., 1.); }`;
export const IMG_FS = HEAD + `
in vec2 vUV; uniform sampler2D uA, uB; uniform float uMix, uAlpha, uFeather, uRound, uGain, uKeep; uniform vec4 uCrop, uCropB; uniform vec2 uHalf; out vec4 o;
${NOISE}
void main(){
  vec3 c=texture(uA,mix(uCrop.xy,uCrop.zw,vUV)).rgb;
  if(uMix>.001) c=mix(c,texture(uB,mix(uCropB.xy,uCropB.zw,vUV)).rgb,uMix);
  float a=1.;
  if(uFeather>0.){
    vec2 e=smoothstep(vec2(0.),vec2(uFeather),min(vUV,1.-vUV)); a=e.x*e.y;
    vec2 q=(vUV-.5)*uHalf/min(uHalf.x,uHalf.y); a*=mix(1.,smoothstep(.5,.5-min(uFeather*1.6,.49),length(q)),uRound);
  }
  a*=uAlpha;
  c*=uGain;
  o=vec4((c+dither(gl_FragCoord.xy))*a, a*uKeep);     // uKeep 0 adds the picture as light instead of covering what is behind
}`;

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

/* red light on the floor under the body */
export const FLOOR_FS = HEAD + `
uniform vec2 uRes, uCen; uniform vec2 uSize; uniform float uAlpha; out vec4 o;
${NOISE}
void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y), q=(px-uCen)/uSize; float r=length(q);
  float fw=fwidth(r)*1.4;
  float ring=smoothstep(fw*1.6,0.,abs(r-1.))*.85*smoothstep(-1.1,.8,q.y);
  float glow=exp(-r*r*1.5)*.26+exp(-abs(r-1.)*7.)*.16*smoothstep(-1.,1.,q.y);
  vec3 c=vec3(1.,.36,.22)*ring+vec3(.95,.13,.07)*glow;
  o=vec4((c+dither(px)*glow)*uAlpha,0.);
}`;
