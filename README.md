# AlphaFold Odyssey

> **Cinematic 3D Molecular & Drug-Discovery Universe**
> *Three.js · Custom GLSL Shaders · AlphaFold DB · RCSB PDB · UniProtKB · ChEMBL · Gemini AI*

**AlphaFold Odyssey** is an interactive, real-time WebGL2 structural biology and medicinal chemistry platform that unifies **predicted proteome structures** (AlphaFold Protein Structure Database), **experimental co-crystal & cryo-EM complexes** (RCSB PDB), **functional site annotations** (UniProtKB), **clinical drug & nanomolar SAR landscapes** (EMBL-EBI ChEMBL & PubChem), and **executable 3D AI reasoning** (Google Gemini AI).

---

## Key Capabilities

### 1. Custom Three.js + GLSL Molecular Rendering Engine
- **Multi-Representation 3D Geometry**: Extruded peptide-plane Catmull-Rom cartoon ribbons (elliptical $\alpha$-helices, flared directional $\beta$-strand arrowheads, cylindrical loops), `Pocket + Sidechains` atomic focus, GPU-instanced `Ball & Stick`, `Spacefill (vdW)`, and `Backbone Tube`.
- **pLDDT Thermal Uncertainty Vertex Shader (`ribbonEnhancer.ts`)**: Scientifically grounded custom GLSL vertex oscillation scaled by $(100 - \text{pLDDT})$ so intrinsically disordered tails ($\text{pLDDT} < 50$, e.g., TP53 N/C-termini) visibly breathe while high-confidence $\alpha/\beta$ cores ($\text{pLDDT} > 90$) remain crystalline.
- **Holographic Marching-Tetrahedra Surfaces (`marchingCubes.ts`, `holographicSurface.ts`)**: Real-time 3D Gaussian electron-density scalar grid triangulated via Kuhn 6-tetrahedra Marching Tetrahedra with analytical gradient normals ($\nabla\rho$), double-sided Fresnel rim luminescence, and topographic contour isolines (`Pocket Hologram`, `Electrostatic`, and `pLDDT Surface`).
- **Non-Covalent Photon Interaction Filaments (`interactionBeam.ts`)**: Automatic 3D perception and animated GLSL photon beams for Hydrogen Bonds ($\le 3.55\text{ \AA}$), Salt Bridges, $\pi$-Stacking, Metal Coordination, and Hydrophobic Contacts.
- **Cosmic Bio-Nebula & Selective HDR Bloom (`nebulaBackdrop.ts`, `particleField.ts`)**: Domain-warped fBm GLSL backdrop reactive to the active analytical mode paired with Three.js `EffectComposer` + `UnrealBloomPass`.

### 2. Smith-Waterman + Kabsch 3D SVD Structural Superposition
- Aligns full-length **AlphaFold apo predictions** directly onto **experimental holo PDB co-crystal structures** (`kabsch.ts`)—even across mature-peptide vs. precursor residue numbering offsets (such as EGFR `1M17` vs. `P00533`)—using Smith-Waterman local dynamic programming followed by 2-pass outlier-trimmed **Jacobi SVD rigid-body alignment**.
- Reports exact core **RMSD ($\text{\AA}$)**, renders dual overlaid structures (`Solid Holo PDB` + `Cyan Ghost AlphaFold`), and plots an interactive **Per-Residue Conformational Shift ($\Delta C_\alpha$) Sparkline** highlighting induced-fit loop remodeling.

### 3. Live Scientific Data & Medicinal Chemistry Deck
- **AlphaFold pLDDT & Interactive 2D PAE Matrix (`PaeHeatmapCanvas.tsx`, `paeAnalyzer.ts`)**: Live EBI AlphaFold coordinate & Predicted Aligned Error (PAE) fetching with automated sliding-window rigid domain detection—click any domain block on the 2D PAE matrix to spotlight and fly the 3D camera to that domain.
- **ChEMBL Drug Mechanisms & 6-Axis Lipinski Radar (`LipinskiRadarChart.tsx`, `chemblClient.ts`)**: Tracks clinical-phase & FDA-approved modulators, normalizes $IC_{50} / K_i / K_d$ bioactivities to nanomolar ($\text{nM}$) and $\text{pChEMBL} = -\log_{10}(M)$, and plots a 6-axis physicochemical radar (`MW`, `ALogP`, `TPSA`, `HBA`, `HBD`, `RotB`) alongside 2D chemical depictions.
- **Universal Scientific Omnibox & Drag-and-Drop**: Search any gene symbol, protein name, UniProt ID (`P00533`), or 4-character PDB code (`6OIM`), or drag-and-drop local `.pdb` / `.cif` / `.mmcif` coordinate files directly onto the 3D viewport.

