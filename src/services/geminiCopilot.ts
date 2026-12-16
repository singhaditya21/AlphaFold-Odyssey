import type { ChemblTargetProfile, UniprotProfile } from '../types/bioactivity';
import type { PaeData, StructureModel, SuperpositionResult } from '../types/molecular';
import type {
  ColorScheme,
  CopilotActionChip,
  OdysseyMission,
  RenderRepresentation,
  SceneActionCommand,
  SurfaceMode,
} from '../types/odyssey';

const STORAGE_KEY_API = 'alphafold_odyssey_gemini_key';
const STORAGE_KEY_MODEL = 'alphafold_odyssey_gemini_model';

export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Fast & Recommended)' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Deep Structural Reasoning)' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
] as const;

export function getStoredGeminiApiKey(): string {
  try {
    const local = localStorage.getItem(STORAGE_KEY_API)?.trim();
    if (local) return local;
  } catch {
    // ignore storage errors
  }
  const envKey = (import.meta.env?.VITE_GEMINI_API_KEY as string | undefined)?.trim();
  return envKey ?? '';
}

export function setStoredGeminiApiKey(key: string): void {
  try {
    if (key.trim()) {
      localStorage.setItem(STORAGE_KEY_API, key.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY_API);
    }
  } catch {
    // ignore
  }
}

export function getStoredGeminiModel(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_MODEL) || 'gemini-2.5-flash';
  } catch {
    return 'gemini-2.5-flash';
  }
}

export function setStoredGeminiModel(modelId: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_MODEL, modelId);
  } catch {
    // ignore
  }
}

export interface CopilotStructuralContext {
  model: StructureModel | null;
  mission: OdysseyMission | null;
  paeData: PaeData | null;
  chemblProfile: ChemblTargetProfile | null;
  uniprotProfile: UniprotProfile | null;
  superposition: SuperpositionResult | null;
}

const ACTION_TAG_REGEX = /\[\[ACTION:([A-Z_]+)(?::([^:\]]*))?(?::([^\]]*))?\]\]/g;

const VALID_COLORS = new Set<ColorScheme>([
  'plddt',
  'secondary_structure',
  'chain',
  'hydrophobicity',
  'element',
  'bfactor',
  'pocket_spotlight',
  'rmsd_deviation',
]);

const VALID_REPS = new Set<RenderRepresentation>([
  'cartoon',
  'ball_and_stick',
  'spacefill',
  'backbone_trace',
  'pocket_focus',
]);

const VALID_SURFACES = new Set<SurfaceMode>([
  'none',
  'pocket_hologram',
  'full_electrostatic',
  'full_plddt',
]);

/**
 * Parses `[[ACTION:...]]` directives embedded by Gemini into executable 3D scene commands
 * and returns cleaned markdown text plus interactive 3D Pilot chips.
 */
