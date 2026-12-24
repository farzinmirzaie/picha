// @ts-nocheck
/**
 * Every hair is a ribbon of 8 to 12 vertices, and most of what its vertex
 * shader works out (skeleton, jaw, folds, wind, the floor, 12 looks into the
 * shadow map) is the same for all of them. So that part runs once per hair, as
 * a point drawn into a small integer texture, and the ribbon only reads it.
 *
 * The shader stays one text in picha.js. A line `//@STRAND` cuts it: above is
 * per hair, below per vertex. What crosses the cut is packed here; a new
 * variable needed below the cut must be added to PACK and UNPACK.
 * Without the texture format (rare) the whole text runs per vertex, as written.
 */
import * as THREE from 'three';

const W = 512;
const CODE = `
vec2 octE(vec3 v){v/=abs(v.x)+abs(v.y)+abs(v.z)+1e-9;return v.z>=0.?v.xy:(1.-abs(v.yx))*vec2(v.x<0.?-1.:1.,v.y<0.?-1.:1.);}
vec3 octD(vec2 e){vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x<0.?-1.:1.,v.y<0.?-1.:1.);return normalize(v);}
uint pk4(vec4 v){uvec4 q=uvec4(clamp(v,0.,1.)*255.+.5);return q.x|q.y<<8|q.z<<16|q.w<<24;}
vec4 un4(uint u){return vec4(uvec4(u,u>>8,u>>16,u>>24)&255u)/255.;}
`;
// p, L (its sign: across or along the body, see rollK) | a, b, n | shade and light at the root, sd0 (1: tail), folds, the axis the rolls tilt about
const PACK = `
 // a hair outside the picture, with all of its reach, stops here: L = 0 and the ribbon is not drawn
 {vec4 c=uVP*vec4(p,1.);float m=L*(.5*length(a)+.5*length(b)+.25)+.03;if(any(greaterThan(abs(c.xy),c.ww+m*(uEx+1.)))||c.w<-m)L=0.;}
 s0=uvec4(floatBitsToUint(p),packHalf2x16(vec2(rollK>.5?-L-1e-7:L,fq)));
 s1=uvec4(packHalf2x16(a.xy),packHalf2x16(vec2(a.z,b.x)),packHalf2x16(b.yz),packSnorm2x16(octE(n)));
 s2=uvec4(pk4(vec4(O_,tl_>.5?1.:sd0*.99,fa)),packSnorm2x16(octE(fd)),packHalf2x16(vec2(fw,dot(fs,cross(n,fd)))),packSnorm2x16(octE(rollV)));
 int id=gl_VertexID+uAt;gl_PointSize=1.;gl_Position=vec4((vec2(id%${W},id/${W})+.5)/uSz*2.-1.,0.,1.);}`;
const UNPACK = `int id=gl_InstanceID+uAt;ivec2 at=ivec2(id%${W},id/${W});uvec4 s0=texelFetch(uS0,at,0),s1=texelFetch(uS1,at,0),s2=texelFetch(uS2,at,0);
 vec3 p=uintBitsToFloat(s0.xyz),a,b,n=octD(unpackSnorm2x16(s1.w));vec2 h_=unpackHalf2x16(s0.w);float L=abs(h_.x),rollK=step(h_.x,-1e-9),fq=h_.y;
 a.xy=unpackHalf2x16(s1.x);h_=unpackHalf2x16(s1.y);a.z=h_.x;b.x=h_.y;b.yz=unpackHalf2x16(s1.z);
 vec4 k_=un4(s2.x);vec2 O_=k_.xy;float tl_=step(.995,k_.z),sd0=tl_>.5?0.:k_.z/.99,fa=k_.w,fw=0.;vec3 fd=vec3(0.),fs=fd,rollV=octD(unpackSnorm2x16(s2.w));
 if(fa>.01){fd=octD(unpackSnorm2x16(s2.y));h_=unpackHalf2x16(s2.z);fw=h_.x;fs=cross(n,fd)*h_.y;}`;

