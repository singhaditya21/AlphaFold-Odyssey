import * as THREE from 'three';

export interface RibbonShaderUniforms {
  uTime: { value: number };
  uThermalDisorder: { value: number };
  uHighlightRange: { value: THREE.Vector2 };
  uHighlightActive: { value: number };
  uSignalWaveActive: { value: number };
  uMinResSeq: { value: number };
  uMaxResSeq: { value: number };
  uIsAlphaFold: { value: number };
}

/**
 * Enhances a Three.js MeshStandardMaterial with custom GLSL vertex & fragment logic:
 * 1. Vertex pLDDT Thermal Uncertainty Motion: Disordered regions (pLDDT < 70) oscillate gently
 *    proportional to structural uncertainty while high-confidence cores remain rock steady.
 * 2. Fragment Fresnel Rim Luminescence + Travelling Sequence Signal Wave + Domain Range Spotlight.
 */
export function createEnhancedRibbonMaterial(options: {
  opacity?: number;
  transparent?: boolean;
  isGhostSuperposition?: boolean;
}): {
  material: THREE.MeshStandardMaterial;
  uniforms: RibbonShaderUniforms;
} {
  const isGhost = options.isGhostSuperposition ?? false;

  const uniforms: RibbonShaderUniforms = {
    uTime: { value: 0 },
    uThermalDisorder: { value: 0 },
    uHighlightRange: { value: new THREE.Vector2(-9999, -9999) },
    uHighlightActive: { value: 0 },
    uSignalWaveActive: { value: 1 },
    uMinResSeq: { value: 1 },
    uMaxResSeq: { value: 300 },
    uIsAlphaFold: { value: 1 },
  };

  const material = new THREE.MeshStandardMaterial({
    vertexColors: !isGhost,
    color: isGhost ? new THREE.Color(0x38bdf8) : new THREE.Color(0xffffff),
    roughness: isGhost ? 0.2 : 0.32,
    metalness: isGhost ? 0.15 : 0.1,
    transparent: options.transparent ?? isGhost,
    opacity: options.opacity ?? (isGhost ? 0.42 : 1.0),
    side: THREE.DoubleSide,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uThermalDisorder = uniforms.uThermalDisorder;
    shader.uniforms.uHighlightRange = uniforms.uHighlightRange;
    shader.uniforms.uHighlightActive = uniforms.uHighlightActive;
    shader.uniforms.uSignalWaveActive = uniforms.uSignalWaveActive;
    shader.uniforms.uMinResSeq = uniforms.uMinResSeq;
    shader.uniforms.uMaxResSeq = uniforms.uMaxResSeq;
    shader.uniforms.uIsAlphaFold = uniforms.uIsAlphaFold;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aResidueSeq;
        attribute float aPlddt;
        attribute float aPocketFlag;

        uniform float uTime;
        uniform float uThermalDisorder;
        uniform float uIsAlphaFold;

        varying float vResidueSeq;
        varying float vPlddt;
        varying float vPocketFlag;
        varying vec3 vCustomViewPos;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vResidueSeq = aResidueSeq;
        vPlddt = aPlddt;
        vPocketFlag = aPocketFlag;

        if (uThermalDisorder > 0.01) {
          float uncertainty = uIsAlphaFold > 0.5
            ? clamp((72.0 - aPlddt) / 42.0, 0.0, 1.0)
            : clamp((aPlddt - 28.0) / 48.0, 0.0, 1.0);
          float amp = uncertainty * uThermalDisorder * 0.62;
          vec3 wave = vec3(
            sin(uTime * 3.2 + aResidueSeq * 0.41),
            cos(uTime * 2.7 + aResidueSeq * 0.53),
            sin(uTime * 3.6 + aResidueSeq * 0.37)
          );
          transformed += wave * amp;
        }
        `,
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vCustomViewPos = -mvPosition.xyz;
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform vec2 uHighlightRange;
        uniform float uHighlightActive;
        uniform float uSignalWaveActive;
        uniform float uMinResSeq;
        uniform float uMaxResSeq;

        varying float vResidueSeq;
        varying float vPlddt;
        varying float vPocketFlag;
        varying vec3 vCustomViewPos;
        `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        vec3 viewDir = normalize(vCustomViewPos);
        float fresnel = pow(1.0 - clamp(abs(dot(normalize(vNormal), viewDir)), 0.0, 1.0), 2.6);

        // Crisp subtle edge rim
        totalEmissiveRadiance += diffuseColor.rgb * fresnel * 0.24;

        // Subtle N->C polypeptide energy pulse wave
        if (uSignalWaveActive > 0.5) {
          float span = max(10.0, uMaxResSeq - uMinResSeq);
          float cyclePos = uMinResSeq + fract(uTime * 0.075) * span;
          float distToWave = abs(vResidueSeq - cyclePos);
          float pulse = exp(-distToWave * distToWave * 0.018) * 0.26;
          totalEmissiveRadiance += vec3(0.22, 0.78, 0.98) * pulse;
        }

        // Pocket residue subtle shimmer
        if (vPocketFlag > 0.5) {
          totalEmissiveRadiance += vec3(0.06, 0.26, 0.20) * (0.45 + 0.25 * sin(uTime * 2.4));
        }

        // Targeted residue / domain range spotlight
        if (uHighlightActive > 0.5) {
          if (vResidueSeq >= uHighlightRange.x - 0.5 && vResidueSeq <= uHighlightRange.y + 0.5) {
            float glow = 0.55 + 0.35 * sin(uTime * 4.5);
            totalEmissiveRadiance += vec3(0.25, 0.85, 1.0) * glow;
          } else {
            diffuseColor.rgb *= 0.42;
          }
        }
        `,
      );
  };

  material.customProgramCacheKey = () => (isGhost ? 'odyssey-ribbon-ghost' : 'odyssey-ribbon-main');
  return { material, uniforms };
}
