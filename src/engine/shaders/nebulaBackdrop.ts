import * as THREE from 'three';

export interface NebulaBackdropHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setMoodColors: (primaryHex: number, secondaryHex: number) => void;
  update: (elapsed: number, width: number, height: number) => void;
  dispose: () => void;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += amp * noise(p);
      p = rot * p * 2.02 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    vec2 centered = uv - 0.5;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = vec2(centered.x * aspect, centered.y);

    float slowT = uTime * 0.025;
    vec2 q = vec2(
      fbm(p * 1.65 + vec2(0.0, slowT)),
      fbm(p * 1.65 + vec2(5.2, -slowT * 0.8))
    );
    vec2 r = vec2(
      fbm(p * 2.4 + 2.6 * q + vec2(1.7, 9.2) + 0.12 * slowT),
      fbm(p * 2.4 + 2.6 * q + vec2(8.3, 2.8) - 0.10 * slowT)
    );

    float nebula = fbm(p * 2.1 + 2.2 * r);

    // Deep obsidian cosmos base
    vec3 col = vec3(0.011, 0.022, 0.052);

    float radial = length(p);
    float coreGlow = exp(-radial * 1.85);

    col += uPrimaryColor * (nebula * nebula * 0.18 * coreGlow + 0.045 * coreGlow);
    col += uSecondaryColor * (smoothstep(0.35, 0.92, r.x) * 0.11 * exp(-radial * 1.15));

    // Subtle crisp starlight micro-points
    vec2 starGrid = floor(p * 110.0);
    vec2 starFract = fract(p * 110.0) - 0.5;
    float starSeed = hash21(starGrid);
    if (starSeed > 0.986) {
      float dist = length(starFract);
      float twinkle = 0.65 + 0.35 * sin(uTime * 1.9 + starSeed * 62.8);
      float spark = smoothstep(0.16, 0.0, dist) * twinkle * 0.38;
      col += mix(vec3(0.75, 0.9, 1.0), uPrimaryColor, 0.35) * spark;
    }

    // Cinematic dark edge vignette
    float vignette = smoothstep(1.28, 0.24, radial);
    col *= mix(0.45, 1.0, vignette);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createNebulaBackdrop(): NebulaBackdropHandle {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const targetPrimary = new THREE.Color(0x0ea5e9);
  const targetSecondary = new THREE.Color(0x6366f1);

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uPrimaryColor: { value: targetPrimary.clone() },
      uSecondaryColor: { value: targetSecondary.clone() },
    },
    depthTest: false,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;

  return {
    mesh,
    material,
    setMoodColors: (primaryHex: number, secondaryHex: number) => {
      targetPrimary.setHex(primaryHex);
      targetSecondary.setHex(secondaryHex);
    },
    update: (elapsed: number, width: number, height: number) => {
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uResolution.value.set(width, height);
      (material.uniforms.uPrimaryColor.value as THREE.Color).lerp(targetPrimary, 0.06);
      (material.uniforms.uSecondaryColor.value as THREE.Color).lerp(targetSecondary, 0.06);
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
