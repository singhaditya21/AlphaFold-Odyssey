import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { StructureModel, Vec3 } from '../types/molecular';
import type {
  Anchor3DLabelSpec,
  ColorScheme,
  DistanceMeasurement,
  HoverInspection,
  Projected3DLabel,
  QualityPreset,
  RenderRepresentation,
  SurfaceMode,
} from '../types/odyssey';
import { buildMolecularSurfaceGeometry } from './analysis/marchingCubes';
import { buildInstancedAtomsAndBonds } from './geometry/instancedAtoms';
import { buildCartoonRibbonGeometry } from './geometry/ribbonBuilder';
import { createHolographicSurfaceMaterial } from './shaders/holographicSurface';
import { buildInteractionBeamsMesh } from './shaders/interactionBeam';
import { createNebulaBackdrop, type NebulaBackdropHandle } from './shaders/nebulaBackdrop';
import { createBioParticleField } from './shaders/particleField';
import { createEnhancedRibbonMaterial, type RibbonShaderUniforms } from './shaders/ribbonEnhancer';

export interface EngineCallbacks {
  onHover?: (info: HoverInspection | null) => void;
  onSelectResidue?: (residueIndex: number, resSeq: number) => void;
  onMeasurePick?: (pick: { label: string; position: Vec3 }) => void;
  onProjectLabels?: (labels: Projected3DLabel[]) => void;
}

interface PickableTarget {
  mesh: THREE.Object3D;
  kind: 'ribbon' | 'atoms';
  triangleToResidue?: Int32Array;
  instanceToAtom?: Int32Array;
}

interface CameraTween {
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  startTime: number;
  durationMs: number;
}

