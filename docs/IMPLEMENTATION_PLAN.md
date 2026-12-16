# AlphaFold Odyssey — Implementation Plan

> **AlphaFold Odyssey — Cinematic 3D Molecular & Drug-Discovery Universe**
> *Three.js · Custom GLSL Shaders · AlphaFold DB · RCSB PDB · UniProt · ChEMBL · Gemini AI*

---

## 1. Vision & Product Architecture

**AlphaFold Odyssey** transforms structural biology and computational drug discovery into an interactive, real-time 3D molecular universe in the browser. It bridges **predicted structures** (AlphaFold Protein Structure Database), **experimental crystal/cryo-EM complexes** (RCSB PDB), **functional proteome annotations** (UniProtKB), **medicinal chemistry & bioactivity landscapes** (ChEMBL), and **executable structural reasoning** (Google Gemini AI).

```mermaid
flowchart TD
    subgraph Sources["Live Scientific Data & AI Layer"]
        AF["AlphaFold DB API\n(mmCIF/PDB + PAE Matrix + pLDDT)"]
        PDB["RCSB PDB API\n(Co-Crystal Coordinates + Metadata)"]
        UNI["UniProtKB REST API\n(Cross-Refs, Domains, Active Sites)"]
        CHEM["ChEMBL REST API\n(Drugs, Mechanisms, IC50/Ki, Ro5)"]
        GEM["Gemini AI Copilot\n(Streaming Reasoning + 3D Scene Actions)"]
    end

    subgraph Core["Structural & Cheminformatics Core (TypeScript)"]
        PARSE["PDB & mmCIF Parser\n+ Secondary Structure Inference"]
        POCKET["Binding Pocket & Non-Covalent\nInteraction Detector (H-Bond, Hydrophobic, Salt/Pi)"]
        KABSCH["Kabsch SVD 3D Aligner\n(AlphaFold vs. Holo PDB RMSD)"]
        PAE["PAE Sliding-Window\nRigid Domain & Disorder Analyzer"]
    end

    subgraph Engine["Three.js + Custom GLSL Molecular Universe"]
        RIBBON["Spline Cartoon Ribbons\n+ Thermal Disorder GLSL Vertex Motion"]
        ATOMS["GPU InstancedMesh Atoms & Bonds\n(50k+ Instances @ 60 FPS)"]
        SURF["Marching-Cubes Gaussian Surface\n+ Holographic Fresnel Pocket GLSL"]
        BEAMS["Animated Photon Interaction Beams\n(Custom Dash/Pulse GLSL)"]
        COSMOS["Procedural Bio-Nebula Backdrop\n+ Bokeh Particle Field + UnrealBloom"]
    end

    subgraph HUD["Cinematic Scientific HUD (React 19 + Zustand)"]
        OMNI["Universal Search Omnibox\n+ 6 Flagship Odyssey Missions + File Drop"]
        SEQ["Interactive 1D Sequence Track\n(pLDDT / SS / Pocket Proximity)"]
        PAEUI["2D Interactive PAE Heatmap\n(Click Domain -> 3D Highlight)"]
        DRUG["ChEMBL Drug & SAR Deck\n(Potency Bars + 6-Axis Lipinski Radar)"]
        TOUR["Choreographed Odyssey Story Tours\n+ 3D Distance Laser Ruler"]
    end

    AF --> PARSE
    AF --> PAE
    PDB --> PARSE
    UNI --> OMNI
    CHEM --> DRUG
    PARSE --> POCKET
    PARSE --> KABSCH
    POCKET --> Engine
    KABSCH --> Engine
    PAE --> PAEUI
    Engine <--> HUD
    GEM <--> HUD
    GEM --> Engine
```

---

## 2. Technology Stack & Directory Structure

- **Framework & Build**: Vite 6, React 19, TypeScript 5 (strict), Tailwind CSS v4 (`@tailwindcss/vite`)
- **3D Rendering & Post-Processing**: `three` (WebGL2), `OrbitControls`, `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`, custom raw & `onBeforeCompile`-injected GLSL shaders
- **State Store**: `zustand` bridging the 60 FPS imperative 3D engine and reactive React HUD panels
- **AI Engine**: Streaming Gemini REST/SSE client (`gemini-2.5-flash` default, user-configurable API key stored locally or via `VITE_GEMINI_API_KEY`) paired with a deterministic **Local Structural Intelligence Engine** so copilot diagnostics and executable 3D scene chips always work out-of-the-box
- **Verification**: `vitest` + `jsdom` unit/integration suite + production TypeScript/Vite build + live browser visual verification