export function extractSceneActionsFromText(rawText: string): {
  cleanText: string;
  actions: CopilotActionChip[];
} {
  const actions: CopilotActionChip[] = [];

  const cleanText = rawText
    .replace(ACTION_TAG_REGEX, (_full, rawKind: string, arg1?: string, arg2?: string) => {
      const kind = rawKind.trim().toUpperCase();
      const param = (arg1 ?? '').trim();
      const customLabel = (arg2 ?? '').trim();

      let cmd: SceneActionCommand | null = null;
      let defaultLabel = '';

      if (kind === 'FLY_RESIDUE') {
        const resSeq = parseInt(param, 10);
        if (!Number.isNaN(resSeq)) {
          cmd = { type: 'fly_to_residue', resSeq };
          defaultLabel = `Fly to Residue ${resSeq}`;
        }
      } else if (kind === 'HIGHLIGHT_RANGE') {
        const parts = param.split(/[-–:]/).map((s) => parseInt(s.trim(), 10));
        if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
          cmd = { type: 'highlight_range', startRes: parts[0], endRes: parts[1] };
          defaultLabel = `Highlight ${parts[0]}–${parts[1]}`;
        }
      } else if (kind === 'FOCUS_LIGAND') {
        cmd = { type: 'focus_ligand' };
        defaultLabel = param || 'Focus Bound Ligand';
      } else if (kind === 'COLOR') {
        const scheme = param as ColorScheme;
        if (VALID_COLORS.has(scheme)) {
          cmd = { type: 'set_color_scheme', scheme };
          defaultLabel = `Color: ${scheme.replace('_', ' ')}`;
        }
      } else if (kind === 'REPRESENTATION') {
        const rep = param as RenderRepresentation;
        if (VALID_REPS.has(rep)) {
          cmd = { type: 'set_representation', representation: rep };
          defaultLabel = `View: ${rep.replace(/_/g, ' ')}`;
        }
      } else if (kind === 'SURFACE') {
        const surf = param as SurfaceMode;
        if (VALID_SURFACES.has(surf)) {
          cmd = { type: 'set_surface_mode', surface: surf };
          defaultLabel = surf === 'none' ? 'Hide Surface' : 'Holographic Surface';
        }
      } else if (kind === 'SUPERPOSE') {
        cmd = { type: 'toggle_superposition' };
        defaultLabel = param || 'Toggle AF vs. PDB Superposition';
      } else if (kind === 'DISORDER') {
        const enabled = param.toLowerCase() !== 'off' && param.toLowerCase() !== 'false';
        cmd = { type: 'toggle_thermal_disorder', enabled };
        defaultLabel = enabled ? 'Enable Thermal Disorder' : 'Stop Thermal Motion';
      } else if (kind === 'RESET_CAMERA') {
        cmd = { type: 'reset_camera' };
        defaultLabel = 'Reset 3D View';
      }

      if (cmd) {
        actions.push({
          label: customLabel || defaultLabel,
          command: cmd,
        });
      }
      return '';
    })
    .trim();

  return { cleanText, actions };
}

