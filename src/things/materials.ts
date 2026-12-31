/** What things are made of. */
import * as THREE from "three";
import { layers, normals, values } from "../room/noise";

const keep = new Map<string, THREE.Texture>();
const once = (name: string, make: () => THREE.Texture) => {
  if (!keep.has(name)) keep.set(name, make());
  return keep.get(name)!;
};

/** Every material of an exhibit goes through here: it learns to read the shade painted onto the shape. */
export function dress<M extends THREE.MeshStandardMaterial>(
  m: M,
  more?: (sh: THREE.WebGLProgramParametersWithUniforms) => void,
  key = "",
): M {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\n#ifdef HAS_SHADE\nattribute float shade;\n#endif\nvarying float vShade;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef HAS_SHADE\nvShade = shade;\n#else\nvShade = 1.0;\n#endif");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vShade;")
      .replace(
        "#include <aomap_fragment>",
        "reflectedLight.indirectDiffuse *= vShade;\nreflectedLight.indirectSpecular *= vShade;\nreflectedLight.directDiffuse *= mix( 1.0, vShade, 0.5 );\nreflectedLight.directSpecular *= vShade;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularIndirect *= vShade;\n#endif",
      );
    more?.(sh);
  };
  m.customProgramCacheKey = () => "thing-" + key;
  return m;
}
/** A mesh whose shape carries painted shade tells the shader so. */
export function make(g: THREE.BufferGeometry, m: THREE.Material, cast = true) {
  let mat = m as THREE.MeshStandardMaterial;
  if (g.attributes.shade && !mat.defines?.HAS_SHADE) {
    mat = (shaded.get(m) as THREE.MeshStandardMaterial) ?? copy(mat);
    shaded.set(m, mat);
  }
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}
const shaded = new Map<THREE.Material, THREE.Material>();
function copy(m: THREE.MeshStandardMaterial) {
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile;
  c.customProgramCacheKey = m.customProgramCacheKey;
  c.defines = { ...m.defines, HAS_SHADE: "" };
  return c;
}

/** Fine rings left by the lathe, and the marks of years of washing. */
const rings = () =>
  once("rings", () => {
    const a = layers([2, 96], 2, 5, 0.7),
      b = layers([30, 6], 3, 9);
    return normals(256, (u, v) => 0.8 * a(u, v) + 0.25 * b(u, v), 0.0018);
  });
const smudges = () =>
  once("smudges", () => {
    const a = layers([5, 5], 5, 21, 0.6),
      b = layers([2, 64], 2, 33);
    return values(256, (u, v) => 0.65 * a(u, v) + 0.35 * b(u, v));
  });

/** Steel. `turned` for things spun on a lathe, whose highlights stretch from top to bottom. */
export function steel(o: { rough?: number; tone?: string; turned?: boolean; rings?: number } = {}) {
  const turned = o.turned ?? true,
    m = new THREE.MeshPhysicalMaterial({
      color: o.tone ?? "#d6d7d8",
      metalness: 1,
      roughness: o.rough ?? 0.22,
      roughnessMap: smudges(),
      anisotropy: turned ? 0.6 : 0,
      anisotropyRotation: Math.PI / 2,
    });
  if (turned) {
    m.normalMap = rings();
    m.normalScale.setScalar(o.rings ?? 1);
  }
  return dress(m);
}

/** Black bakelite, polished by hands. */
export function bakelite() {
  return dress(
    new THREE.MeshPhysicalMaterial({
      color: "#15120f",
      roughness: 0.42,
      roughnessMap: smudges(),
      clearcoat: 0.5,
      clearcoatRoughness: 0.22,
    }),
  );
}

/** The soft dark a flat thing leaves on the wall it hangs on, where the light of the room can't get in. */
export function halo(w: number, h: number, round: number, reach = 0.32, strength = 0.5) {
  const W = w + reach * 2,
    H = h + reach * 2,
    k = 256 / Math.max(W, H),
    cv = document.createElement("canvas");
  cv.width = Math.round(W * k);
  cv.height = Math.round(H * k);
  const c = cv.getContext("2d")!;
  c.filter = `blur(${(reach * k * 0.42).toFixed(1)}px)`;
  c.fillStyle = "#000";
  c.beginPath();
  c.roundRect(reach * k, reach * k, w * k, h * k, round * k);
  c.fill();
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: strength, depthWrite: false }),
  );
  m.renderOrder = 1;
  return m;
}
