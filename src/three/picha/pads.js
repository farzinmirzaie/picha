// @ts-nocheck
/** Shaders for the paw pads. Expect the SKIN chunk (skinning) before the vertex shader and LIT before the fragment. */
export const PAD_VS = `attribute vec3 col;varying vec3 N,W,P,C;
void main(){mat4 M=skM();P=position;C=col;vec3 p=(M*vec4(position,1.)).xyz;N=mat3(modelMatrix)*normalize(mat3(M)*normal);vec4 w=modelMatrix*vec4(p,1.);w.y=max(w.y,-.03);W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const PAD_FS = `varying vec3 N,W,P,C;
float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){if(uUn<.5&&W.y<.045)discard;
vec3 v=normalize(cameraPosition-W),n=normalize(N);if(!gl_FrontFacing)n=-n;float a=n3(P*22.),b=n3(P*75.),d=n3(P*190.);vec3 c=pow(C,vec3(1.35))*1.12*mix(.84,1.12,a*.5+b*.3+d*.2);
n=normalize(n+(vec3(b,d,a)-.5)*.16);
float pb=n3(P*120.);c*=.86+.22*pb;n=normalize(n+(vec3(n3(P*120.+3.),pb,n3(P*120.+7.))-.5)*.5);
vec3 h=normalize(uKey+v);gl_FragColor=vec4(light(c,n,v,1.,max(uUn,.75))+vec3(1.,.95,.92)*pow(max(0.,dot(n,h)),20.)*.08,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