export class MolecularUniverseEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;

  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private nebula: NebulaBackdropHandle;
  private particles: ReturnType<typeof createBioParticleField>;

  private rootMolecularGroup = new THREE.Group();
  private superposeGroup = new THREE.Group();
  private surfaceGroup = new THREE.Group();
  private interactionGroup = new THREE.Group();
  private variantGroup = new THREE.Group();
  private measurementGroup = new THREE.Group();
  private selectionMarker: THREE.Mesh;

  private activeRibbonUniforms: RibbonShaderUniforms | null = null;
  private ghostRibbonUniforms: RibbonShaderUniforms | null = null;
  private surfaceShaderMaterial: THREE.ShaderMaterial | null = null;
  private interactionShaderMaterial: THREE.ShaderMaterial | null = null;

  private model: StructureModel | null = null;
  private superposedModel: StructureModel | null = null;

  private representation: RenderRepresentation = 'cartoon';
  private colorScheme: ColorScheme = 'secondary_structure';
  private surfaceMode: SurfaceMode = 'none';
  private quality: QualityPreset = 'balanced';
  private showInteractions = true;
  private thermalDisorder = false;
  private signalWave = true;
  private measureMode = false;
  private highlightRange: [number, number] | null = null;

  private pickables: PickableTarget[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverCheck = 0;
  private spatialAnchors: Anchor3DLabelSpec[] = [];
  private lastLabelProjectTime = 0;
  private scratchProjVec = new THREE.Vector3();

  private cameraTween: CameraTween | null = null;
  private clock = new THREE.Clock();
  private animFrameId = 0;
  private resizeObserver: ResizeObserver;
  private isDisposed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(320, container.clientWidth || window.innerWidth);
    const height = Math.max(240, container.clientHeight || window.innerHeight);

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.4, 1500);
    this.camera.position.set(0, 12, 78);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 0.9;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 550;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.85;

    // Studio + Sci-Fi Rim Lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
    keyLight.position.set(45, 65, 58);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    fillLight.position.set(-55, -20, 40);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xa855f7, 0.9);
    rimLight.position.set(0, 45, -68);
    this.scene.add(rimLight);

    // Custom GLSL Nebula Backdrop & Bio-Particles
    this.nebula = createNebulaBackdrop();
    this.scene.add(this.nebula.mesh);

    this.particles = createBioParticleField(260, 110);
    this.scene.add(this.particles.points);

    // Scene Hierarchy Groups
    this.scene.add(this.rootMolecularGroup);
    this.scene.add(this.superposeGroup);
    this.scene.add(this.surfaceGroup);
    this.scene.add(this.interactionGroup);
    this.scene.add(this.variantGroup);
    this.scene.add(this.measurementGroup);

    // Glowing 3D residue selection beacon
    const markerGeo = new THREE.SphereGeometry(0.95, 20, 20);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.selectionMarker = new THREE.Mesh(markerGeo, markerMat);
    this.selectionMarker.visible = false;
    this.scene.add(this.selectionMarker);

    // Post-Processing Composer with selective HDR UnrealBloom
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.34, 0.55, 0.72);
    this.composer.addPass(this.bloomPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);

    // Bind pointer events
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointerleave', this.handlePointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  public setStructure(model: StructureModel, options: { fitCamera?: boolean } = { fitCamera: true }): void {
    this.model = model;
    this.selectionMarker.visible = false;
    this.particles.points.position.set(model.center.x, model.center.y, model.center.z);

    this.updateMoodForContext();
    this.rebuildPrimaryGeometry();
    this.rebuildSurfaceGeometry();
    this.rebuildInteractionsGeometry();

    if (options.fitCamera ?? true) {
      this.resetCamera(true);
    }
  }

  public setSuperposedModel(alignedModel: StructureModel | null): void {
    this.superposedModel = alignedModel;
    this.disposeGroup(this.superposeGroup);
    this.ghostRibbonUniforms = null;

    if (alignedModel) {
      const { geometry } = buildCartoonRibbonGeometry(alignedModel, 'plddt', false);
      const { material, uniforms } = createEnhancedRibbonMaterial({
        isGhostSuperposition: true,
        opacity: 0.44,
        transparent: true,
      });
      this.ghostRibbonUniforms = uniforms;
      const mesh = new THREE.Mesh(geometry, material);
      this.superposeGroup.add(mesh);
    }
    this.updateMoodForContext();
  }

  public setRepresentation(rep: RenderRepresentation): void {
    if (this.representation === rep) return;
    this.representation = rep;
    this.rebuildPrimaryGeometry();
  }

  public setColorScheme(scheme: ColorScheme): void {
    if (this.colorScheme === scheme) return;
    this.colorScheme = scheme;
    this.updateMoodForContext();
    this.rebuildPrimaryGeometry();
  }

  public setSurfaceMode(mode: SurfaceMode): void {
    if (this.surfaceMode === mode) return;
    this.surfaceMode = mode;
    this.rebuildSurfaceGeometry();
  }

  public setShowInteractions(show: boolean): void {
    this.showInteractions = show;
    this.interactionGroup.visible = show;
  }

  public setAutoRotate(enabled: boolean): void {
    this.controls.autoRotate = enabled;
  }

  public setThermalDisorder(enabled: boolean): void {
    this.thermalDisorder = enabled;
    if (this.activeRibbonUniforms) {
      this.activeRibbonUniforms.uThermalDisorder.value = enabled ? 1.0 : 0.0;
    }
  }

  public setSignalWave(enabled: boolean): void {
    this.signalWave = enabled;
    if (this.activeRibbonUniforms) {
      this.activeRibbonUniforms.uSignalWaveActive.value = enabled ? 1.0 : 0.0;
    }
  }

  public setMeasureMode(enabled: boolean): void {
    this.measureMode = enabled;
    this.renderer.domElement.style.cursor = enabled ? 'crosshair' : 'grab';
  }

  public setVariantMarkers(positions: Vec3[]): void {
    this.disposeGroup(this.variantGroup);
    if (positions.length === 0) return;

    const coreGeo = new THREE.SphereGeometry(0.68, 18, 18);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });

    const haloGeo = new THREE.SphereGeometry(1.18, 18, 18);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    for (const pos of positions) {
      const core = new THREE.Mesh(coreGeo.clone(), coreMat.clone());
      core.position.set(pos.x, pos.y, pos.z);
      const halo = new THREE.Mesh(haloGeo.clone(), haloMat.clone());
      halo.position.set(pos.x, pos.y, pos.z);
      this.variantGroup.add(core, halo);
    }
    coreGeo.dispose();
    coreMat.dispose();
    haloGeo.dispose();
    haloMat.dispose();
  }

  public setSpatialAnchors(anchors: Anchor3DLabelSpec[]): void {
    this.spatialAnchors = anchors;
    this.projectSpatialLabels(true);
  }

  public setMeasurements(measurements: DistanceMeasurement[], pendingPoint: Vec3 | null): void {
    this.disposeGroup(this.measurementGroup);

    const pinMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 });

    if (pendingPoint) {
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 14), pinMat);
      pin.position.set(pendingPoint.x, pendingPoint.y, pendingPoint.z);
      this.measurementGroup.add(pin);
    }

    for (const m of measurements) {
      const pinA = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 14), pinMat.clone());
      pinA.position.set(m.posA.x, m.posA.y, m.posA.z);
      const pinB = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 14), pinMat.clone());
      pinB.position.set(m.posB.x, m.posB.y, m.posB.z);

      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(m.posA.x, m.posA.y, m.posA.z),
        new THREE.Vector3(m.posB.x, m.posB.y, m.posB.z),
      ]);
      const line = new THREE.Line(lineGeo, lineMat.clone());

      this.measurementGroup.add(pinA, pinB, line);
    }
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.quality = preset;
    const dpr = window.devicePixelRatio || 1;
    if (preset === 'ultra') {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.42;
      this.particles.points.visible = true;
    } else if (preset === 'balanced') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.75));
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.3;
      this.particles.points.visible = true;
    } else {
      this.renderer.setPixelRatio(1);
      this.bloomPass.enabled = false;
      this.particles.points.visible = false;
    }
    this.handleResize();
  }

  public highlightResidueRange(range: [number, number] | null, flyTo = false): void {
    this.highlightRange = range;
    if (this.activeRibbonUniforms) {
      if (range) {
        this.activeRibbonUniforms.uHighlightRange.value.set(range[0], range[1]);
        this.activeRibbonUniforms.uHighlightActive.value = 1.0;
      } else {
        this.activeRibbonUniforms.uHighlightActive.value = 0.0;
      }
    }

    if (flyTo && range && this.model) {
      const matching = this.model.residues.filter(
        (r) => r.resSeq >= range[0] && r.resSeq <= range[1],
      );
      if (matching.length > 0) {
        let cx = 0;
        let cy = 0;
        let cz = 0;
        for (const r of matching) {
          cx += r.center.x;
          cy += r.center.y;
          cz += r.center.z;
        }
        cx /= matching.length;
        cy /= matching.length;
        cz /= matching.length;

        let maxR2 = 64;
        for (const r of matching) {
          const d2 = (r.center.x - cx) ** 2 + (r.center.y - cy) ** 2 + (r.center.z - cz) ** 2;
          if (d2 > maxR2) maxR2 = d2;
        }
        const dist = Math.max(22, Math.sqrt(maxR2) * 2.45);
        this.flyToTarget(new THREE.Vector3(cx, cy, cz), dist, 850);
      }
    }
  }

  public flyToResidue(resSeq: number, chainId?: string): void {
    if (!this.model) return;
    const residue =
      this.model.residues.find(
        (r) => r.resSeq === resSeq && (!chainId || r.chainId === chainId),
      ) ?? this.model.residues.find((r) => r.resSeq === resSeq);

    if (!residue) return;

    this.selectionMarker.position.set(residue.center.x, residue.center.y, residue.center.z);
    this.selectionMarker.visible = true;
    this.highlightResidueRange([Math.max(1, residue.resSeq - 2), residue.resSeq + 2], false);
    this.flyToTarget(new THREE.Vector3(residue.center.x, residue.center.y, residue.center.z), 22, 850);
  }

  public flyToLigand(): void {
    if (!this.model) return;
    const primary =
      this.model.ligands.find((l) => l.id === this.model?.primaryLigandId) ?? this.model.ligands[0];

    if (primary) {
      const dist = Math.max(19, primary.radius * 4.2);
      this.flyToTarget(new THREE.Vector3(primary.center.x, primary.center.y, primary.center.z), dist, 900);
      return;
    }

    if (this.model.pocketResidueIndices.length > 0) {
      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (const idx of this.model.pocketResidueIndices) {
        const r = this.model.residues[idx];
        cx += r.center.x;
        cy += r.center.y;
        cz += r.center.z;
      }
      const n = this.model.pocketResidueIndices.length;
      this.flyToTarget(new THREE.Vector3(cx / n, cy / n, cz / n), 26, 900);
    }
  }

  public resetCamera(animate = true, distanceFactor = 1.0): void {
    if (!this.model) return;
    this.highlightResidueRange(null, false);
    this.selectionMarker.visible = false;

    const target = new THREE.Vector3(this.model.center.x, this.model.center.y, this.model.center.z);
    const fovRad = (this.camera.fov * Math.PI) / 180;
    const idealDist = ((this.model.boundingRadius * 1.18) / Math.tan(fovRad / 2)) * distanceFactor;
    const clampedDist = Math.max(20, Math.min(420, idealDist));

    if (!animate) {
      this.controls.target.copy(target);
      this.camera.position.set(target.x + clampedDist * 0.22, target.y + clampedDist * 0.18, target.z + clampedDist);
      this.controls.update();
      return;
    }

    this.flyToTarget(target, clampedDist, 850);
  }

  public captureSnapshotDataUrl(): string {
    if (this.quality === 'performance') {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
    return this.renderer.domElement.toDataURL('image/png');
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.animFrameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);

    this.disposeGroup(this.rootMolecularGroup);
    this.disposeGroup(this.superposeGroup);
    this.disposeGroup(this.surfaceGroup);
    this.disposeGroup(this.interactionGroup);
    this.disposeGroup(this.variantGroup);
    this.disposeGroup(this.measurementGroup);
    this.nebula.dispose();
    this.particles.dispose();
    this.controls.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (dom.parentElement) {
      dom.parentElement.removeChild(dom);
    }
  }

  private flyToTarget(endTarget: THREE.Vector3, distance: number, durationMs = 850): void {
    const currentDir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    if (currentDir.lengthSq() < 1e-3) {
      currentDir.set(0.2, 0.15, 1);
    }
    currentDir.normalize();

    const endPos = endTarget.clone().addScaledVector(currentDir, distance);
    this.cameraTween = {
      startPos: this.camera.position.clone(),
      endPos,
      startTarget: this.controls.target.clone(),
      endTarget: endTarget.clone(),
      startTime: performance.now(),
      durationMs,
    };
  }

  private rebuildPrimaryGeometry(): void {
    this.disposeGroup(this.rootMolecularGroup);
    this.pickables = [];
    this.activeRibbonUniforms = null;

    if (!this.model) return;
    const model = this.model;

    const showRibbon =
      this.representation === 'cartoon' ||
      this.representation === 'backbone_trace' ||
      this.representation === 'pocket_focus';

    if (showRibbon && model.residues.length >= 2) {
      const tubeOnly = this.representation === 'backbone_trace';
      const { geometry, triangleToResidueIndex } = buildCartoonRibbonGeometry(
        model,
        this.colorScheme,
        tubeOnly,
      );
      const { material, uniforms } = createEnhancedRibbonMaterial({
        isGhostSuperposition: false,
      });

      const minSeq = model.residues[0]?.resSeq ?? 1;
      const maxSeq = model.residues[model.residues.length - 1]?.resSeq ?? 300;
      uniforms.uMinResSeq.value = minSeq;
      uniforms.uMaxResSeq.value = maxSeq;
      uniforms.uIsAlphaFold.value = model.source === 'alphafold' ? 1.0 : 0.0;
      uniforms.uThermalDisorder.value = this.thermalDisorder ? 1.0 : 0.0;
      uniforms.uSignalWaveActive.value = this.signalWave ? 1.0 : 0.0;

      if (this.highlightRange) {
        uniforms.uHighlightRange.value.set(this.highlightRange[0], this.highlightRange[1]);
        uniforms.uHighlightActive.value = 1.0;
      }

      this.activeRibbonUniforms = uniforms;

      const ribbonMesh = new THREE.Mesh(geometry, material);
      this.rootMolecularGroup.add(ribbonMesh);
      this.pickables.push({
        mesh: ribbonMesh,
        kind: 'ribbon',
        triangleToResidue: triangleToResidueIndex,
      });
    }

    if (this.representation === 'ball_and_stick' || this.representation === 'spacefill') {
      const bundle = buildInstancedAtomsAndBonds({
        model,
        scheme: this.colorScheme,
        mode: this.representation,
      });
      this.rootMolecularGroup.add(bundle.group);
      if (bundle.atomMesh) {
        this.pickables.push({
          mesh: bundle.atomMesh,
          kind: 'atoms',
          instanceToAtom: bundle.instanceToAtomIndex,
        });
      }
    } else if (this.representation === 'pocket_focus') {
      const pocketBundle = buildInstancedAtomsAndBonds({
        model,
        scheme: this.colorScheme,
        mode: 'pocket_sidechains',
      });
      this.rootMolecularGroup.add(pocketBundle.group);
      if (pocketBundle.atomMesh) {
        this.pickables.push({
          mesh: pocketBundle.atomMesh,
          kind: 'atoms',
          instanceToAtom: pocketBundle.instanceToAtomIndex,
        });
      }
    }

    // Always render bound small-molecule drugs & cofactors prominently
    if (model.ligands.length > 0) {
      const ligBundle = buildInstancedAtomsAndBonds({
        model,
        scheme: this.colorScheme,
        mode: 'ligands_only',
      });
      this.rootMolecularGroup.add(ligBundle.group);
      if (ligBundle.atomMesh) {
        this.pickables.push({
          mesh: ligBundle.atomMesh,
          kind: 'atoms',
          instanceToAtom: ligBundle.instanceToAtomIndex,
        });
      }
    }
  }

  private rebuildSurfaceGeometry(): void {
    this.disposeGroup(this.surfaceGroup);
    this.surfaceShaderMaterial = null;

    if (!this.model || this.surfaceMode === 'none') return;

    const geo = buildMolecularSurfaceGeometry(this.model, this.surfaceMode);
    if (!geo.getAttribute('position') || geo.getAttribute('position').count === 0) {
      geo.dispose();
      return;
    }

    const mat = createHolographicSurfaceMaterial(this.surfaceMode === 'pocket_hologram');
    this.surfaceShaderMaterial = mat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 4;
    this.surfaceGroup.add(mesh);
  }

  private rebuildInteractionsGeometry(): void {
    this.disposeGroup(this.interactionGroup);
    this.interactionShaderMaterial = null;

    if (!this.model || this.model.interactions.length === 0) return;

    const { mesh, material } = buildInteractionBeamsMesh(this.model.interactions);
    this.interactionShaderMaterial = material;
    if (mesh) {
      this.interactionGroup.add(mesh);
    }
    this.interactionGroup.visible = this.showInteractions;
  }

  private updateMoodForContext(): void {
    if (this.superposedModel) {
      this.nebula.setMoodColors(0x8b5cf6, 0x06b6d4); // Violet-Cyan Kabsch superposition cosmos
    } else if (this.colorScheme === 'plddt' || this.model?.source === 'alphafold') {
      this.nebula.setMoodColors(0x1d63ed, 0x38bdf8); // DeepMind Sapphire cosmos
    } else if (this.colorScheme === 'pocket_spotlight') {
      this.nebula.setMoodColors(0x10b981, 0xf59e0b); // Emerald-Amber drug discovery pocket cosmos
    } else {
      this.nebula.setMoodColors(0x0ea5e9, 0x6366f1); // Cyan-Indigo structural cosmos
    }
  }

  private raycastAtClientPoint(clientX: number, clientY: number): HoverInspection | null {
    if (!this.model || this.pickables.length === 0) return null;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    let closestDist = Number.POSITIVE_INFINITY;
    let bestHit: HoverInspection | null = null;

    for (const target of this.pickables) {
      const hits = this.raycaster.intersectObject(target.mesh, false);
      if (hits.length === 0) continue;
      const hit = hits[0];
      if (hit.distance >= closestDist) continue;

      if (target.kind === 'atoms' && hit.instanceId !== undefined && target.instanceToAtom) {
        const atomIdx = target.instanceToAtom[hit.instanceId];
        const atom = this.model.atoms[atomIdx];
        if (!atom) continue;

        closestDist = hit.distance;
        if (atom.residueIndex >= 0) {
          const res = this.model.residues[atom.residueIndex];
          bestHit = {
            residueIndex: res.index,
            chainId: res.chainId,
            resName: res.resName,
            resSeq: res.resSeq,
            singleLetter: res.singleLetter,
            plddt: res.plddt,
            secondaryStructure: res.secondaryStructure,
            isPocket: res.isPocket,
            atomName: atom.name,
            element: atom.element,
            isLigand: false,
            screenX: clientX - rect.left,
            screenY: clientY - rect.top,
          };
        } else {
          bestHit = {
            residueIndex: -1,
            chainId: atom.chainId,
            resName: atom.resName,
            resSeq: atom.resSeq,
            singleLetter: '★',
            plddt: atom.bFactor,
            secondaryStructure: 'ligand',
            isPocket: true,
            atomName: atom.name,
            element: atom.element,
            isLigand: true,
            screenX: clientX - rect.left,
            screenY: clientY - rect.top,
          };
        }
      } else if (target.kind === 'ribbon' && hit.faceIndex != null && target.triangleToResidue) {
        const rIdx = target.triangleToResidue[hit.faceIndex];
        const res = this.model.residues[rIdx];
        if (!res) continue;

        closestDist = hit.distance;
        bestHit = {
          residueIndex: res.index,
          chainId: res.chainId,
          resName: res.resName,
          resSeq: res.resSeq,
          singleLetter: res.singleLetter,
          plddt: res.plddt,
          secondaryStructure: res.secondaryStructure,
          isPocket: res.isPocket,
          isLigand: false,
          screenX: clientX - rect.left,
          screenY: clientY - rect.top,
        };
      }
    }

    return bestHit;
  }

  private handlePointerMove = (ev: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverCheck < 32) return; // ~30 Hz raycast budget
    this.lastHoverCheck = now;

    const hit = this.raycastAtClientPoint(ev.clientX, ev.clientY);
    if (!this.measureMode) {
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    }
    this.callbacks.onHover?.(hit);
  };

  private handlePointerDown = (ev: PointerEvent): void => {
    this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
  };

  private handlePointerUp = (ev: PointerEvent): void => {
    const dx = ev.clientX - this.pointerDownPos.x;
    const dy = ev.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 25) return; // Ignore orbit drags > 5px

    if (!this.model) return;
    const hit = this.raycastAtClientPoint(ev.clientX, ev.clientY);
    if (!hit) return;

    if (this.measureMode) {
      let position: Vec3;
      let label: string;

      if (hit.isLigand) {
        const atom = this.model.atoms.find(
          (a) => a.isHet && a.resName === hit.resName && a.name === hit.atomName && a.resSeq === hit.resSeq,
        );
        position = atom ? { x: atom.x, y: atom.y, z: atom.z } : this.model.center;
        label = `${hit.resName}:${hit.atomName ?? 'LIG'}`;
      } else {
        const res = this.model.residues[hit.residueIndex];
        position = res ? res.center : this.model.center;
        label = `${hit.resName} ${hit.resSeq}${hit.atomName ? ` (${hit.atomName})` : ''}`;
      }

      this.callbacks.onMeasurePick?.({ label, position });
      return;
    }

    if (hit.isLigand) {
      this.flyToLigand();
    } else if (hit.residueIndex >= 0) {
      const res = this.model.residues[hit.residueIndex];
      this.selectionMarker.position.set(res.center.x, res.center.y, res.center.z);
      this.selectionMarker.visible = true;
      this.callbacks.onSelectResidue?.(res.index, res.resSeq);
    }
  };

  private handlePointerLeave = (): void => {
    this.callbacks.onHover?.(null);
  };

  private handleResize(): void {
    if (this.isDisposed) return;
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
    this.projectSpatialLabels(true);
  }

  private projectSpatialLabels(force: boolean): void {
    if (!this.callbacks.onProjectLabels) return;
    if (this.spatialAnchors.length === 0) {
      if (force) this.callbacks.onProjectLabels([]);
      return;
    }

    const now = performance.now();
    if (!force && now - this.lastLabelProjectTime < 36) return;
    this.lastLabelProjectTime = now;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    const projected: Projected3DLabel[] = this.spatialAnchors.map((anchor) => {
      this.scratchProjVec.set(anchor.position.x, anchor.position.y, anchor.position.z);
      this.scratchProjVec.project(this.camera);

      const inFront = this.scratchProjVec.z >= -1 && this.scratchProjVec.z <= 1;
      const sx = (this.scratchProjVec.x * 0.5 + 0.5) * width;
      const sy = (-this.scratchProjVec.y * 0.5 + 0.5) * height;
      const onScreen = inFront && sx >= 16 && sx <= width - 16 && sy >= 56 && sy <= height - 56;

      return {
        ...anchor,
        screenX: Math.round(sx),
        screenY: Math.round(sy),
        visible: onScreen,
      };
    });

    this.callbacks.onProjectLabels(projected);
  }

  private disposeGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
    }
  }

  private animate = (): void => {
    if (this.isDisposed) return;
    this.animFrameId = requestAnimationFrame(this.animate);

    const elapsed = this.clock.getElapsedTime();

    // Update choreographed camera flight
    if (this.cameraTween) {
      const tRaw = (performance.now() - this.cameraTween.startTime) / this.cameraTween.durationMs;
      if (tRaw >= 1) {
        this.camera.position.copy(this.cameraTween.endPos);
        this.controls.target.copy(this.cameraTween.endTarget);
        this.cameraTween = null;
      } else {
        // Smooth cubic ease-in-out
        const t = tRaw < 0.5 ? 4 * tRaw * tRaw * tRaw : 1 - Math.pow(-2 * tRaw + 2, 3) / 2;
        this.camera.position.lerpVectors(this.cameraTween.startPos, this.cameraTween.endPos, t);
        this.controls.target.lerpVectors(this.cameraTween.startTarget, this.cameraTween.endTarget, t);
      }
    }

    this.controls.update();

    // Update GLSL shader uniforms
    const canvas = this.renderer.domElement;
    this.nebula.update(elapsed, canvas.width, canvas.height);
    this.particles.material.uniforms.uTime.value = elapsed;

    if (this.activeRibbonUniforms) {
      this.activeRibbonUniforms.uTime.value = elapsed;
    }
    if (this.ghostRibbonUniforms) {
      this.ghostRibbonUniforms.uTime.value = elapsed;
    }
    if (this.surfaceShaderMaterial) {
      this.surfaceShaderMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.interactionShaderMaterial) {
      this.interactionShaderMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.selectionMarker.visible) {
      const pulse = 1.0 + 0.18 * Math.sin(elapsed * 4.2);
      this.selectionMarker.scale.setScalar(pulse);
    }
    if (this.variantGroup.children.length > 0) {
      const vPulse = 1.0 + 0.14 * Math.sin(elapsed * 3.4);
      for (let i = 1; i < this.variantGroup.children.length; i += 2) {
        this.variantGroup.children[i].scale.setScalar(vPulse);
      }
    }

    this.projectSpatialLabels(false);

    if (this.quality === 'performance') {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  };
}
