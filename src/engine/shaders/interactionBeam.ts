import * as THREE from 'three';
import type { NonCovalentInteraction, NonCovalentInteractionType } from '../../types/molecular';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

const INTERACTION_COLORS: Record<NonCovalentInteractionType, number> = {
  hydrogen_bond: 0x38bdf8, // Electric cyan
  hydrophobic: 0xf59e0b, // Warm amber
  salt_bridge: 0xf43f5e, // Vibrant magenta-rose
  pi_stacking: 0xa855f7, // Royal violet
  metal_coordination: 0x2dd4bf, // Teal aqua
};

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor;

  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #else
      vColor = vec3(0.22, 0.74, 0.98);
    #endif
    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec3 vColor;
  uniform float uTime;

  void main() {
    // Flowing photon pulses along bond axis vUv.y
    float flow = fract(vUv.y * 5.0 - uTime * 1.6);
    float dash = smoothstep(0.12, 0.35, flow) * (1.0 - smoothstep(0.68, 0.88, flow));
    float core = 0.35 + 0.85 * dash;
    gl_FragColor = vec4(vColor * (1.15 * core), 0.25 + 0.72 * dash);
  }
`;

export function buildInteractionBeamsMesh(interactions: NonCovalentInteraction[]): {
  mesh: THREE.InstancedMesh | null;
  material: THREE.ShaderMaterial;
} {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
  });

  if (interactions.length === 0) {
    return { mesh: null, material };
  }

  const geo = new THREE.CylinderGeometry(0.065, 0.065, 1.0, 8, 1, true);
  const mesh = new THREE.InstancedMesh(geo, material, interactions.length);

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  const col = new THREE.Color();

  let count = 0;
  for (const ix of interactions) {
    pA.set(ix.from.x, ix.from.y, ix.from.z);
    pB.set(ix.to.x, ix.to.y, ix.to.z);
    mid.addVectors(pA, pB).multiplyScalar(0.5);
    dir.subVectors(pB, pA);
    const len = dir.length();
    if (len < 1e-3) continue;
    dir.divideScalar(len);
    quat.setFromUnitVectors(UP_AXIS, dir);
    scale.set(1, len, 1);
    mat4.compose(mid, quat, scale);

    mesh.setMatrixAt(count, mat4);
    col.setHex(INTERACTION_COLORS[ix.type] ?? 0x38bdf8);
    mesh.setColorAt(count, col);
    count++;
  }

  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return { mesh, material };
}