/** Cut a ribbon's vertex shader in two. `each` is the part of main() that depends on the vertex and is needed first. */
export function cut(vs, each) {
  const at = vs.indexOf('void main(){');
  const [head, tail] = vs.slice(at).split('//@STRAND');
  const pre = vs.slice(0, at) + CODE;
  return {
    hair: pre + 'uniform int uAt;uniform vec2 uSz;uniform mat4 uVP;uniform vec2 uEx;flat out uvec4 s0,s1,s2;' + head + PACK,
    ribbon:
      pre +
      'uniform int uAt;uniform highp usampler2D uS0,uS1,uS2;void main(){float t=position.y;' +
      each +
      UNPACK +
      'if(L<1e-5){gl_Position=vec4(0.,0.,2.,1.);return;}' +
      tail,
  };
}

/** Runs the per-hair part for all furs, once a frame. */
export class Strands {
  constructor(furs) {
    let n = 0;
    this.furs = furs.filter((f) => f.userData.cut);
    for (const f of this.furs) {
      f.userData.at = n;
      n += f.userData.fur;
    }
    const size = new THREE.Vector2(W, Math.ceil(n / W));
    this.target = new THREE.WebGLRenderTarget(size.x, size.y, {
      count: 3,
      format: THREE.RGBAIntegerFormat,
      type: THREE.UnsignedIntType,
      internalFormat: 'RGBA32UI',
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    });
    const tex = this.target.textures;
    // the viewer, set every frame: camera matrix and how far it magnifies
    this.eye = {
      uVP: { value: new THREE.Matrix4() },
      uEx: { value: new THREE.Vector2() },
    };
    this.scene = new THREE.Scene();
    this.cam = new THREE.Camera();
    for (const f of this.furs) {
      const { cut: vs, at, per } = f.userData;
      const G = new THREE.BufferGeometry();
      // the same numbers as the ribbons use, but read one per vertex
      for (const k in per) G.setAttribute(k, per[k]);
      G.setAttribute('position', per.root);
      const uniforms = { ...f.material.uniforms, uAt: { value: at }, uSz: { value: size }, ...this.eye };
      const pts = new THREE.Points(
        G,
        new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          uniforms,
          vertexShader: vs.hair,
          fragmentShader:
            'flat in uvec4 s0,s1,s2;layout(location=0) out uvec4 a;layout(location=1) out uvec4 b;layout(location=2) out uvec4 c;void main(){a=s0;b=s1;c=s2;}',
          blending: THREE.NoBlending,
          depthTest: false,
          depthWrite: false,
        }),
      );
      pts.frustumCulled = false;
      this.scene.add(pts);
      f.userData.pts = pts;
      const whole = (f.userData.whole = f.material);
      const own = whole.uniforms;
      whole.uniforms = {}; // clone() would copy the values; they must stay the shared ones
      f.material = whole.clone();
      whole.uniforms = own;
      f.material.uniforms = { ...uniforms, uS0: { value: tex[0] }, uS1: { value: tex[1] }, uS2: { value: tex[2] } };
      f.material.vertexShader = vs.ribbon;
    }
  }

  run(renderer, cam) {
    if (this.off) return;
    const { uVP, uEx } = this.eye;
    cam.updateMatrixWorld();
    uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    uEx.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]);
    const auto = renderer.autoClear;
    const gl = renderer.getContext();
    renderer.autoClear = false;
    renderer.setRenderTarget(this.target);
    if (!this.ok) {
      this.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (!this.ok) this.stop();
    }
    // every texel is written anew: a phone need not fetch the old ones first
    if (this.ok) {
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [0, 1, 2].map((i) => gl.COLOR_ATTACHMENT0 + i));
      for (const f of this.furs) {
        f.userData.pts.visible = f.visible;
        f.userData.pts.geometry.setDrawRange(0, f.geometry.instanceCount);
      }
      renderer.render(this.scene, this.cam);
    }
    renderer.setRenderTarget(null);
    renderer.autoClear = auto;
  }

  /** no such texture here: back to doing everything per vertex */
  stop() {
    this.off = true;
    for (const f of this.furs) {
      f.material.dispose();
      f.material = f.userData.whole;
      const { per } = f.userData;
      for (const k in per)
        if (!f.geometry.attributes[k])
          f.geometry.setAttribute(k, new THREE.InstancedBufferAttribute(per[k].array, per[k].itemSize));
    }
    this.dispose();
  }

  dispose() {
    this.target.dispose();
    this.scene.traverse((o) => {
      if (!o.isPoints) return;
      o.geometry.dispose();
      o.material.dispose();
    });
  }
}