```text
AlphaFold-Odyssey/
├── docs/
│   └── IMPLEMENTATION_PLAN.md          # Repo-synced architectural plan
├── public/
│   └── favicon.svg                     # Custom vector molecular emblem
├── src/
│   ├── types/
│   │   ├── molecular.ts                # Atom, Residue, Chain, Ligand, Interaction, StructureModel
│   │   ├── bioactivity.ts              # ChEMBL Target, DrugMechanism, BioactivityRecord, Ro5Metrics
│   │   └── odyssey.ts                  # Mission, TourStep, ColorScheme, RenderStyle, SceneCommand
│   ├── data/
│   │   └── missions.ts                 # 6 curated flagship drug-discovery & structural missions
│   ├── engine/
│   │   ├── parsers/
│   │   │   ├── pdbParser.ts            # Full ATOM/HETATM/HELIX/SHEET/CONECT parser
│   │   │   ├── mmcifParser.ts          # Loop-aware _atom_site & _struct_conf mmCIF parser
│   │   │   └── secondaryStructure.ts   # Backbone dihedral & H-bond secondary structure inference
│   │   ├── analysis/
│   │   │   ├── pocketDetector.ts       # Ligand binding site & non-covalent contact detection
│   │   │   ├── kabsch.ts               # SVD 3D rigid-body superposition & per-residue RMSD
│   │   │   └── marchingCubes.ts        # Scalar Gaussian density grid & isosurface triangulation
│   │   ├── geometry/
│   │   │   ├── ribbonBuilder.ts        # Peptide-plane Hermite/Catmull-Rom ribbon & sheet arrows
│   │   │   ├── instancedAtoms.ts       # GPU-instanced spheres & cylinders for atoms/ligands
│   │   │   └── colorPalettes.ts        # pLDDT, Secondary Structure, Chain, Hydrophobicity, CPK
│   │   ├── shaders/
│   │   │   ├── nebulaBackdrop.ts       # Fullscreen FBM cosmic bio-nebula GLSL shader
│   │   │   ├── holographicSurface.ts   # Fresnel rim-glow + contour scanline pocket surface GLSL
│   │   │   ├── interactionBeam.ts      # Animated photon pulse beams for H-bonds/contacts
│   │   │   ├── particleField.ts        # GPU depth-attenuated ambient molecular dust
│   │   │   └── ribbonEnhancer.ts       # Sequence signal wave & pLDDT thermal disorder vertex shader
│   │   └── MolecularUniverseEngine.ts  # Master Three.js scene, camera fly-to choreographer, raycaster
│   ├── services/
│   │   ├── httpCache.ts                # Resilient fetch wrapper with LRU cache, timeout & retry
│   │   ├── alphafoldClient.ts          # EBI AlphaFold DB prediction, mmCIF/PDB & PAE fetcher
│   │   ├── pdbClient.ts                # RCSB PDB coordinate, entry metadata & search client
│   │   ├── uniprotClient.ts            # UniProtKB gene/protein search, cross-refs & active sites
│   │   ├── chemblClient.ts             # ChEMBL target, approved drugs, IC50/Ki & Lipinski Ro5
│   │   ├── paeAnalyzer.ts              # PAE domain boundary detection & pLDDT disorder diagnostics
│   │   └── geminiCopilot.ts            # Streaming Gemini AI + Local Structural Intelligence + 3D actions
│   ├── store/
│   │   └── useOdysseyStore.ts          # Central Zustand store for structures, modes, tours, AI & analytics
│   ├── components/
│   │   ├── Viewport3D.tsx              # WebGL2 canvas mount, HUD overlays, hover tooltip & ruler pins
│   │   ├── TopCommandBar.tsx           # Brand, Universal Search Omnibox, Mission Picker, Upload, Snapshot
│   │   ├── LeftControlDock.tsx         # Representation, Color Scheme, Shaders, Superposition & Quality
│   │   ├── RightIntelligenceDeck.tsx   # Tabbed Deck: Structure/PAE, ChEMBL Drugs/SAR, Gemini Copilot
│   │   ├── PaeHeatmapCanvas.tsx        # High-DPI interactive 2D PAE matrix with clickable domain boxes
│   │   ├── LipinskiRadarChart.tsx      # 6-axis medicinal chemistry radar + ChEMBL 2D SVG depiction
│   │   ├── SequenceTrackDock.tsx       # Interactive 1D residue ribbon with zoom, hover & click-to-fly
│   │   ├── OdysseyTourBanner.tsx       # Cinematic guided chapter narrator & camera transport controls
│   │   └── ApiKeyModal.tsx             # Gemini API key & attribution modal
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
└── tests/
    ├── parsers.test.ts                 # PDB, mmCIF, secondary structure & pocket interaction tests
    ├── kabsch.test.ts                  # 3D SVD superposition & RMSD mathematical verification
    ├── paeAndBioactivity.test.ts       # PAE domain clustering, pLDDT diagnostics & ChEMBL normalization
    └── copilotActions.test.ts          # Gemini scene-action tag parser & deterministic diagnostics tests
```

---

## 3. Custom GLSL Shaders & 3D Visual Features

1. **Cosmic Bio-Nebula Backdrop (`nebulaBackdrop.ts`)**:
   - Domain-warped fractional Brownian motion (fBm) shader reactive to the active viewing mode (DeepMind sapphire for AlphaFold pLDDT, emerald-gold for ChEMBL pocket docking, violet-cyan for Kabsch superposition).
