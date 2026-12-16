import type { ChemblTargetProfile } from '../types/bioactivity';
import type { PaeData, StructureModel, SuperpositionResult } from '../types/molecular';

/**
 * Serializes a StructureModel (including Kabsch-aligned superposed structures)
 * into a standards-compliant Brookhaven/RCSB .PDB coordinate file.
 */
export function serializeStructureToPdb(model: StructureModel, headerNote?: string): string {
  const lines: string[] = [];
  const cleanId = (model.pdbId ?? model.uniprotId ?? model.id).slice(0, 4).padEnd(4, ' ');
  lines.push(`HEADER    ALPHAFOLD ODYSSEY EXPORT                16-DEC-26   ${cleanId}`);
  lines.push(`TITLE     ${model.title.slice(0, 70)}`);
  if (headerNote) {
    lines.push(`REMARK   1 ${headerNote}`);
  }

  const fmtCoord = (n: number) => n.toFixed(3).padStart(8, ' ');
  const fmtFloat = (n: number) => n.toFixed(2).padStart(6, ' ');

  for (let i = 0; i < model.atoms.length; i++) {
    const a = model.atoms[i];
    const rec = a.isHet ? 'HETATM' : 'ATOM  ';
    const atomField = a.name.length === 4 ? a.name : ` ${a.name.padEnd(3, ' ')}`;
    const chain = (a.chainId || 'A').slice(0, 1);
    const resSeq = String(Math.max(-999, Math.min(9999, a.resSeq))).padStart(4, ' ');
    const iCode = (a.iCode || ' ').slice(0, 1);

    lines.push(
      `${rec}${String(i + 1).padStart(5, ' ')} ${atomField} ${a.resName.padStart(3, ' ').slice(0, 3)} ${chain}` +
        `${resSeq}${iCode}   ` +
        `${fmtCoord(a.x)}${fmtCoord(a.y)}${fmtCoord(a.z)}${fmtFloat(a.occupancy)}${fmtFloat(a.bFactor)}          ` +
        `${a.element.padStart(2, ' ').slice(0, 2)}`,
    );
  }

  lines.push('END');
  return lines.join('\n');
}

/**
 * Generates a structured scientific Markdown report covering fold telemetry,
 * AlphaFold pLDDT/PAE domains, binding-pocket interactions, Kabsch RMSD, and ChEMBL SAR.
 */
export function buildScientificMarkdownReport(params: {
  model: StructureModel;
  paeData: PaeData | null;
  chemblProfile: ChemblTargetProfile | null;
  superposition: SuperpositionResult | null;
}): string {
  const { model, paeData, chemblProfile, superposition } = params;
  const sections: string[] = [];

  sections.push(`# AlphaFold Odyssey — Structural & Drug-Discovery Brief`);
  sections.push(`- **Structure:** ${model.title} (\`${model.id}\`, source: \`${model.source}\`)`);
  sections.push(
    `- **Composition:** ${model.residues.length} residues · ${model.chains.length} chain(s) · ${model.atoms.length.toLocaleString()} heavy atoms`,
  );
  sections.push(
    `- **Secondary Structure:** ${model.secondaryStructureCounts.helix} α-helix · ${model.secondaryStructureCounts.sheet} β-sheet · ${model.secondaryStructureCounts.coil} coil`,
  );
  sections.push(`- **Confidence / Order Summary:** ${model.plddtSummary.conclusion}`);

  if (superposition) {
    sections.push(`\n## Kabsch 3D Structural Superposition`);
    sections.push(
      `- **Core RMSD:** **${superposition.rmsd} Å** across **${superposition.alignedResidueCount}** aligned Cα residues`,
    );
  }

  if (paeData && paeData.domains.length > 0) {
    sections.push(`\n## PAE Rigid Domains`);
    for (const d of paeData.domains) {
      sections.push(`- **${d.label}**: mean pLDDT ${d.meanPlddt}, intra-domain PAE ${d.meanIntraPae} Å`);
    }
  }

  if (model.interactions.length > 0) {
    sections.push(`\n## Key Non-Covalent Binding Pocket Contacts (${model.pocketResidueIndices.length} pocket aa)`);
    sections.push(`| Residue | Protein Atom | Ligand Atom | Interaction | Distance (Å) |`);
    sections.push(`|---|---|---|---|---|`);
    for (const ix of model.interactions.slice(0, 15)) {
      sections.push(
        `| ${ix.residueLabel} | ${ix.proteinAtomName} | ${ix.ligandCompId}:${ix.ligandAtomName} | ${ix.type.replace('_', ' ')} | ${ix.distance} |`,
      );
    }
  }

  if (chemblProfile) {
    sections.push(`\n## ChEMBL Medicinal Chemistry & SAR (${chemblProfile.targetChemblId})`);
    for (const d of chemblProfile.drugsAndMechanisms.slice(0, 5)) {
      sections.push(
        `- **${d.moleculeName}** (\`${d.moleculeChemblId}\`, Phase ${d.maxPhase}): ${d.mechanismOfAction} (MW ${d.properties.molecularWeight ?? '—'} Da, ALogP ${d.properties.alogp ?? '—'}, TPSA ${d.properties.psa ?? '—'} Å²)`,
      );
    }
    if (chemblProfile.topBioactivities.length > 0) {
      sections.push(`\n### Potency Benchmarks`);
      for (const a of chemblProfile.topBioactivities.slice(0, 6)) {
        sections.push(
          `- **${a.moleculeName}**: ${a.standardType} = **${a.valueNm} nM** (pChEMBL **${a.pchemblValue}**)`,
        );
      }
    }
  }

  sections.push(
    `\n---\n*Data sources: AlphaFold Protein Structure Database (CC-BY 4.0), RCSB PDB (CC0 1.0), EMBL-EBI ChEMBL (CC-BY-SA 3.0), UniProt Consortium (CC-BY 4.0).*`,
  );
  return sections.join('\n');
}
