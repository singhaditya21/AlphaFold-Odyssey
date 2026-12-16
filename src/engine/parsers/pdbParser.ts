import type { AtomRecord, StructureModel, StructureSource } from '../../types/molecular';
import { normalizeElementSymbol } from './aminoAcids';
import { assembleStructureModel } from './modelAssembler';
import type { SecondaryStructureSpan } from './secondaryStructure';

export interface ParseStructureMetadata {
  id?: string;
  title?: string;
  subtitle?: string;
  source?: StructureSource;
  uniprotId?: string;
  pdbId?: string;
  geneSymbol?: string;
  organism?: string;
  experimentalMethod?: string;
  resolution?: number | null;
}

export function parsePdbStructure(text: string, meta: ParseStructureMetadata = {}): StructureModel {
  const atoms: AtomRecord[] = [];
  const secondarySpans: SecondaryStructureSpan[] = [];
  const titleParts: string[] = [];
  let headerCode = '';
  let experimentalMethod: string | undefined = meta.experimentalMethod;
  let resolution: number | null | undefined = meta.resolution;

  const lines = text.split(/\r?\n/);
  let insideFirstModel = true;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length < 6) continue;
    const rec = line.slice(0, 6);

    if (rec === 'MODEL ') {
      const modelNum = parseInt(line.slice(10, 14).trim(), 10);
      if (!Number.isNaN(modelNum) && modelNum > 1) {
        insideFirstModel = false;
        break; // Only parse first model for multi-model NMR ensembles
      }
      continue;
    }
    if (!insideFirstModel) break;
    if (rec === 'ENDMDL') break;

    if (rec === 'HEADER') {
      headerCode = line.slice(62, 66).trim();
    } else if (rec === 'TITLE ') {
      titleParts.push(line.slice(10, 80).trim());
    } else if (rec === 'EXPDTA' && !experimentalMethod) {
      experimentalMethod = line.slice(10, 79).trim();
    } else if (rec === 'REMARK' && resolution === undefined && line.slice(7, 10) === '  2') {
      const m = line.match(/RESOLUTION\.\s+([0-9.]+)\s+ANGSTROMS/i);
      if (m) {
        resolution = parseFloat(m[1]);
      }
    } else if (rec === 'HELIX ') {
      const initChain = line.slice(19, 20).trim() || 'A';
      const initSeq = parseInt(line.slice(21, 25).trim(), 10);
      const endSeq = parseInt(line.slice(33, 37).trim(), 10);
      if (!Number.isNaN(initSeq) && !Number.isNaN(endSeq)) {
        secondarySpans.push({
          chainId: initChain,
          startResSeq: initSeq,
          endResSeq: endSeq,
          type: 'helix',
        });
      }
    } else if (rec === 'SHEET ') {
      const initChain = line.slice(21, 22).trim() || 'A';
      const initSeq = parseInt(line.slice(22, 26).trim(), 10);
      const endSeq = parseInt(line.slice(33, 37).trim(), 10);
      if (!Number.isNaN(initSeq) && !Number.isNaN(endSeq)) {
        secondarySpans.push({
          chainId: initChain,
          startResSeq: initSeq,
          endResSeq: endSeq,
          type: 'sheet',
        });
      }
    } else if (rec === 'ATOM  ' || rec === 'HETATM') {
      const altLoc = line.slice(16, 17);
      if (altLoc !== ' ' && altLoc !== 'A' && altLoc !== '1') {
        continue;
      }

      const serial = parseInt(line.slice(6, 11).trim(), 10) || atoms.length + 1;
      const name = line.slice(12, 16).trim();
      const resName = line.slice(17, 20).trim();
      const chainId = line.slice(21, 22).trim() || 'A';
      const resSeq = parseInt(line.slice(22, 26).trim(), 10) || 1;
      const iCode = line.slice(26, 27).trim();
      const x = parseFloat(line.slice(30, 38).trim());
      const y = parseFloat(line.slice(38, 46).trim());
      const z = parseFloat(line.slice(46, 54).trim());

      if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) {
        continue;
      }

      const occupancy = parseFloat(line.slice(54, 60).trim()) || 1.0;
      const bFactor = parseFloat(line.slice(60, 66).trim()) || 0.0;
      const rawElem = line.length >= 78 ? line.slice(76, 78) : '';
      const element = normalizeElementSymbol(rawElem, name);

      atoms.push({
        serial,
        name,
        element,
        resName,
        chainId,
        resSeq,
        iCode,
        x,
        y,
        z,
        occupancy,
        bFactor,
        isHet: rec === 'HETATM',
        residueIndex: -1,
      });
    }
  }

  const parsedTitle = titleParts.join(' ').replace(/\s+/g, ' ').trim();
  const source: StructureSource =
    meta.source ?? (text.includes('ALPHAFOLD') || text.includes('AF-') ? 'alphafold' : 'pdb');

  return assembleStructureModel({
    id: meta.id ?? (headerCode || 'STRUCTURE'),
    title: meta.title ?? (parsedTitle || headerCode || 'Biomolecular Structure'),
    subtitle: meta.subtitle ?? (source === 'alphafold' ? 'AlphaFold Predicted Model' : 'Experimental Structure'),
    source,
    uniprotId: meta.uniprotId,
    pdbId: meta.pdbId ?? (headerCode || undefined),
    geneSymbol: meta.geneSymbol,
    organism: meta.organism,
    experimentalMethod,
    resolution: resolution ?? null,
    atoms,
    secondarySpans,
  });
}
