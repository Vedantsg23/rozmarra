/** Gas flames and steam. Both are flat shapes that always face the visitor, with everything else done in the shader. */
import * as THREE from "three";
import { layers, values } from "../room/noise";

let cloud: THREE.Texture | null = null;
/** Soft noise that both of them drift through. */
export const drift = () =>
  (cloud ??= (() => {
    const n = layers([5, 5], 5, 63, 0.55);
    return values(256, (u, v) => THREE.MathUtils.clamp((n(u, v) - 0.22) * 1.8, 0, 1));
  })());

/** A ring of gas jets. */
export class Burner {
  readonly mesh: THREE.InstancedMesh;
  private u = { uTime: { value: 0 }, uHigh: { value: 0 }, tDrift: { value: drift() } };
  constructor(
    radius: number,
    jets = 40,
    private tall = 0.4,
  ) {
    const g = new THREE.PlaneGeometry(0.17, 1).translate(0, 0.5, 0);
    g.setAttribute(
      "aSeed",
      new THREE.InstancedBufferAttribute(
        Float32Array.from({ length: jets }, (_, i) => (i * 0.618) % 1),
        1,
      ),
    );
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute float aSeed; varying vec2 vUv; varying float vSeed; uniform float uTime, uHigh;
        void main() { vUv = uv; vSeed = aSeed; vec3 p = position; float shake = sin( uTime * ( 17.0 + aSeed * 9.0 ) + aSeed * 40.0 ) * 0.05 + sin( uTime * 41.0 + aSeed * 90.0 ) * 0.03;
          p.y *= uHigh * ( 0.86 + aSeed * 0.2 + shake ); p.x += shake * 0.2 * uv.y; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4( p, 1.0 ); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vSeed; uniform float uTime, uHigh; uniform sampler2D tDrift;
        void main() { float x = abs( vUv.x - 0.5 ) * 2.0, y = vUv.y, n = texture2D( tDrift, vec2( vUv.x * 0.2 + vSeed, y * 0.25 - uTime * 0.9 ) ).g;
          float wide = 0.72 * pow( max( 1.0 - y, 0.0 ), 0.6 ) * smoothstep( -0.12, 0.2, y ), outer = smoothstep( wide, wide * 0.35, x + ( n - 0.5 ) * 0.35 * y );
          float in1 = 0.42 * pow( max( 1.0 - y / 0.42, 0.0 ), 0.7 ), inner = smoothstep( in1, in1 * 0.3, x ) * step( y, 0.42 );
          vec3 c = outer * mix( vec3( 0.05, 0.2, 1.0 ), vec3( 0.32, 0.18, 0.95 ), y ) * ( 1.15 - 0.8 * y ) + inner * vec3( 0.25, 0.85, 1.0 ) * 1.5 + outer * pow( y, 3.0 ) * vec3( 1.0, 0.35, 0.1 ) * 0.5 * n;
          gl_FragColor = vec4( c * smoothstep( 0.0, 0.2, uHigh ) * 0.36, 1.0 );
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, m, jets);
    const o = new THREE.Object3D();
    for (let i = 0; i < jets; i++) {
      const a = (i / jets) * Math.PI * 2;
      o.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
      o.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.55);
      o.scale.set(1, this.tall, 1);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    }
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = false;
  }
  set(time: number, high: number) {
    this.u.uTime.value = time;
    this.u.uHigh.value = high;
    this.mesh.visible = high > 0.01;
  }
}

/** Steam. `force` is how hard it blows: 0.1 is a wisp, 1 is a whistle. */
export class Steam {
  readonly mesh: THREE.Mesh;
  private u = {
    uTime: { value: 0 },
    uForce: { value: 0 },
    uHead: { value: 0 },
    uTail: { value: 0 },
    tDrift: { value: drift() },
    uSun: { value: new THREE.Color("#fffdf8").multiplyScalar(1.15) },
    uShade: { value: new THREE.Color("#b7a98c") },
  };
  private age = 0;
  private drifted = 0;
  constructor(width = 3.4, height = 4.6) {
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform float uTime, uForce, uHead, uTail; uniform sampler2D tDrift; uniform vec3 uSun, uShade;
        float dens( vec2 p ) {
          float y = p.y, w = mix( 0.022, mix( 0.17, 0.66, uForce ), pow( y, mix( 0.55, 0.72, uForce ) ) ), sway = ( texture2D( tDrift, vec2( y * 0.35 - uTime * 0.11, 0.3 ) ).g - 0.5 ) * 0.5 * y;
          float x = ( p.x - 0.5 ) * 1.5 - sway;
          vec2 q = vec2( x * 0.55, y * 0.7 - uTime );
          float n = texture2D( tDrift, q ).g * 0.62 + texture2D( tDrift, q * 2.3 + vec2( 0.3, - uTime * 0.6 ) ).g * 0.38;
          n += ( texture2D( tDrift, q * 5.1 - vec2( 0.0, uTime * 0.9 ) ).g - 0.5 ) * 0.22;
          float body = 1.0 - smoothstep( 0.1, 1.0, abs( x ) / w );
          return body * smoothstep( mix( 0.3, 0.2, uForce ), mix( 0.8, 0.6, uForce ), n + body * 0.46 - y * mix( 0.34, 0.22, uForce ) ) * smoothstep( 0.0, mix( 0.02, 0.06, uForce ), y ) * ( 1.0 - smoothstep( uHead - 0.3, uHead, y ) ) * smoothstep( uTail - 0.25, uTail + 0.02, y );
        }
        void main() {
          float d = dens( vUv ); if ( d < 0.004 ) discard;
          float lit = clamp( 0.62 + ( d - dens( vUv + vec2( 0.035, 0.03 ) ) ) * 1.3, 0.0, 1.0 );
          gl_FragColor = vec4( mix( uShade, uSun, lit ), d * mix( 0.34, 1.0, uForce ) * ( 1.0 - 0.45 * vUv.y ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0), m);
    this.mesh.renderOrder = 5;
  }
  /** Start a puff, or let it go. */
  blow(on: boolean) {
    if (on) {
      this.age = 0;
      this.u.uTail.value = -0.3;
      this.u.uHead.value = 0;
    } else this.u.uTail.value = Math.max(this.u.uTail.value, 0);
  }
  update(dt: number, force: number, blowing: boolean) {
    const u = this.u;
    this.age += dt;
    this.drifted += dt * (0.35 + 1.5 * u.uForce.value);
    u.uTime.value = this.drifted % 1000;
    u.uForce.value += (force - u.uForce.value) * (1 - Math.exp(-dt * (blowing ? 9 : 1.6)));
    if (blowing) {
      u.uHead.value = Math.min(1.35, u.uHead.value + dt * (0.35 + 1.7 * force));
      u.uTail.value = -0.3;
    } else if (u.uTail.value < 1.4) {
      u.uTail.value = Math.max(u.uTail.value, -0.02) + dt * 0.62;
      u.uHead.value = Math.min(1.35, u.uHead.value + dt * 0.4);
    }
    this.mesh.visible = u.uHead.value > 0.02 && u.uTail.value < 1.3;
    return this.mesh.visible;
  }
}