function buildSystemInstruction(ctx: CopilotStructuralContext): string {
  const m = ctx.model;
  const topContacts = (m?.interactions ?? [])
    .slice(0, 8)
    .map((ix) => `${ix.type} (${ix.ligandCompId}:${ix.ligandAtomName} <-> ${ix.residueLabel}:${ix.proteinAtomName}, ${ix.distance} Å)`)
    .join('; ');

  const domains = (ctx.paeData?.domains ?? [])
    .map((d) => `${d.label} [mean pLDDT ${d.meanPlddt}, PAE ${d.meanIntraPae} Å]`)
    .join('; ');

  const drugs = (ctx.chemblProfile?.drugsAndMechanisms ?? [])
    .slice(0, 4)
    .map((d) => `${d.moleculeName} (${d.moleculeChemblId}, Phase ${d.maxPhase}, MW ${d.properties.molecularWeight ?? '?'} Da, ${d.mechanismOfAction})`)
    .join('; ');

  const activities = (ctx.chemblProfile?.topBioactivities ?? [])
    .slice(0, 4)
    .map((a) => `${a.moleculeName}: ${a.standardType} = ${a.valueNm} nM (pChEMBL ${a.pchemblValue})`)
    .join('; ');

  return [
    'You are the AlphaFold Odyssey Structural & Drug-Discovery AI Copilot.',
    'Provide concise, scientifically rigorous insights connecting 3D protein architecture, AlphaFold pLDDT/PAE confidence, active-site pocket chemistry, and ChEMBL Structure-Activity Relationships (SAR).',
    'Keep answers crisp (2-4 short paragraphs or bullet points) and cite specific residue numbers, distances (Å), pLDDT values, and nanomolar potencies from the live context below.',
    '',
    'LIVE 3D SCENE CONTEXT:',
    m
      ? `- Loaded Structure: "${m.title}" (${m.source.toUpperCase()}, ID: ${m.id}, UniProt: ${m.uniprotId ?? 'N/A'}, PDB: ${m.pdbId ?? 'N/A'})`
      : '- No structure loaded',
    m
      ? `- Polymer Composition: ${m.residues.length} residues across ${m.chains.length} chain(s); Secondary Structure: ${m.secondaryStructureCounts.helix} helix, ${m.secondaryStructureCounts.sheet} sheet, ${m.secondaryStructureCounts.coil} coil.`
      : '',
    m
      ? `- Confidence / B-Factor Summary: Mean ${m.plddtSummary.meanPlddt}, Very High (>90): ${(m.plddtSummary.veryHighFraction * 100).toFixed(1)}%, Very Low (<50): ${(m.plddtSummary.veryLowFraction * 100).toFixed(1)}%. Assessment: ${m.plddtSummary.conclusion}`
      : '',
    domains ? `- PAE Rigid Domains: ${domains}` : '',
    m && m.ligands.length > 0
      ? `- Bound Ligands: ${m.ligands.map((l) => `${l.compId} (${l.atomIndices.length} heavy atoms)`).join(', ')}; Active Pocket Residues (<5 Å): ${m.pocketResidueIndices.length}`
      : '- Apo structure (no co-crystallized organic ligand currently bound)',
    topContacts ? `- Key Non-Covalent Contacts: ${topContacts}` : '',
    ctx.superposition
      ? `- Active Kabsch 3D Superposition: ${ctx.superposition.alignedResidueCount} aligned Cα atoms, RMSD = ${ctx.superposition.rmsd} Å`
      : '',
    drugs ? `- ChEMBL Clinical Drugs: ${drugs}` : '',
    activities ? `- ChEMBL Potency Benchmarks: ${activities}` : '',
    '',
    'EXECUTABLE 3D SCENE ACTIONS:',
    'At the very end of your response, include 1 to 3 relevant action tags so the user can pilot the 3D camera with one click, using ONLY these exact formats:',
    '[[ACTION:FLY_RESIDUE:<resSeq>:<Button Label>]]',
    '[[ACTION:HIGHLIGHT_RANGE:<start>-<end>:<Button Label>]]',
    '[[ACTION:FOCUS_LIGAND:<Button Label>]]',
    '[[ACTION:COLOR:<plddt|secondary_structure|pocket_spotlight|hydrophobicity>:<Button Label>]]',
    '[[ACTION:SURFACE:<pocket_hologram|full_electrostatic|full_plddt|none>:<Button Label>]]',
    '[[ACTION:SUPERPOSE:<Button Label>]]',
    '[[ACTION:DISORDER:<on|off>:<Button Label>]]',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Deterministic Local Structural Intelligence Engine — analyzes the live 3D molecular geometry,
 * pLDDT confidence, PAE rigid domains, binding-pocket contacts, and ChEMBL bioactivities directly
 * when no Gemini API key is configured (or offline), complete with executable 3D Pilot chips.
 */
export function generateLocalStructuralAnalysis(
  prompt: string,
  ctx: CopilotStructuralContext,
): { content: string; actions: CopilotActionChip[] } {
  const m = ctx.model;
  if (!m) {
    return {
      content: 'Load a protein structure or choose an Odyssey Mission above to begin 3D structural and drug-discovery analysis.',
      actions: [],
    };
  }

  const q = prompt.toLowerCase();
  const actions: CopilotActionChip[] = [];

  // 1. Pocket / Drug / Ligand / Interaction inquiry
  if (q.includes('pocket') || q.includes('ligand') || q.includes('drug') || q.includes('bind') || q.includes('bond') || q.includes('inhibitor')) {
    const primaryLig = m.ligands.find((l) => l.id === m.primaryLigandId) ?? m.ligands[0];
    const hbonds = m.interactions.filter((i) => i.type === 'hydrogen_bond');
    const hydro = m.interactions.filter((i) => i.type === 'hydrophobic' || i.type === 'pi_stacking');

    actions.push({ label: 'Zoom to Binding Pocket', command: { type: 'focus_ligand' } });
    actions.push({
      label: 'Pocket Hologram Surface',
      command: { type: 'set_surface_mode', surface: 'pocket_hologram' },
    });
    actions.push({
      label: 'Pocket Spotlight View',
      command: { type: 'set_representation', representation: 'pocket_focus' },
    });

    if (primaryLig) {
      const topContactsMd = m.interactions
        .slice(0, 5)
        .map((ix) => `- **${ix.residueLabel}** (${ix.proteinAtomName} ↔ ${ix.ligandCompId}:${ix.ligandAtomName}) — **${ix.distance} Å** *${ix.type.replace('_', ' ')}*`)
        .join('\n');

      const leadDrug = ctx.chemblProfile?.drugsAndMechanisms[0];
      const leadAct = ctx.chemblProfile?.topBioactivities[0];

      if (m.interactions[0]) {
        const res = m.residues[m.interactions[0].residueIndex];
        if (res) {
          actions.unshift({
            label: `Fly to ${res.resName} ${res.resSeq}`,
            command: { type: 'fly_to_residue', resSeq: res.resSeq },
          });
        }
      }

      return {
        content: [
          `### Binding Pocket & Ligand Recognition (${primaryLig.compId})`,
          `**${m.title}** cradles ligand **${primaryLig.compId}** (${primaryLig.atomIndices.length} heavy atoms) within a **${m.pocketResidueIndices.length}-residue** binding cavity (< 5.0 Å contact shell), stabilized by **${hbonds.length} polar H-bonds** and **${hydro.length} lipophilic/π contacts**:`,
          topContactsMd || '- Non-covalent steric complementarity across pocket sidechains.',
          leadDrug || leadAct
            ? `\n**ChEMBL Medicinal Chemistry Context:** Lead clinical modulator **${leadDrug?.moleculeName ?? leadAct?.moleculeName}** (${leadDrug?.moleculeChemblId ?? leadAct?.moleculeChemblId}) achieves **${leadAct ? `${leadAct.standardType} = ${leadAct.valueNm} nM (pChEMBL ${leadAct.pchemblValue})` : 'clinical target engagement'}** with MW **${leadDrug?.properties.molecularWeight ?? '—'} Da** and TPSA **${leadDrug?.properties.psa ?? '—'} Å²**.`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
        actions: actions.slice(0, 3),
      };
    }

    return {
      content: [
        `### Apo Cryptic / Catalytic Cleft Estimate`,
        `The currently loaded model (**${m.id}**) is an **apo structure** without a co-crystallized small-molecule ligand. Geometric concavity screening localized a **${m.pocketResidueIndices.length}-residue** candidate pocket cavity.`,
        ctx.mission
          ? `Switch to **Holo PDB ${ctx.mission.pdbId}** or activate **Kabsch Superposition** to inspect how **${ctx.mission.ligandName} (${ctx.mission.ligandCode})** docks into this exact cleft.`
          : 'Enable the Pocket Hologram surface below to inspect the predicted binding topography.',
      ].join('\n\n'),
      actions: [
        { label: 'Pocket Hologram Surface', command: { type: 'set_surface_mode', surface: 'pocket_hologram' } },
        { label: 'Superpose AF & Holo PDB', command: { type: 'toggle_superposition' } },
      ],
    };
  }

  // 2. AlphaFold pLDDT / PAE / Disorder inquiry
  if (q.includes('plddt') || q.includes('confidence') || q.includes('disorder') || q.includes('pae') || q.includes('domain')) {
    const s = m.plddtSummary;
    const doms = ctx.paeData?.domains ?? [];

    actions.push({
      label: 'Color by pLDDT Confidence',
      command: { type: 'set_color_scheme', scheme: 'plddt' },
    });
    actions.push({
      label: 'Toggle Thermal Disorder',
      command: { type: 'toggle_thermal_disorder', enabled: true },
    });
    if (doms[0]) {
      actions.push({
        label: `Highlight ${doms[0].label}`,
        command: {
          type: 'highlight_range',
          startRes: doms[0].startResidue,
          endRes: doms[0].endResidue,
        },
      });
    }

    return {
      content: [
        `### Structural Confidence & Domain Architecture (${m.id})`,
        `- **Global Metric:** **${s.meanPlddt}** (${m.source === 'alphafold' ? 'mean pLDDT' : 'mean crystallographic B-factor Å²'}) across **${m.residues.length} residues**.`,
        `- **Confidence Distribution:** Very High (>90): **${(s.veryHighFraction * 100).toFixed(1)}%** · Confident (70–90): **${(s.confidentFraction * 100).toFixed(1)}%** · Low (50–70): **${(s.lowFraction * 100).toFixed(1)}%** · Very Low (<50): **${(s.veryLowFraction * 100).toFixed(1)}%**.`,
        `- **Assessment:** ${s.conclusion}`,
        doms.length > 0
          ? `- **PAE Rigid Modules:** ${doms.map((d) => `**${d.label}** (intra-PAE ${d.meanIntraPae} Å)`).join(', ')}.`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      actions,
    };
  }

  // 3. Superposition / RMSD / Conformational comparison
  if (q.includes('superpos') || q.includes('rmsd') || q.includes('compare') || q.includes('align')) {
    return {
      content: ctx.superposition
        ? `### Kabsch 3D Structural Superposition\nSmith-Waterman sequence pairing followed by 2-pass Kabsch SVD alignment superposed **${ctx.superposition.alignedResidueCount} equivalent Cα atoms** with a core **RMSD of ${ctx.superposition.rmsd} Å**.\n\nLow-deviation core β-strands/α-helices anchor the catalytic scaffold, whereas localized deviations (> 2.5 Å) highlight ligand-induced induced-fit or activation-loop remodeling.`
        : `### Ready for AlphaFold vs. Experimental PDB Alignment\nActivate **Kabsch 3D Superposition** to align the AlphaFold sequence prediction directly onto the experimental crystal complex via Singular Value Decomposition and measure per-residue Cα RMSD.`,
      actions: [
        { label: 'Toggle AF vs. PDB Superposition', command: { type: 'toggle_superposition' } },
        { label: 'Focus Active Pocket', command: { type: 'focus_ligand' } },
      ],
    };
  }

  // 4. General comprehensive target & SAR briefing
  const keyRes = ctx.mission?.keyResidues[0];
  return {
    content: [
      `### Executive Structural Brief — ${m.title}`,
      `- **Fold Topology:** **${m.residues.length} residues** (${m.chains.length} chain${m.chains.length > 1 ? 's' : ''}) comprising **${m.secondaryStructureCounts.helix}** α-helical, **${m.secondaryStructureCounts.sheet}** β-strand, and **${m.secondaryStructureCounts.coil}** loop residues.`,
      m.ligands.length > 0
        ? `- **Active Complex:** Co-crystallized with **${m.ligands.map((l) => l.compId).join(', ')}**, forming **${m.interactions.length}** high-priority non-covalent interactions across **${m.pocketResidueIndices.length}** binding-pocket residues.`
        : `- **Confidence Profile:** ${m.plddtSummary.conclusion}`,
      ctx.chemblProfile
        ? `- **ChEMBL Drug Landscape (${ctx.chemblProfile.targetChemblId}):** **${ctx.chemblProfile.drugsAndMechanisms.length}** clinical modulators tracked; top potency benchmark reaches **${ctx.chemblProfile.topBioactivities[0]?.valueNm ?? '—'} nM** (pChEMBL **${ctx.chemblProfile.topBioactivities[0]?.pchemblValue ?? '—'}**).`
        : '',
      `*Tip: Add a Gemini API key via the top-right key icon to unlock live open-ended streaming reasoning with Gemini 2.5 Flash.*`,
    ]
      .filter(Boolean)
      .join('\n'),
    actions: [
      ...(keyRes
        ? [{ label: `Fly to ${keyRes.label}`, command: { type: 'fly_to_residue' as const, resSeq: keyRes.resSeq } }]
        : []),
      { label: 'Inspect Pocket Hologram', command: { type: 'set_surface_mode', surface: 'pocket_hologram' } },
      { label: 'Color by Secondary Structure', command: { type: 'set_color_scheme', scheme: 'secondary_structure' } },
    ],
  };
}

/**
 * Builds the Gemini API `contents` payload, attaching an inline PNG base64 part
 * when Multimodal 3D Viewport Vision is active.
 */
export function buildGeminiRequestContents(options: {
  userPrompt: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  visionSnapshotDataUrl?: string | null;
}): Array<{
  role: string;
  parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }>;
}> {
  const historyTurns = options.history.slice(-6).map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));

  const userParts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }> = [];
  const snap = options.visionSnapshotDataUrl?.trim();
  if (snap && snap.startsWith('data:image/png;base64,')) {
    const base64Data = snap.slice('data:image/png;base64,'.length);
    if (base64Data.length > 32) {
      userParts.push({
        inline_data: {
          mime_type: 'image/png',
          data: base64Data,
        },
      });
    }
  }
  userParts.push({ text: options.userPrompt });

  return [
    ...historyTurns,
    {
      role: 'user',
      parts: userParts,
    },
  ];
}