### 4. Gemini AI Structural Copilot with Executable 3D Pilot Chips
- Streams context-aware structural & SAR explanations via **Gemini 2.5 Flash / Pro** (using a locally stored browser API key or `VITE_GEMINI_API_KEY`) and automatically falls back to a built-in **Local Structural Intelligence Engine** when keyless or offline.
- Embeds executable `[[ACTION:...]]` 3D scene commands (`Fly to Residue`, `Highlight Domain`, `Pocket Hologram`, `Toggle AF vs. PDB Superposition`) that physically pilot the 3D camera and shaders in real time.

---

## Six Curated Flagship Odyssey Missions

| Mission | Target | AlphaFold (UniProt) | Holo Crystal (PDB) | Bound Ligand | ChEMBL Target |
|---|---|---|---|---|---|
| **Conquering KRAS G12C** | KRAS | `P01116` (189 aa) | `6OIM` | `MOV` (Sotorasib) | `CHEMBL2189121` |
| **The Gleevec Revolution** | ABL1 | `P00519` (1130 aa) | `2HYY` | `STI` (Imatinib) | `CHEMBL1862` |
| **Precision Lung Oncology** | EGFR | `P00533` (1210 aa) | `1M17` | `AQ4` (Erlotinib) | `CHEMBL203` |
| **Guardian of the Genome** | TP53 | `P04637` (393 aa) | `1TUP` | `ZN` ($\text{Zn}^{2+}$ + DNA) | `CHEMBL4096` |
| **Melanoma Fragment Design** | BRAF | `P15056` (766 aa) | `3OG7` | `032` (Vemurafenib) | `CHEMBL5145` |
| **Cell-Cycle Kinase Engine** | CDK2 | `P24941` (298 aa) | `4KD1` | `1QK` (Dinaciclib) | `CHEMBL301` |

Each mission includes a **4-Chapter Guided Odyssey Story Tour** with choreographed camera flights and shader transitions.

---

## Scientist Keyboard Shortcuts

| Key | Action |
|---|---|
| `L` | Fly 3D camera to bound drug / active binding pocket |
| `S` | Toggle Kabsch 3D SVD Superposition (AlphaFold $\leftrightarrow$ Holo PDB) |
| `R` | Reset 3D camera & clear domain spotlight |
| `M` | Toggle 3D Laser Distance Ruler (click any 2 atoms/residues for $\text{\AA}$ distance) |
| `D` | Toggle pLDDT Thermal Disorder GLSL vertex motion |
| `B` | Toggle floating 3D Spatial Callout Labels |
| `Space` | Toggle orbital turntable auto-rotation |
| `?` | Open keyboard shortcuts guide |

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure a default Gemini API key, or add one anytime via the UI key icon
cp .env.example .env

# 3. Start the local development server (http://localhost:5173)
npm run dev

# 4. Run the Vitest unit & integration test suite
npm test

# 5. Build optimized production bundle
npm run build
```

Architectural documentation is maintained in [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md).

---

## Scientific Data Attributions & Licensing

- **AlphaFold Protein Structure Database** — Developed by Google DeepMind and EMBL-EBI ([alphafold.ebi.ac.uk](https://alphafold.ebi.ac.uk/), CC-BY 4.0).
- **RCSB Protein Data Bank** — Experimental 3D macromolecular coordinate archives ([rcsb.org](https://www.rcsb.org/), CC0 1.0).
- **ChEMBL Database & NCBI PubChem** — EMBL-EBI bioactive molecules, mechanisms, and potency assays ([ebi.ac.uk/chembl](https://www.ebi.ac.uk/chembl/), CC-BY-SA 3.0) and PubChem 2D chemical depictions ([pubchem.ncbi.nlm.nih.gov](https://pubchem.ncbi.nlm.nih.gov/)).
- **UniProt Consortium** — Protein sequence and functional site annotations ([uniprot.org](https://www.uniprot.org/), CC-BY 4.0).
