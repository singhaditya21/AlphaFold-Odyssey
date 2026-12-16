# AlphaFold Odyssey

> **Cinematic 3D Molecular & Drug-Discovery Universe**
> *Three.js · Custom GLSL Shaders · AlphaFold DB · RCSB PDB · UniProtKB · ChEMBL · Gemini AI*

[![Live Demo](https://img.shields.io/badge/Live_3D_Universe-Launch_AlphaFold_Odyssey-06b6d4?style=for-the-badge&logo=webgl&logoColor=white)](https://singhaditya21.github.io/AlphaFold-Odyssey/)
[![CI](https://github.com/singhaditya21/AlphaFold-Odyssey/actions/workflows/ci.yml/badge.svg)](https://github.com/singhaditya21/AlphaFold-Odyssey/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/singhaditya21/AlphaFold-Odyssey/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/singhaditya21/AlphaFold-Odyssey/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)](LICENSE)

- **Live Application:** https://singhaditya21.github.io/AlphaFold-Odyssey/
- **Instant Deep-Link Scenes:**
  - [KRAS G12C Kabsch Superposition + ΔCα Shift + Disease Variants](https://singhaditya21.github.io/AlphaFold-Odyssey/?mission=kras-sotorasib&mode=superpose&color=rmsd_deviation&variants=1)
  - [GLP-1 Receptor (Ozempic Target) & Oral Agonist Danuglipron Pocket](https://singhaditya21.github.io/AlphaFold-Odyssey/?mission=glp1r-danuglipron&mode=pdb&rep=pocket_focus&surface=pocket_hologram)
  - [TP53 AlphaFold Order vs. Intrinsic Disorder + 2D PAE](https://singhaditya21.github.io/AlphaFold-Odyssey/?mission=tp53-guardian&mode=alphafold&color=plddt)
  - [Alzheimer’s Acetylcholinesterase & Donepezil 20 Å Aromatic Gorge](https://singhaditya21.github.io/AlphaFold-Odyssey/?mission=ache-donepezil&mode=pdb&rep=pocket_focus&surface=pocket_hologram)

**AlphaFold Odyssey** is an interactive, real-time WebGL2 structural biology and medicinal chemistry platform that unifies **predicted proteome structures** (AlphaFold Protein Structure Database), **experimental co-crystal & cryo-EM complexes** (RCSB PDB), **functional & clinical variant annotations** (UniProtKB / ClinVar), **clinical drug & nanomolar SAR landscapes** (EMBL-EBI ChEMBL & PubChem), and **multimodal executable 3D AI reasoning** (Google Gemini Vision & Copilot).

![KRAS G12C Kabsch 3D Superposition, ΔCα Shift Coloring, Clinical Variants & Gemini Vision](docs/screenshots/kabsch-superposition-variants.png)

![TP53 AlphaFold pLDDT, Intrinsic Disorder Alert, 2D PAE Matrix & 3D Callouts](docs/screenshots/tp53-alphafold-pae.png)

![KRAS G12C Holographic Switch-II Pocket, Sotorasib Contacts & Structural Copilot](docs/screenshots/kras-holographic-pocket.png)

---

## Key Capabilities

### 1. Custom Three.js + GLSL Molecular Rendering Engine
- **Multi-Representation 3D Geometry**: Extruded peptide-plane Catmull-Rom cartoon ribbons (elliptical $\alpha$-helices, flared directional $\beta$-strand arrowheads, cylindrical loops), `Pocket + Sidechains` atomic focus, GPU-instanced `Ball & Stick`, `Spacefill (vdW)`, and `Backbone Tube`.
- **pLDDT Thermal Uncertainty Vertex Shader (`ribbonEnhancer.ts`)**: Scientifically grounded custom GLSL vertex oscillation scaled by $(100 - \text{pLDDT})$ so intrinsically disordered tails ($\text{pLDDT} < 50$, e.g., TP53 N/C-termini) visibly breathe while high-confidence $\alpha/\beta$ cores ($\text{pLDDT} > 90$) remain crystalline.
- **Holographic Marching-Tetrahedra Surfaces (`marchingCubes.ts`, `holographicSurface.ts`)**: Real-time 3D Gaussian electron-density scalar grid triangulated via Kuhn 6-tetrahedra Marching Tetrahedra with analytical gradient normals ($\nabla\rho$), double-sided Fresnel rim luminescence, and topographic contour isolines (`Pocket Hologram`, `Electrostatic`, and `pLDDT Surface`).
- **Non-Covalent Photon Interaction Filaments (`interactionBeam.ts`)**: Automatic 3D perception and animated GLSL photon beams for Hydrogen Bonds ($\le 3.55\text{ \AA}$), Salt Bridges, $\pi$-Stacking, Metal Coordination, and Hydrophobic Contacts.
- **Cosmic Bio-Nebula & Selective HDR Bloom (`nebulaBackdrop.ts`, `particleField.ts`)**: Domain-warped fBm GLSL backdrop reactive to the active analytical mode paired with Three.js `EffectComposer` + `UnrealBloomPass`.

### 2. Smith-Waterman + Kabsch 3D SVD Structural Superposition & ΔCα Heatmap
- Aligns full-length **AlphaFold apo predictions** directly onto **experimental holo PDB co-crystal structures** (`kabsch.ts`)—even across mature-peptide vs. precursor residue numbering offsets (such as EGFR `1M17` vs. `P00533`)—using Smith-Waterman local dynamic programming followed by 2-pass outlier-trimmed **Jacobi SVD rigid-body alignment**.
- Reports exact core **RMSD ($\text{\AA}$)**, renders dual overlaid structures (`Solid Holo PDB` + `Cyan Ghost AlphaFold`), plots an interactive **Per-Residue Conformational Shift ($\Delta C_\alpha$) Sparkline**, and colors the 3D ribbon directly by **$\Delta C_\alpha$ Conformational Shift** (`Sapphire 0 Å` $\to$ `Amber 2 Å` $\to$ `Crimson > 4 Å`) to spotlight induced-fit loop remodeling.

### 3. Live Scientific Data, Clinical Disease Variants & Medicinal Chemistry Deck
- **AlphaFold pLDDT & Interactive 2D PAE Matrix (`PaeHeatmapCanvas.tsx`, `paeAnalyzer.ts`)**: Live EBI AlphaFold coordinate & Predicted Aligned Error (PAE) fetching with automated sliding-window rigid domain detection—click any domain block on the 2D PAE matrix to spotlight and fly the 3D camera to that domain.
- **Clinical Oncology & Drug-Resistance Variant 3D Overlay (`variantResolver.ts`)**: Projects glowing ruby-halo 3D markers and `⚠` callout pins onto oncogenic drivers and clinical TKI-resistance sites (`KRAS G12C/Y96D`, `ABL1 T315I/E255K`, `EGFR L858R/T790M/C797S`, `TP53 R175H/Y220C/R248Q/R273H`, `BRAF V600E`, plus live UniProtKB natural variants).
- **ChEMBL Drug Mechanisms & 6-Axis Lipinski Radar (`LipinskiRadarChart.tsx`, `chemblClient.ts`)**: Tracks clinical-phase & FDA-approved modulators, normalizes $IC_{50} / K_i / K_d$ bioactivities to nanomolar ($\text{nM}$) and $\text{pChEMBL} = -\log_{10}(M)$, and plots a 6-axis physicochemical radar (`MW`, `ALogP`, `TPSA`, `HBA`, `HBD`, `RotB`) alongside 2D chemical depictions.
- **Shareable Deep-Link URLs (`urlStateSync.ts`)**: Every mission, custom PDB/UniProt query, superposition state, representation, color scheme, and variant overlay syncs cleanly to URL parameters (e.g. `?mission=kras-sotorasib&mode=superpose&color=rmsd_deviation&variants=1`) with one-click clipboard sharing.

### 4. Multimodal Gemini Vision & Structural Copilot with Executable 3D Pilot Chips
- Streams context-aware structural & SAR explanations via **Gemini 2.5 Flash / Pro**, optionally attaching a **live 3D WebGL viewport PNG frame (`inline_data`)** for multimodal visual + coordinate reasoning, and falls back to a built-in **Local Structural Intelligence Engine** when keyless or offline.
- Embeds executable `[[ACTION:...]]` 3D scene commands (`Fly to Residue`, `Highlight Domain`, `Pocket Hologram`, `Toggle AF vs. PDB Superposition`) that physically pilot the 3D camera and shaders in real time.

---

## 28-Molecule Universe Atlas Across 7 Biological Domains

Press **`A`** (or open the **Molecular Universe Atlas** in the top bar) to browse 28 curated structural & drug-discovery landmarks across 7 categories—or query **any** of 200M+ AlphaFold / 220k+ RCSB PDB structures live (with auto-generated 4-chapter guided tours for any searched or uploaded protein):

| Category | Curated Complexes (Holo PDB / AlphaFold UniProt · Bound Modulator) |
|---|---|
| **Oncology (5)** | **KRAS G12C** (`6OIM`/`P01116` · Sotorasib) · **EGFR** (`1M17`/`P00533` · Erlotinib) · **BCL-2** (`6O0K`/`P10415` · Venetoclax) · **ESR1** (`3ERT`/`P03372` · Tamoxifen) · **PD-L1** (`5J89`/`Q9NZQ7` · BMS-202) |
| **Kinase Design (4)** | **BCR-ABL1** (`2HYY`/`P00519` · Imatinib) · **BRAF V600E** (`3OG7`/`P15056` · Vemurafenib) · **CDK2** (`4KD1`/`P24941` · Dinaciclib) · **BTK** (`5P9J`/`Q06187` · Ibrutinib) |
| **Metabolic & GLP-1 (4)** | **GLP-1R** (`6X1A`/`P43220` · Danuglipron / Ozempic target) · **HMG-CoA Reductase** (`1HWK`/`P04035` · Atorvastatin) · **DPP-4** (`1X70`/`P27487` · Sitagliptin) · **Human Insulin** (`1ZNI`/`P01308` · $\text{Zn}^{2+}$ Hexamer) |
| **Neuro & GPCRs (4)** | **$\beta_2$-Adrenoceptor** (`2RH1`/`P07550` · Carazolol) · **Acetylcholinesterase** (`4EY7`/`P22303` · Donepezil) · **$\mu$-Opioid GPCR** (`4DKL`/`P35372` · Naloxone pocket) · **MAO-B** (`2V5Z`/`P27338` · Safinamide + FAD) |
| **Cardio & Rare (3)** | **COX-2** (`3LN1`/`P35354` · Celecoxib) · **Factor Xa** (`2P16`/`P00742` · Apixaban) · **CFTR Channel** (`6O2P`/`P13569` · Ivacaftor) |
| **Antivirals & Epigenetics (4)** | **CCR5 HIV-1 Co-Receptor** (`4MBS`/`P51681` · Maraviroc) · **BRD4 Bromodomain** (`3MXF`/`O60885` · (+)-JQ1) · **M. tb InhA** (`4TZK`/`P9WGR1` · 3IN + NAD) · **DHFR** (`1U72`/`P00374` · Methotrexate) |
| **Structural Icons (4)** | **TP53** (`1TUP`/`P04637` · DNA + $\text{Zn}^{2+}$) · **Hemoglobin** (`4HHB`/`P68871` · Heme) · **Green Fluorescent Protein** (`1EMA`/`P42212` · CRO Fluorophore) · **Carbonic Anhydrase II** (`1CIL`/`P00918` · Dorzolamide) |

Each curated and searched structure includes a **4-Chapter Guided Odyssey Story Tour** with choreographed camera flights and shader transitions.

---

## Scientist Keyboard Shortcuts

| Key | Action |
|---|---|
| `A` | Open 28-Molecule Universe Atlas & Live Database Explorer |
| `L` | Fly 3D camera to bound drug / active binding pocket |
| `S` | Toggle Kabsch 3D SVD Superposition (AlphaFold $\leftrightarrow$ Holo PDB) |
| `R` | Reset 3D camera & clear domain spotlight |
| `M` | Toggle 3D Laser Distance Ruler (click any 2 atoms/residues for $\text{\AA}$ distance) |
| `D` | Toggle pLDDT Thermal Disorder GLSL vertex motion |
| `B` | Toggle floating 3D Spatial Callout Labels |
| `V` | Toggle Clinical Oncology & Drug-Resistance Variant 3D Markers |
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

---

## License

Released under the [MIT License](LICENSE).
