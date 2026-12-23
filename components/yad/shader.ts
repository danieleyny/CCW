/** Draws one picture, or two while flying from one into the next. */
export const VERTEX = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`

export const FRAGMENT = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uR,uC,uPc,uOff; uniform vec3 uPs; // screen anchor; portal centre; portal half size + type(0 round,1 square)
uniform float uS,uM,uFade,uRim,uT,uGl; uniform float uZ[2]; // scale px/unit; portal magnification; next picture 0..1; gold rim; depth of zoom per picture
uniform int uSc[2],uPl; uniform vec3 uK[8],uQ[8],uSky[4]; uniform vec4 uMo[8]; uniform vec2 uSun[2]; uniform vec3 uFp[2]; uniform vec2 uWv; uniform vec3 uPan,uPc3; uniform float uLit[2];
const int SUN=1,WAT=2,SWAY=4,STAR=8,SWG=16,CONE=32,RNGE=64,GLD=256,BEAM=1024;
uniform sampler2D uX,uY; out vec4 o;
const vec2 L=vec2(-.54,.84); const float DP[5]=float[5](.34,.20,.10,.03,0.);
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
vec3 tile(int s,int i,vec2 q,float lod,bool rep){ float x=q.x/2.5+.5; x=rep?fract(x):1.-abs(mod(x,2.)-1.); vec2 k=clamp(vec2(x,.5-q.y/2.5),.004,.996); vec2 u=(vec2(float(i&1),float(i>>1))+k)*.5; vec3 c=s==0?textureLod(uX,u,lod).rgb:textureLod(uY,u,lod).rgb; float e=smoothstep(1.24,1.16,abs(q.y)); return vec3(c.r,c.gb*e); }
// very close up, average neighbouring samples so cut edges stay smooth
float soft(int s,int i,vec2 q,bool rep){ float e=2.2/409.6; vec2 f=fract((q/2.5+.5)*512.); float a=0.; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) a+=tile(s,i,q+vec2(x,y)*e,1.6,rep).r*(x==0?2.:1.)*(y==0?2.:1.); return a/16.; }
// where a point of the picture lands on layer i
vec2 lay(int s,int i,vec2 q,int pl){ float e=exp((DP[i]-DP[pl])*uFp[s].z); vec2 p=(q-uFp[s].xy)/e+uFp[s].xy-uOff*(DP[i]-DP[pl])*(s==0?1.:uFade); vec4 m=uMo[s*4+i];
  int id=uSc[s]; if(i==0&&(id&WAT)!=0) p.y-=(.013*sin(p.x*4.+uT*1.1)+.006*sin(p.x*9.-uT*1.7))*m.w;
  if(i==0&&(id&SWAY)!=0) p.x-=m.x*max(p.y+.75,0.); else if(i==2&&(id&SWG)!=0) p.x-=m.x*(1.3-p.y)*((id&RNGE)!=0?1.+.5*sin(floor(p.x*1.9+.5)*2.):1.); else p.x-=m.x; p.y-=m.y; return p; }
vec3 foil(vec2 q){ float a=.5+.5*sin(q.x*3.1+q.y*4.7+uOff.x*20.+uT*.25); return mix(vec3(.74,.49,.17),vec3(1.,.87,.56),smoothstep(.1,.9,a))+vec3(.5,.4,.2)*exp(-pow((q.x+q.y-uGl)*2.2,2.)); }
vec3 sky(int s,vec2 q,float px){ int id=uSc[s]; float e=exp((DP[4]-DP[s==0?uPl:3])*uFp[s].z); q=(q-uFp[s].xy)/e+uFp[s].xy; vec3 c=mix(uSky[s*2+1],uSky[s*2],smoothstep(-.55,1.25,q.y));
  if((id&SUN)!=0){ vec2 p=q-vec2(0.,uSun[s].x); float r=length(p),R=uSun[s].y; float a=atan(p.y,p.x); float ray=smoothstep(.35,.65,.5+.5*sin(a*16.+uT*.12)); c+=vec3(.055,.035,.015)*ray*smoothstep(2.2,.3,r);
    for(int k=3;k>0;k--){ float Q=R+.17*float(k)+.014*sin(uT*.7+float(k)); c=mix(c,c*1.02+vec3(.045,.028,.010),1.-smoothstep(-px,px,r-Q)); }
    c+=vec3(1.,.62,.28)*.20*exp(-max(r-R,0.)*3.0); c=mix(c,mix(vec3(.93,.62,.33),vec3(1.,.84,.56),smoothstep(-R,R,p.y)),1.-smoothstep(-px,px,r-R)); }
  if((id&STAR)!=0){ vec2 g=q*7.,i=floor(g); float h=hash(i+3.); vec2 f=fract(g)-.5-vec2(hash(i)-.5,hash(i+9.)-.5)*.7; float d=length(f)/7.; c+=vec3(1.,.93,.75)*step(.62,h)*(1.-smoothstep(.003+.004*h,.005+.004*h+px,d))*(.55+.45*sin(uT*(.6+h*2.)+h*40.))*.8*smoothstep(-.1,.7,q.y); }
  if((id&BEAM)!=0){ vec2 u=q-vec2(.72,.58); float a=atan(u.y,u.x)-.5*sin(uT*.35); float bm=exp(-pow(abs(sin(a))*9.,2.))*exp(-length(u)*.9); c+=vec3(1.,.80,.46)*.42*bm; }
  return c; }
vec3 scene(int s,vec2 q0,float px0,vec3 in3,float pm,float rim){ vec3 col=vec3(0.); float acc=0.; int id=uSc[s],pl=s==0?uPl:3;
  for(int i=0;i<4;i++){
    float px=px0/exp((DP[i]-DP[pl])*uFp[s].z); vec2 q=lay(s,i,q0,pl); bool rep=false; float lod=clamp(log2(px*409.6)+.1,0.,6.); vec3 tx=tile(s,i,q,lod,rep); float zm=smoothstep(.0017,.0008,px); if(zm>0.) tx.r=mix(tx.r,soft(s,i,q,rep),zm); float d=(tx.r-.5)*.12,aa=max(px*.75,.0006);
    float cov=smoothstep(-aa,aa,d); bool P=s==0&&i==pl&&pl<4; if(P) cov=max(cov,max(pm*uFade,rim)); if(cov*(1.-acc)<.004) continue;
    float sh=1.; if(i>0){ int j=i-1; vec2 z=lay(s,j,q0+L*.055,pl); float so=(tile(s,j,z,3.4,false).r-.5)*.12; sh*=1.-.50*smoothstep(-.045,.040,so); }
    int n=s*4+i; vec3 c=uK[n];
    float e=max(.006,px*1.5); vec2 g=vec2(tile(s,i,q+vec2(e,0),lod,rep).r-tile(s,i,q-vec2(e,0),lod,rep).r,tile(s,i,q+vec2(0,e),lod,rep).r-tile(s,i,q-vec2(0,e),lod,rep).r)*.12/(2.*e);
    float ed=(1.-.8*zm)*smoothstep(.020,0.,d)*step(max(abs(q.y),0.),1.22); c*=1.+ed*dot(-g,normalize(L))*.42;
    float n1=vn(q*64.)*.6+vn(q*150.)*.4; float n2=vn((q+L*.006)*64.)*.6+vn((q+L*.006)*150.)*.4; c*=1.+((n1-n2)*.10+(n1-.5)*.03)*smoothstep(.02,.004,px)*(1.-zm);
    c*=1.+.10*(q.y*.5); if((id&GLD)!=0&&i==1) c=foil(q*1.7);
    c=mix(c,uQ[n],tx.b*.85);
    if((id&CONE)!=0&&i==3){ c*=mix(vec3(1.),vec3(.36,.42,.56),smoothstep(.50,1.15,q.y)); for(int k=-1;k<2;k+=2){ vec2 u=q-vec2(.42*float(k),.74); float w=-u.y*.62+.12; c+=vec3(1.,.80,.46)*.12*smoothstep(w,w*.35,abs(u.x))*smoothstep(.02,-.05,u.y)*exp(u.y*.9); } }
    if((id&RNGE)!=0&&i>=2){ c+=vec3(1.,.84,.55)*.13*exp(-abs(q.x)*.9)*smoothstep(-.9,.8,q.y); }
    if(i==0&&(id&WAT)!=0){ float w=smoothstep(-.70,-.76,q.y); vec2 u=vec2(q.x*5.+sin(q.y*30.)*.4+uT*.22,q.y*26.); float gl=smoothstep(.62,.80,vn(u))*exp(-abs(q.x)*2.0); c+=vec3(1.,.76,.40)*gl*w*.55*smoothstep(-1.4,-.8,q.y); }
    float tw=.84+.30*(vn(q*11.+vec2(uT*.35,uT*.2))-.3); vec3 lit=vec3(1.,.80,.42)*1.08*tw; 
    float bl=tile(s,i,q,min(6.,lod+3.8),rep).g; c+=vec3(1.,.62,.24)*bl*(1.-tx.g)*uLit[s]; c*=vec3(.80,.81,.87); if((id&BEAM)!=0&&i==1){ float w=length(q-vec2(.72,.58)); c+=vec3(1.,.72,.34)*.35*exp(-w*7.); } c=mix(c,lit,tx.g);
    c*=mix(vec3(.50,.54,.72),vec3(1.),sh);
    if(P){ c=mix(c,in3,pm*uFade); c=mix(c,foil(q*3.),rim); }
    col+=(1.-acc)*cov*c; acc+=(1.-acc)*cov; if(acc>.996) break;
  }
  if(acc<.996){ vec3 c=sky(s,q0,px0); vec2 z=lay(s,3,q0+L*.09,pl); float so=(tile(s,3,z,4.2,false).r-.5)*.12; c*=1.-.13*smoothstep(-.055,.055,so); if(s==0&&pl==4){ c=mix(c,in3,pm*uFade); c=mix(c,foil(q0),rim); } col+=(1.-acc)*c; }
  return col; }
void main(){ vec2 fr=gl_FragCoord.xy; float px=1./uS; vec2 q=(fr-uC)*px; vec3 b=vec3(0.); float pm=0.,rim=0.;
  if(uFade>0.||uRim>0.){ vec2 p=q-uPc; float d=length(p)-uPs.x; if(uPs.z>.5){ vec2 e=abs(p)-uPs.xy; d=length(max(e,0.))+min(max(e.x,e.y),0.); } pm=1.-smoothstep(-px,px,d); float w=uPs.x*.085; rim=(1.-smoothstep(-px,px,abs(d-w*.45)-w*.5))*uRim; rim=max(rim,(1.-smoothstep(-px,px,abs(d-w*1.6)-w*.12))*uRim); if(pm*uFade>.002) b=scene(1,p*uM,px*uM,vec3(0.),0.,0.); }
  vec3 c=pm*uFade>.998?b:scene(0,q,px,b,pm,rim);
  c*=mix(.60,1.,smoothstep(.25,1.,(uR.y-fr.y)/uWv.x));
  // the quiet paper that the words sit on
  if(uPan.x<.5){ float y=(uR.y-fr.y); float m=smoothstep(uPan.y-uPan.z*.5,uPan.y+uPan.z*.6,y)*uWv.y; c=mix(c,uPc3*(1.+(vn(fr*.35)-.5)*.02),m); }
  else { float x=fr.x-(uPan.y+.06*uR.y*(1.-pow((fr.y/uR.y-.5)*2.,2.))); float t=uPan.z; c*=1.-.42*exp(-max(x,0.)/(26.*t)); vec3 pp=uPc3*(1.+(vn(fr*.4)*.6+vn(fr*.9)*.4-.5)*.05); c=mix(pp,c,smoothstep(-.8,.8,x)); c=mix(c,foil(vec2(0.,fr.y/uR.y*2.)),1.-smoothstep(.9*t,1.4*t+.6,abs(x+9.*t))); }
  vec2 k=(fr-.5*uR)/uR.y; c*=1.02-.12*dot(k,k); o=vec4(c+(hash(fr)-.5)*.009,1.); }`