2. **Polypeptide Signal Pulse & Thermal Disorder Shader (`ribbonEnhancer.ts`)**:
   - Injects custom GLSL vertex/fragment logic via `onBeforeCompile` into PBR protein ribbons:
     - **Sequence Energy Wave**: Travelling luminescence wave (`uPulseCenter`, `uTime`) highlighting inspected domains or tour targets.
     - **pLDDT Thermal Uncertainty Motion**: Optional scientifically grounded vertex oscillation scaled by $(100 - \text{pLDDT}) / 100$ so disordered loops ($\text{pLDDT} < 50$) visibly breathe while high-confidence $\alpha/\beta$ cores ($\text{pLDDT} > 90$) remain crystalline.
3. **Holographic Molecular & Binding-Pocket Surface (`holographicSurface.ts`)**:
   - Marching-cubes Gaussian electron-density surface around either the ligand binding pocket or full protein, shaded with double-sided Fresnel rim luminescence, topographic contour isolines, and pLDDT/hydrophobicity/electrostatic color ramps.
4. **Non-Covalent Interaction Photon Filaments (`interactionBeam.ts`)**:
   - Color-coded animated GLSL beams connecting ligand heavy atoms to pocket sidechains: Cyan for Hydrogen Bonds ($\le 3.5\text{ \AA}$), Amber for Hydrophobic Contacts ($\le 4.2\text{ \AA}$), and Magenta for Salt Bridges / Ionic Contacts ($\le 4.0\text{ \AA}$).
5. **Kabsch 3D Structural Superposition (`kabsch.ts`)**:
   - Aligns an AlphaFold predicted apo structure onto an experimental holo PDB co-crystal structure via $3 \times 3$ cross-covariance Jacobi SVD, reporting aligned $C_\alpha$ count and exact RMSD ($\text{\AA}$) while rendering the superposed comparison live in 3D.

---

## 4. Six Flagship Odyssey Missions

| # | Mission Title | Protein / Gene | UniProt (AlphaFold) | Holo PDB (Ligand) | ChEMBL Target | Scientific Theme |
|---|---|---|---|---|---|---|
| 1 | **Conquering KRAS G12C** | KRAS | `P01116` (189 aa) | `6OIM` (`MOV` · Sotorasib) | `CHEMBL2189121` | Covalent Switch-II cryptic pocket breakthrough |
| 2 | **The Gleevec Revolution** | ABL1 | `P00519` (1130 aa) | `2HYY` (`STI` · Imatinib) | `CHEMBL1862` | DFG-out inactive kinase conformation lock |
| 3 | **Precision Lung Oncology** | EGFR | `P00533` (1210 aa) | `1M17` (`AQ4` · Erlotinib) | `CHEMBL203` | ATP-binding cleft hinge H-bond recognition |
| 4 | **Order vs. Intrinsic Disorder** | TP53 | `P04637` (393 aa) | `1TUP` (DNA + $\text{Zn}^{2+}$) | `CHEMBL4096` | Structured beta-sandwich core vs. disordered tails |
| 5 | **Melanoma Fragment Design** | BRAF | `P15056` (766 aa) | `3OG7` (`032` · Vemurafenib) | `CHEMBL5145` | Oncogenic V600E kinase pocket selectivity |
| 6 | **Cell-Cycle Kinase Engine** | CDK2 | `P24941` (298 aa) | `4KD1` (`1QK` · Dinaciclib) | `CHEMBL301` | Compact bi-lobal kinase fold & nanomolar SAR |

---

## 5. Execution & Repo-Sync Milestones

1. **Milestone 1 — Architecture Plan**: Commit `docs/IMPLEMENTATION_PLAN.md` and push to `origin/main`.
2. **Milestone 2 — Scaffold & Domain Types**: Initialize Vite + React + TypeScript + Three.js + Tailwind v4 + Vitest, core types, and curated missions; commit & push.
3. **Milestone 3 — Structural Parsers, Analysis & 3D GLSL Engine**: Implement PDB/mmCIF parsers, DSSP-lite secondary structure, pocket/interaction detector, Kabsch SVD aligner, Marching-Cubes surface, custom GLSL shaders, and `MolecularUniverseEngine`; commit & push.
4. **Milestone 4 — Scientific APIs & Gemini AI Copilot**: Implement AlphaFold DB, RCSB PDB, UniProt, ChEMBL, PAE analyzer, and Gemini AI / Local Structural Intelligence copilot; commit & push.
5. **Milestone 5 — Cinematic HUD & Guided Odyssey Tours**: Build full interactive UI, 1D sequence dock, 2D PAE canvas, 6-axis Lipinski radar, 3D laser ruler, and choreographed tours; commit & push.
6. **Milestone 6 — Verification, Polish & Documentation**: Run unit/integration tests, production build check, live browser UI & WebGL verification across missions and panels, write comprehensive `README.md` + data attributions, and sync final state to `origin/main`.