/**
 * Queries Gemini via Server-Sent Events streaming when an API key is available,
 * seamlessly falling back to the Local Structural Intelligence Engine when keyless or offline.
 */
export async function streamCopilotResponse(options: {
  userPrompt: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: CopilotStructuralContext;
  visionSnapshotDataUrl?: string | null;
  onToken: (partialCleanText: string) => void;
}): Promise<{
  finalText: string;
  actions: CopilotActionChip[];
  source: 'gemini' | 'local_intelligence';
}> {
  const apiKey = getStoredGeminiApiKey();
  if (!apiKey) {
    const local = generateLocalStructuralAnalysis(options.userPrompt, options.context);
    const visionNote = options.visionSnapshotDataUrl
      ? '*(3D WebGL frame captured — add a Gemini API key via the top-right key icon to enable multimodal pixel-level Gemini Vision analysis alongside the live structural telemetry below.)*\n\n'
      : '';
    const text = visionNote + local.content;
    options.onToken(text);
    return {
      finalText: text,
      actions: local.actions,
      source: 'local_intelligence',
    };
  }

  const modelId = getStoredGeminiModel();
  const systemInstruction =
    buildSystemInstruction(options.context) +
    (options.visionSnapshotDataUrl
      ? '\nNOTE: The user attached a live PNG snapshot of their current 3D WebGL viewport. Reference visible 3D structural features, colors, surfaces, or pocket orientation from the image alongside the coordinate metrics.'
      : '');

  const contents = buildGeminiRequestContents({
    userPrompt: options.userPrompt,
    history: options.history,
    visionSnapshotDataUrl: options.visionSnapshotDataUrl,
  });

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}` +
    `:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemInstruction }],
        },
        contents,
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 900,
        },
      }),
    });

    if (!response.ok || !response.body) {
      throw new Error(`Gemini API HTTP ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;

        try {
          const parsed = JSON.parse(payload) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string }> };
            }>;
          };
          const chunk = parsed.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
          if (chunk) {
            accumulated += chunk;
            const { cleanText } = extractSceneActionsFromText(accumulated);
            options.onToken(cleanText);
          }
        } catch {
          // ignore partial SSE JSON frame
        }
      }
    }

    if (!accumulated.trim()) {
      throw new Error('Empty streaming response from Gemini');
    }

    const { cleanText, actions } = extractSceneActionsFromText(accumulated);
    return {
      finalText: cleanText,
      actions,
      source: 'gemini',
    };
  } catch (err) {
    const local = generateLocalStructuralAnalysis(options.userPrompt, options.context);
    const fallbackNote =
      err instanceof Error
        ? `*(Gemini API request encountered ${err.message} — answered via Local Structural Intelligence Engine)*\n\n`
        : '';
    const combined = fallbackNote + local.content;
    options.onToken(combined);
    return {
      finalText: combined,
      actions: local.actions,
      source: 'local_intelligence',
    };
  }
}
