export const shader = `precision highp float;
uniform vec2 R; uniform float D,T;                 // size in css px, pixel ratio, clock
uniform vec4 E;                                    // envelope: centre x, mouth y, half width, notch depth
uniform vec4 C;                                    // card: centre x, top y, width, height
uniform vec4 K;                                    // card: rotation, height off desk, foil reveal, ink reveal
uniform vec4 F;                                    // flap: angle, length, light patch, envelope tilt
uniform vec4 B;                                    // button rect in card space
uniform vec4 Q;                                    // press, zoom, glint, button reveal
uniform vec4 S;                                    // seal: x, y, radius, height (radius 0 = none)
uniform float G;                                    // envelope height
uniform vec4 Z;                                    // zoom centre xy, pointer xy
uniform sampler2D tC,tN,tL,tM;                     // card face, paper fibre, leaves, brand mark
const vec2 OFF=vec2(.92,.60);                      // how far a shadow falls per px of height
float sm(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float sM(float a,float b,float k){return -sm(-a,-b,k);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 cl(vec2 p){return rot(K.x)*(p-vec2(C.x,C.y+C.w*.5));}
float dCard(vec2 p){return max(box(cl(p),C.zw*.5,4.),p.y-E.y-G+8.);}
float dBack(vec2 p){return box(p-vec2(E.x,E.y+G*.5+1.),vec2(E.z-1.5,G*.5-1.),7.);}
float dPocket(vec2 p){vec2 q=p-E.xy;float b=box(q-vec2(0.,G*.5),vec2(E.z,G*.5),7.);float n=E.z*.2;float sl=E.w/(E.z-n);float h=sm(E.w,(E.z-abs(q.x))*sl,E.w*.35);return sM(b,(h-q.y)*.96,7.);}
// the flap turns about the mouth of the envelope; undo the perspective to find where we are on it
vec3 flap(vec2 p){float s=p.y-E.y,a=F.x,k=s*sin(a)/1500.+cos(a);float v=abs(k)<.012?1e5:s/k;float g=1.-v*sin(a)/1500.;return vec3((p.x-E.x)*g,v,v*sin(a));}
float dFlap(vec2 p,out vec3 f){f=flap(p);if(f.y<-9.||f.y>F.y*1.25)return 1e3;float w=(E.z-1.5)*(1.-max(f.y,0.)/F.y*.985);float d=(abs(f.x)-w)*.72;d=sM(d,f.y-F.y*.93,F.y*.13);return sM(d,-f.y-6.,3.)*max(abs(cos(F.x)),.08);}
float dFlapShade(vec2 p){float c=cos(F.x),L=F.y*max(abs(c),.05),v=(p.y-E.y)*sign(c);float w=E.z*(1.-clamp(v/L,-.2,1.2));float d=(abs(p.x-E.x)-w)*.72;return sM(d,sM(v-L*.93,-v,4.),F.y*.1);}
float shadeOf(float d,float h){float b=1.2+h*.55;return smoothstep(b,-b,d);}
float leaf(vec2 p,vec2 o,float a,float sc,float ph){vec2 q=rot(a+.035*sin(T*.62+ph)+.02*sin(T*1.31+ph*2.))*(p-o)/sc;q.y+=.05*q.x*q.x*sin(T*.9+ph);vec2 u=vec2(q.x,q.y+.5);if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return 0.;return texture2D(tL,u).r;}
float sun(vec2 p,float z){
  float U=min(R.x,R.y*.72);vec2 q=(p-OFF*z-vec2(R.x*.5,R.y*.42))/U;q+=vec2(.0,.0)+.004*vec2(sin(T*.21),cos(T*.17));
  float a=q.x*.47-q.y*.88;float along=q.x*.88+q.y*.47;                // across and along the falling light
  float w=smoothstep(-.80,-.70,a)*smoothstep(1.16,1.0,a);
  float open=mix(-1.9,1.75,F.z);w*=smoothstep(open,open-.5,along-.15*a);
  w*=1.-.86*smoothstep(.020,.008,abs(a-.40));w*=1.-.8*smoothstep(.022,.009,abs(a+.33));
  w*=1.-.45*smoothstep(.034,.012,abs(along-.98));
  float l=0.;l=max(l,leaf(q,vec2(.60,1.02),-2.22,.98,0.));l=max(l,leaf(q,vec2(.80,.22),-2.62,.60,2.1)*.72);l=max(l,leaf(q,vec2(-.66,1.12),-.92,.92,4.)*.9);l=max(l,leaf(q,vec2(.78,.72),-2.75,.62,5.2)*.8);
  return w*(1.-.88*l);}
vec3 gold(vec2 n,vec2 p,float lit){
  float s=n.x*1.15-n.y*.9+(p.x*.55-p.y*.42)/max(R.x,560.)*2.1+Z.z*.55-Z.w*.35+.10*sin(T*.35);
  float w=.5+.5*sin(s*3.3+.6);float w2=.5+.5*sin(s*7.1-1.3);
  vec3 c=mix(vec3(.115,.048,.010),vec3(.395,.195,.042),smoothstep(.0,.55,w));c=mix(c,vec3(.68,.42,.135),smoothstep(.5,.88,w));c=mix(c,vec3(1.05,.86,.52),smoothstep(.93,1.,w)*.7);c+=vec3(.06,.036,.012)*w2*w2;
  float g=(p.x*.86-p.y*.35)/max(C.z,300.)-Q.z;c+=vec3(1.25,1.02,.66)*exp(-g*g*95.)*.85;
  return c*mix(.62,1.12,lit);}
void main(){
  vec2 fc=vec2(gl_FragCoord.x,R.y*D-gl_FragCoord.y)/D;vec2 p=(fc-Z.xy)/Q.y+Z.xy;float px=.75/(D*Q.y)+.25;
  vec3 fib=texture2D(tN,p/210.).xyz-.5,fi2=texture2D(tN,p.yx/67.+.31).xyz-.5;vec2 grain=(fib.xy*.9+fi2.xy*.75);float fl=fib.z*.6+fi2.z*.5;
  float cz=K.y;vec3 al=vec3(.60,.625,.665);float z=0.;vec2 n=grain*.10;float isG=0.;vec2 gn=vec2(0.);vec2 gp=p;float ao=1.;vec3 f;
  vec3 navy=vec3(.020,.050,.150);
  float dB=dBack(p),dC=dCard(p),dP=dPocket(p),dF=dFlap(p,f);float opened=step(1.5708,F.x);
  float mB=smoothstep(px,-px,dB);al=mix(al,navy*.55,mB);z=mix(z,3.,mB);n=mix(n,grain*.26,mB);
  float mF=smoothstep(px,-px,dF);
  if(opened>.5&&mF>0.){float rim=smoothstep(-9.-px,-9.+px,dF/max(abs(cos(F.x)),.2));vec3 lin=vec3(.80,.63,.38);
    vec2 u=f.xy/27.;vec2 id=fract(u)-.5;float r=length(id);float a=atan(id.y,id.x);float line=smoothstep(.045,.012,abs(r-.30-.13*cos(a*8.)))+smoothstep(.045,.012,abs(r-.15-.05*cos(a*8.+3.14)));
    isG=line*(1.-rim)*mF*.9;gn=vec2(0.,-cos(F.x)*.4);gp=f.xy*3.;vec3 c=mix(lin,navy,rim);al=mix(al,c,mF);z=mix(z,4.+f.z*.2,mF);n=mix(n,vec2(0.,-sin(F.x)*.75)+grain*.18,mF);ao*=mix(1.,.55+.45*smoothstep(0.,60.,f.y),mF);}
  // the card
  float mC=smoothstep(px,-px,dC);float edge=0.;
  if(mC>0.){ao=mix(ao,1.,mC);vec2 q=cl(p)+C.zw*.5;vec2 uv=q/C.zw;vec2 e=vec2(1.1)/C.zw;vec2 s4=vec2(.30)/(D*Q.y)/C.zw,s5=vec2(s4.x,-s4.y);vec3 t=.25*(texture2D(tC,uv+s4).rgb+texture2D(tC,uv-s4).rgb+texture2D(tC,uv+s5).rgb+texture2D(tC,uv-s5).rgb);
    float hx=texture2D(tC,uv+vec2(e.x,0.)).b-texture2D(tC,uv-vec2(e.x,0.)).b,hy=texture2D(tC,uv+vec2(0.,e.y)).b-texture2D(tC,uv-vec2(0.,e.y)).b;vec2 dh=-vec2(hx,hy);
    float sweep=(q.x*.9+q.y*.35)/(C.z*1.3);float rf=smoothstep(sweep-.02,sweep+.22,K.z*1.45),ri=smoothstep(uv.y-.03+fl*.18,uv.y+.16+fl*.18,K.w*1.4);
    vec3 paper=vec3(.815,.782,.722);vec3 c=paper*(1.+fl*.055);vec2 nn=grain*.17+dh*mix(.0,3.4,smoothstep(0.,.6,K.z));
    float ink=t.g*ri*(.95+.05*smoothstep(-.35,.1,fl));c=mix(c,vec3(.013,.030,.092),ink);
    float bd=box(q-B.xy-B.zw*.5,B.zw*.5,3.);float br=Q.w;float bs=clamp((q.x-B.x)/B.z,0.,1.)+fl*.06;float bw=smoothstep(bs-.02,bs+.16,br*1.24);float inb=smoothstep(px,-px,bd)*bw;float dep=1.+Q.x*2.2;
    c=mix(c,navy*mix(.92,.70,Q.x)*(1.+fl*.16),inb);vec2 bq=q-B.xy-B.zw*.5;float lip=exp(-bd*bd/(2.2*dep))*bw;vec2 bn=vec2(smoothstep(B.z*.5-5.,B.z*.5,abs(bq.x))*sign(bq.x),smoothstep(B.w*.5-5.,B.w*.5,abs(bq.y))*sign(bq.y));nn+=bn*lip*.62*dep;
    float insh=smoothstep(0.,7.*dep,-bd+0.)*.0+1.;float ish=inb*smoothstep(9.*dep,0.,min(bq.x+B.z*.5-1.,bq.y+B.w*.5-1.));ao*=mix(1.,1.-.6*ish,mC)*insh;
    float g=t.r*rf;edge=smoothstep(-2.4,-1.2,dC);g=max(g,edge);
    al=mix(al,c,mC);n=mix(n,nn,mC);isG=mix(isG,g,mC);gn=mix(gn,dh*5.5+grain*.09+vec2(edge*.4),mC);gp=mix(gp,q,mC);z=mix(z,cz,mC);ao=mix(ao,ao*(1.-.25*smoothstep(26.,0.,-dP)*step(dP,40.)),0.);}
  // the front pocket
  float mP=smoothstep(px,-px,dP);if(mP>0.){float rim=smoothstep(-3.2,-.4,dP);al=mix(al,navy*(1.06+fl*.34)+rim*vec3(.018,.028,.05),mP);z=mix(z,13.,mP);n=mix(n,grain*.30+vec2(0.,-rim*.35),mP);isG*=1.-mP;ao=mix(ao,1.,mP);}
  if(opened<.5&&mF>0.){float rim=smoothstep(-3.2,-.4,dF);al=mix(al,navy*(1.12+fl*.34)+rim*vec3(.02,.03,.055),mF);z=mix(z,17.+f.z*.35,mF);n=mix(n,vec2(0.,sin(F.x)*.85)+grain*.30,mF);isG*=1.-mF;ao=mix(ao,1.,mF);
    float mr=E.z*.17;vec2 mu=(f.xy-vec2(0.,F.y*.52))/mr*.5+.5;if(mu.x>0.&&mu.x<1.&&mu.y>0.&&mu.y<1.){vec3 m=texture2D(tM,vec2(mu.x,mu.y)).rgb;isG=mix(isG,m.r,mF*step(S.z,.5));gn=grain*.1;gp=f.xy;}}
  // the seal
  if(S.z>1.){vec2 q=p-S.xy;float a=atan(q.y,q.x);float r=S.z*(1.+.035*sin(a*3.+1.)+.022*sin(a*7.+2.)+.012*sin(a*13.));float d=length(q)-r;float m=smoothstep(px,-px,d);
    if(m>0.){vec2 u=q/(S.z*1.08)*.5+.5;vec2 e=vec2(.0045,0.);float hx=texture2D(tM,u+e).b-texture2D(tM,u-e).b,hy=texture2D(tM,u+e.yx).b-texture2D(tM,u-e.yx).b;float rr=length(q)/r;float bev=smoothstep(.80,1.,rr);float dish=smoothstep(.70,.78,rr)*smoothstep(.86,.78,rr);
      vec2 nn=normalize(q+1e-4)*(bev*1.45-dish*1.0)-vec2(hx,hy)*2.3+grain*.07;isG=mix(isG,1.,m);gn=mix(gn,nn,m);gp=mix(gp,q*2.6,m);z=mix(z,17.+S.w,m);n=mix(n,nn*.8,m);al=mix(al,vec3(.6,.4,.12),m);ao=mix(ao,1.,m);}}
  // sunlight, and what stands in its way
  float sh=1.;vec2 o;float h;
  h=3.-z;if(h>.5)sh*=1.-.85*shadeOf(dBack(p-OFF*h),h);
  h=cz-z;if(h>.5)sh*=1.-.90*shadeOf(dCard(p-OFF*h),h)*(1.-mP);
  h=13.-z;if(h>.5)sh*=1.-.90*shadeOf(dPocket(p-OFF*h),h);
  float fz=opened>.5?4.+F.y*.35*sin(F.x):17.+F.y*.35*sin(F.x);h=fz-z;if(h>.8&&!(opened>.5&&mC>.5))sh*=1.-.85*shadeOf(dFlapShade(p-OFF*h),h)*(1.-mF);
  if(S.z>1.){h=17.+S.w+7.-z;if(h>.8)sh*=1.-.85*shadeOf(length(p-OFF*h-S.xy)-S.z,h);}
  float g=sun(p,z)*sh;vec3 l=normalize(vec3(-.56-Z.z*.12,-.36+Z.w*.1,.74));vec3 N=normalize(vec3(n,1.));float nl=max(dot(N,l),0.)/l.z;
  vec3 amb=vec3(.345,.405,.515)*(.80+.20*N.z)*ao;vec3 col=al*(amb+vec3(.93,.80,.635)*nl*g);
  // contact darkening right under each edge
  col*=1.-.30*exp(-max(dC,0.)/9.)*(1.-mC)*(1.-mP)*step(p.y,E.y+E.w);
  col=mix(col,gold(gn,gp,g)*mix(.80,1.05,nl*.5+.25),clamp(isG,0.,1.));
  vec2 v=(fc-R*.5)/R;col*=1.-.28*dot(v,v);
  col=col*(1.+col*.10)/(1.+col*.16);col=pow(clamp(col,0.,1.),vec3(.4545));
  col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;
  gl_FragColor=vec4(col,1.);}
`
