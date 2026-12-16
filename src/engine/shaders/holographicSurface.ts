import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  varying vec3 vColor;

  void main() {
    vColor = color;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vec4 mvPosition = viewMatrix * worldPosition;
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  varying vec3 vColor;

  uniform float uTime;
  uniform float uOpacity;
  uniform float uScanlineIntensity;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);

    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.25);

    // Topographic holographic isolines in Angstrom space
    float waveY = sin(vWorldPos.y * 2.6 - uTime * 1.35);
    float contour = smoothstep(0.86, 0.98, waveY) * uScanlineIntensity;

    // Fine 3D lattice interference at grazing angles
    float grid =
      smoothstep(0.92, 0.99, abs(sin(vWorldPos.x * 3.2))) *
      smoothstep(0.92, 0.99, abs(sin(vWorldPos.z * 3.2)));

    vec3 baseCol = vColor;
    vec3 rimCol = mix(baseCol, vec3(0.38, 0.92, 1.0), 0.45);

    vec3 finalCol = baseCol * (0.42 + 0.58 * ndotv)
      + rimCol * fresnel * 1.15
      + vec3(0.45, 0.96, 0.88) * contour * 0.45
      + rimCol * grid * fresnel * 0.35;

    float alpha = clamp(uOpacity * (0.24 + 0.82 * fresnel + contour * 0.25), 0.08, 0.88);
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

export function createHolographicSurfaceMaterial(isPocketMode: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: isPocketMode ? 0.62 : 0.42 },
      uScanlineIntensity: { value: isPocketMode ? 1.0 : 0.45 },
    },
  });
}
