// @ts-nocheck
// Shaders for everything under the coat. All expect the SKIN chunk first, and LIT + SHD in the fragment.
export const ANAT_VS = (
  k,
) => `attribute float aid;varying vec3 N,W,P;varying float vId,vAct;${k === 'bone' ? 'attribute vec3 col;varying vec3 C;' : k === 'core' ? 'attribute vec3 col;attribute vec2 occ;varying float vA;varying vec3 vN0;' : 'attribute vec4 uv4;attribute float ao;varying vec4 F;varying float vA;'}
void main(){mat4 M=skM();vec3 q=position;P=position;${k === 'core' ? `float hd=smoothstep(3.0,3.15,q.y+(q.z-1.6)*.5);float in_=mix(mix(.032,.052,smoothstep(.28,.4,q.y)),.086,smoothstep(.72,.85,q.y));in_=mix(in_,.058,hd);in_=mix(in_,.04,smoothstep(-1.55,-1.85,q.z));q-=normal*in_;vA=occ.x;vN0=normal;vId=-9.;` : 'vId=aid;'}
vec3 p=(M*vec4(q,1.)).xyz${k === 'bone' ? '' : '+jig(position)'};vec3 n=normalize(mat3(M)*normal);${k === 'bone' ? 'C=col;vAct=0.;' : `float b=bulge();p+=n*b;vAct=b;${k === 'core' ? '' : 'F=uv4;vA=ao;'}`}
N=mat3(modelMatrix)*n;vec4 w=modelMatrix*vec4(p,1.);w.y=max(w.y,.01);W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const anatFS = (
  k,
) => `uniform float uSel,uFade,uHi,uPick;varying vec3 N,W,P;varying float vId,vAct;${k === 'bone' ? 'varying vec3 C;' : k === 'core' ? 'varying float vA;varying vec3 vN0;' : 'varying vec4 F;varying float vA;'}
float h1(float n){return fract(sin(n*127.1)*43758.5);}float n1(float x){float i=floor(x),f=fract(x);return mix(h1(i),h1(i+1.),f*f*(3.-2.*f));}
float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){if(uPick>.5){float i=floor(vId+1.5);if(i<0.)i=0.;gl_FragColor=vec4(mod(i,256.)/255.,floor(i/256.)/255.,0.,1.);return;}
if(uFade>.5&&abs(vId-uSel)>.5&&uPick<.5&&(mod(gl_FragCoord.x-.5,2.)+mod(gl_FragCoord.y-.5,2.)>.5))discard;
vec3 v=normalize(cameraPosition-W),n=normalize(N);if(!gl_FrontFacing)n=-n;vec3 c;float ao=1.,gl=30.,sp=.12;
${
  k === 'bone'
    ? `float s=n3(P*26.)*.6+n3(P*90.)*.4;c=C*mix(.8,1.06,s);{float e=.0035;vec3 q=P*46.;float b0=n3(q)+.5*n3(q*3.1),bx=n3(q+vec3(e*46.,0,0))+.5*n3((q+vec3(e*46.,0,0))*3.1),by=n3(q+vec3(0,e*46.,0))+.5*n3((q+vec3(0,e*46.,0))*3.1),bz=n3(q+vec3(0,0,e*46.))+.5*n3((q+vec3(0,0,e*46.))*3.1);vec3 g=vec3(bx,by,bz)-b0;n=normalize(n-(g-n*dot(g,n))*.55);float pit=smoothstep(.84,.95,n3(P*170.));c*=1.-.13*pit;}c=mix(c,c*vec3(.86,.74,.6),smoothstep(.55,.9,n3(P*13.+4.))*.5);ao=mix(.62,1.,smoothstep(-.5,.7,dot(n,v)));`
    : k === 'core'
      ? `float f=n1(P.y*70.+n3(P*9.)*9.)*.5+n1((P.z+P.x)*80.+n3(P*7.)*8.)*.5;c=mix(vec3(.33,.075,.065),vec3(.50,.15,.125),f);float film=smoothstep(.45,.8,n3(P*5.));c=mix(c,vec3(.74,.55,.5),film*.28);float low=smoothstep(.62,.3,P.y);c=mix(c,vec3(.80,.66,.60)*mix(.8,1.1,f),low*.85);float tl=smoothstep(-1.65,-2.45,P.z);c=mix(c,vec3(.72,.5,.45),tl*.35);ao=vA*.8;`
      : `float w=n3(P*7.)*1.4;float fd=fwidth(F.y),k1=smoothstep(.02,.004,fd),k2=smoothstep(.008,.0015,fd);float a=n1(F.y*13.+w)*.40+n1(F.y*37.+w*2.+F.x*.25)*.30+n1(F.y*90.+F.x*.6)*.18+mix(.5,n1(F.y*230.+F.x*.9+w*3.),k1)*.12*2.*.5+(mix(.5,n1(F.y*620.+F.x*2.),k2)-.5)*.16;float strie=mix(.5,n1(F.x*240.+a*3.),k2)-.5;a+=strie*.05;vec3 lo=vec3(.36,.062,.055),hi=vec3(.70,.20,.165);float hu=h1(vId+3.);lo*=.88+.26*hu;hi*=.9+.22*h1(vId+9.);c=mix(lo,hi,smoothstep(.22,.8,a));c*=1.+clamp(vAct,-.1,.25)*1.3;
 float ten=smoothstep(.15,.9,F.z+(a-.5)*.5*step(.02,F.z)*step(F.z,.98));c=mix(c,vec3(.84,.75,.67)*mix(.82,1.06,a),ten);c=mix(c*.55,c,smoothstep(0.,.22,F.w));n=normalize(n+cross(n,v)*0.+(a-.5)*.22*normalize(cross(n,vec3(.3,.9,.2))));ao=mix(.55,1.,vA);sp=.3;gl=42.;`
}
if(uHi>=0.){float me=step(abs(vId-uHi),.5);c=mix(c*.72,mix(c,vec3(1.,.62,.30),.22)*1.2+vec3(1.,.55,.25)*pow(1.-abs(dot(n,v)),2.)*.4,me);}
vec3 h=normalize(uKey+v);float sh=shade(W+normalize(N)*.03,.003,.004);vec3 o=light(c,n,v,ao*groundAO(W,n),sh)+vec3(1.,.95,.92)*pow(max(0.,dot(n,h)),gl)*sp*sh;gl_FragColor=vec4(o,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export const INNER_VS = `attribute float aid,tu,an;attribute vec3 col;varying vec3 N,W,P,C;varying float vId,vU;
void main(){mat4 M=skM();vec3 q=position,nn=normal;float bt=fract(uT*2.6),beat=exp(-bt*7.)*sin(min(1.,bt*5.)*3.14159)+.6*exp(-pow((bt-.32)*14.,2.));
if(an>.5&&an<1.5)q-=nn*.012*beat;else if(an>1.5&&an<2.5)q+=nn*.010*sin(uT*2.1);else if(an>2.5)q+=nn*.0045*sin(tu*9.-uT*1.6);
P=position;C=col;vU=tu;vId=aid;vec3 p=(M*vec4(q,1.)).xyz;N=mat3(modelMatrix)*normalize(mat3(M)*nn);vec4 w=modelMatrix*vec4(p,1.);w.y=max(w.y,-.03);W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const innerFS = (k) => `uniform float uSel,uHi,uPick,uT;varying vec3 N,W,P,C;varying float vId,vU;
float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){if(uPick>.5){float i=floor(vId+1.5);gl_FragColor=vec4(mod(i,256.)/255.,floor(i/256.)/255.,0.,1.);return;}if(uSel>=0.&&abs(vId-uSel)>.5&&uPick<.5&&(mod(gl_FragCoord.x-.5,2.)+mod(gl_FragCoord.y-.5,2.)>.5))discard;
vec3 v=normalize(cameraPosition-W),n=normalize(N);if(!gl_FrontFacing)n=-n;float a=n3(P*22.),b=n3(P*75.),d=n3(P*190.);vec3 c=pow(C,vec3(1.35))*1.12*mix(.84,1.12,a*.5+b*.3+d*.2);float ao=mix(.55,1.,smoothstep(-.1,.8,dot(n,v))),gl=60.,sp=.35;
n=normalize(n+(vec3(b,d,a)-.5)*.16);
${
  k === 'organ'
    ? `float vn=abs(n3(P*13.+n3(P*21.)*1.3)-.5);c=mix(c,mix(C*.45,vec3(.55,.08,.10),.5),smoothstep(.028,.0,vn)*.42);c=mix(c,c*1.18,smoothstep(.62,.9,n3(P*45.))*.4);`
    : k === 'artery' || k === 'vein'
      ? `float ph=fract(vU*.35-uT*${k === 'artery' ? '2.6' : '.7'});c*=1.+${k === 'artery' ? '.55' : '.22'}*exp(-pow((ph-.5)*7.,2.));sp=.45;`
      : k === 'nerve'
        ? `float bd=.88+.12*sin(vU*95.);c*=bd;float ph=fract(vU*.55-uT*1.5+floor(vId)*.37);c+=vec3(1.,.95,.6)*exp(-pow((ph-.5)*22.,2.))*.75;sp=.15;`
        : `c*=.92+.12*sin(vU*130.+a*6.);sp=.25;`
}
if(uHi>=0.){float me=step(abs(vId-uHi),.5);c=mix(c*.62,c*1.18+vec3(1.,.55,.25)*pow(1.-abs(dot(n,v)),2.)*.55,me);}
float sh=.85;vec3 h=normalize(uKey+v);gl_FragColor=vec4(light(c,n,v,ao,sh)+vec3(1.,.95,.92)*pow(max(0.,dot(n,h)),gl)*sp,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export const GHOST_VS = (core) =>
  `varying vec3 N,W;void main(){mat4 M=skM();vec3 p=(M*vec4(position,1.)).xyz,n=normalize(mat3(M)*normal);${core ? 'p+=n*bulge();' : ''}N=mat3(modelMatrix)*n;vec4 w=modelMatrix*vec4(p,1.);W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const ghostFS = `uniform vec3 uC;uniform vec2 uA2;varying vec3 N,W;void main(){vec3 v=normalize(cameraPosition-W);float f=pow(1.-abs(dot(normalize(N),v)),2.4);gl_FragColor=vec4(uC,mix(uA2.x,uA2.y,f));
#include <colorspace_fragment>
}`;
