import type { AtomRecord, StructureModel, StructureSource } from '../../types/molecular';
import { normalizeElementSymbol } from './aminoAcids';
import { assembleStructureModel } from './modelAssembler';
import type { ParseStructureMetadata } from './pdbParser';
import type { SecondaryStructureSpan } from './secondaryStructure';

/**
 * Tokenizes a single mmCIF data row while respecting single- and double-quoted strings.
 */
function tokenizeCifLine(line: string): string[] {
  const tokens: string[] = [];
  const n = line.length;
  let i = 0;

  while (i < n) {
    while (i < n && (line[i] === ' ' || line[i] === '\t')) i++;
    if (i >= n) break;
    if (line[i] === '#') break;

    const quote = line[i];
    if (quote === "'" || quote === '"') {
      const start = i + 1;
      i++;
      while (i < n) {
        if (line[i] === quote && (i + 1 >= n || line[i + 1] === ' ' || line[i + 1] === '\t')) {
          break;
        }
        i++;
      }
      tokens.push(line.slice(start, i));
      i++;
    } else {
      const start = i;
      while (i < n && line[i] !== ' ' && line[i] !== '\t') i++;
      tokens.push(line.slice(start, i));
    }
  }
  return tokens;
}

export function parseMmcifStructure(text: string, meta: ParseStructureMetadata = {}): StructureModel {
  const lines = text.split(/\r?\n/);
  const atoms: AtomRecord[] = [];
  const secondarySpans: SecondaryStructureSpan[] = [];
  let entryId = '';
  let parsedTitle = '';

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i].trim();

    if (rawLine.startsWith('data_') && !entryId) {
      entryId = rawLine.slice(5).trim();
      i++;
      continue;
    }

    if (rawLine.startsWith('_struct.title')) {
      const rest = rawLine.slice('_struct.title'.length).trim();
      if (rest) {
        parsedTitle = rest.replace(/^['"]|['"]$/g, '');
      } else if (i + 1 < lines.length) {
        parsedTitle = lines[i + 1].trim().replace(/^;|^['"]|['"]$/g, '');
      }
      i++;
      continue;
    }

    if (rawLine === 'loop_') {
      i++;
      const headers: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('_')) {
        headers.push(lines[i].trim());
        i++;
      }

      if (headers.length > 0 && headers[0].startsWith('_atom_site.')) {
        const colIdx = (name: string) => headers.indexOf(`_atom_site.${name}`);
        const idxGroup = colIdx('group_PDB');
        const idxId = colIdx('id');
        const idxSymbol = colIdx('type_symbol');
        const idxAtomId = colIdx('auth_atom_id') >= 0 ? colIdx('auth_atom_id') : colIdx('label_atom_id');
        const idxAlt = colIdx('label_alt_id');
        const idxCompId = colIdx('auth_comp_id') >= 0 ? colIdx('auth_comp_id') : colIdx('label_comp_id');
        const idxAsymId = colIdx('auth_asym_id') >= 0 ? colIdx('auth_asym_id') : colIdx('label_asym_id');
        const idxSeqId = colIdx('auth_seq_id') >= 0 ? colIdx('auth_seq_id') : colIdx('label_seq_id');
        const idxInsCode = colIdx('pdbx_PDB_ins_code');
        const idxX = colIdx('Cartn_x');
        const idxY = colIdx('Cartn_y');
        const idxZ = colIdx('Cartn_z');
        const idxOcc = colIdx('occupancy');
        const idxB = colIdx('B_iso_or_equiv');
        const idxModel = colIdx('pdbx_PDB_model_num');

        let firstModel: string | null = null;

        while (i < lines.length) {
          const rowLine = lines[i].trim();
          if (!rowLine || rowLine.startsWith('#') || rowLine === 'loop_' || rowLine.startsWith('_')) {
            break;
          }
          if (rowLine.startsWith(';')) {
            i++;
            continue;
          }

          const cols = tokenizeCifLine(rowLine);
          i++;
          if (cols.length < headers.length) continue;

          if (idxModel >= 0) {
            const mVal = cols[idxModel];
            if (firstModel === null) firstModel = mVal;
            else if (mVal !== firstModel) continue;
          }

          if (idxAlt >= 0) {
            const alt = cols[idxAlt];
            if (alt !== '.' && alt !== '?' && alt !== 'A' && alt !== '1') continue;
          }

          const group = idxGroup >= 0 ? cols[idxGroup] : 'ATOM';
          const x = parseFloat(cols[idxX]);
          const y = parseFloat(cols[idxY]);
          const z = parseFloat(cols[idxZ]);
          if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) continue;

          const name = idxAtomId >= 0 ? cols[idxAtomId] : 'CA';
          const rawElem = idxSymbol >= 0 ? cols[idxSymbol] : '';
          const resName = idxCompId >= 0 ? cols[idxCompId] : 'UNK';
          const chainId = idxAsymId >= 0 && cols[idxAsymId] !== '.' ? cols[idxAsymId] : 'A';
          const seqRaw = idxSeqId >= 0 ? parseInt(cols[idxSeqId], 10) : 1;
          const resSeq = Number.isNaN(seqRaw) ? 1 : seqRaw;
          const insRaw = idxInsCode >= 0 ? cols[idxInsCode] : '';
          const iCode = insRaw === '.' || insRaw === '?' ? '' : insRaw;

          atoms.push({
            serial: (idxId >= 0 ? parseInt(cols[idxId], 10) : 0) || atoms.length + 1,
            name,
            element: normalizeElementSymbol(rawElem, name),
            resName,
            chainId,
            resSeq,
            iCode,
            x,
            y,
            z,
            occupancy: idxOcc >= 0 ? parseFloat(cols[idxOcc]) || 1.0 : 1.0,
            bFactor: idxB >= 0 ? parseFloat(cols[idxB]) || 0.0 : 0.0,
            isHet: group === 'HETATM',
            residueIndex: -1,
          });
        }
        continue;
      }

      if (headers.length > 0 && headers[0].startsWith('_struct_conf.')) {
        const colIdx = (name: string) => headers.indexOf(`_struct_conf.${name}`);
        const idxType = colIdx('conf_type_id');
        const idxChain =
          colIdx('beg_auth_asym_id') >= 0 ? colIdx('beg_auth_asym_id') : colIdx('beg_label_asym_id');
        const idxStart =
          colIdx('beg_auth_seq_id') >= 0 ? colIdx('beg_auth_seq_id') : colIdx('beg_label_seq_id');
        const idxEnd =
          colIdx('end_auth_seq_id') >= 0 ? colIdx('end_auth_seq_id') : colIdx('end_label_seq_id');

        while (i < lines.length) {
          const rowLine = lines[i].trim();
          if (!rowLine || rowLine.startsWith('#') || rowLine === 'loop_' || rowLine.startsWith('_')) {
            break;
          }
          const cols = tokenizeCifLine(rowLine);
          i++;
          if (cols.length < headers.length) continue;

          const confType = idxType >= 0 ? cols[idxType].toUpperCase() : 'HELX_P';
          if (confType.includes('HELX')) {
            const start = parseInt(cols[idxStart], 10);
            const end = parseInt(cols[idxEnd], 10);
            if (!Number.isNaN(start) && !Number.isNaN(end)) {
              secondarySpans.push({
                chainId: idxChain >= 0 ? cols[idxChain] : 'A',
                startResSeq: start,
                endResSeq: end,
                type: 'helix',
              });
            }
          }
        }
        continue;
      }

      if (headers.length > 0 && headers[0].startsWith('_struct_sheet_range.')) {
        const colIdx = (name: string) => headers.indexOf(`_struct_sheet_range.${name}`);
        const idxChain =
          colIdx('beg_auth_asym_id') >= 0 ? colIdx('beg_auth_asym_id') : colIdx('beg_label_asym_id');
        const idxStart =
          colIdx('beg_auth_seq_id') >= 0 ? colIdx('beg_auth_seq_id') : colIdx('beg_label_seq_id');
        const idxEnd =
          colIdx('end_auth_seq_id') >= 0 ? colIdx('end_auth_seq_id') : colIdx('end_label_seq_id');

        while (i < lines.length) {
          const rowLine = lines[i].trim();
          if (!rowLine || rowLine.startsWith('#') || rowLine === 'loop_' || rowLine.startsWith('_')) {
            break;
          }
          const cols = tokenizeCifLine(rowLine);
          i++;
          if (cols.length < headers.length) continue;
          const start = parseInt(cols[idxStart], 10);
          const end = parseInt(cols[idxEnd], 10);
          if (!Number.isNaN(start) && !Number.isNaN(end)) {
            secondarySpans.push({
              chainId: idxChain >= 0 ? cols[idxChain] : 'A',
              startResSeq: start,
              endResSeq: end,
              type: 'sheet',
            });
          }
        }
        continue;
      }

      continue;
    }

    i++;
  }

  const isAf =
    meta.source === 'alphafold' ||
    entryId.startsWith('AF-') ||
    text.includes('_ma_qa_metric_local') ||
    text.includes('AlphaFold');
  const source: StructureSource = meta.source ?? (isAf ? 'alphafold' : 'pdb');

  return assembleStructureModel({
    id: meta.id ?? (entryId || 'MMCIF'),
    title: meta.title ?? (parsedTitle || entryId || 'mmCIF Biomolecular Model'),
    subtitle: meta.subtitle ?? (source === 'alphafold' ? 'AlphaFold Predicted Model' : 'Experimental mmCIF Structure'),
    source,
    uniprotId: meta.uniprotId,
    pdbId: meta.pdbId,
    geneSymbol: meta.geneSymbol,
    organism: meta.organism,
    experimentalMethod: meta.experimentalMethod,
    resolution: meta.resolution ?? null,
    atoms,
    secondarySpans,
  });
}
