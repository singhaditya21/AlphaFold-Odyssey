import { Check, ExternalLink, KeyRound, ShieldCheck, Trash2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  GEMINI_MODELS,
  getStoredGeminiApiKey,
  getStoredGeminiModel,
  setStoredGeminiApiKey,
  setStoredGeminiModel,
} from '../services/geminiCopilot';
import { useOdysseyStore } from '../store/useOdysseyStore';

export const ApiKeyModal: React.FC = () => {
  const isOpen = useOdysseyStore((s) => s.isApiKeyModalOpen);
  const setOpen = useOdysseyStore((s) => s.setApiKeyModalOpen);

  const [apiKey, setApiKey] = useState('');
  const [modelId, setModelId] = useState('gemini-2.5-flash');
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setApiKey(getStoredGeminiApiKey());
      setModelId(getStoredGeminiModel());
      setSavedToast(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setStoredGeminiApiKey(apiKey);
    setStoredGeminiModel(modelId);
    setSavedToast(true);
    setTimeout(() => {
      setOpen(false);
    }, 500);
  };

  const handleClear = () => {
    setApiKey('');
    setStoredGeminiApiKey('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-panel rounded-2xl w-full max-w-lg p-5 space-y-4 border-cyan-400/30 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-cyan-400" />
            <h2 className="font-display text-base font-bold text-white">
              Gemini AI Copilot & Scientific Data Sources
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Google Gemini API Key</label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy... (stored locally in your browser)"
              className="w-full rounded-xl bg-slate-950/85 border border-slate-700/80 focus:border-cyan-400 px-3 py-2 text-xs font-mono-code text-slate-100 focus:outline-none"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Saved only in local browser storage; never sent to third-party servers.
              </span>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-cyan-400 hover:underline flex items-center gap-0.5 shrink-0"
              >
                Get Key <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Gemini Reasoning Model</label>
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="w-full rounded-xl bg-slate-950/85 border border-slate-700/80 focus:border-cyan-400 px-3 py-2 text-xs text-slate-100 focus:outline-none"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={handleClear}
              className="px-3 py-1.5 rounded-xl text-xs text-rose-300 hover:bg-rose-500/15 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Key
            </button>

            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-400/50 text-cyan-100 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              {savedToast ? 'Saved!' : 'Save Configuration'}
            </button>
          </div>
        </form>

        {/* Scientific Data Attributions & Licensing */}
        <div className="pt-3 border-t border-slate-800/90 space-y-2 text-[11px] text-slate-400">
          <div className="font-mono-code text-[10px] uppercase tracking-wider text-slate-300">
            Scientific Data Sources & Licensing Attribution
          </div>
          <ul className="space-y-1 leading-relaxed">
            <li>
              • <strong className="text-slate-200">AlphaFold Protein Structure Database</strong> (Google DeepMind & EMBL-EBI, CC-BY 4.0) —{' '}
              <a href="https://alphafold.ebi.ac.uk/" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline">
                alphafold.ebi.ac.uk
              </a>
            </li>
            <li>
              • <strong className="text-slate-200">RCSB Protein Data Bank</strong> (Experimental 3D Macromolecular Structures, CC0 1.0) —{' '}
              <a href="https://www.rcsb.org/" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline">
                rcsb.org
              </a>
            </li>
            <li>
              • <strong className="text-slate-200">ChEMBL Database</strong> (EMBL-EBI Medicinal Chemistry & Bioactivity Data, CC-BY-SA 3.0) —{' '}
              <a href="https://www.ebi.ac.uk/chembl/" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline">
                ebi.ac.uk/chembl
              </a>
            </li>
            <li>
              • <strong className="text-slate-200">UniProt Consortium</strong> (Protein Sequence & Functional Annotations, CC-BY 4.0) —{' '}
              <a href="https://www.uniprot.org/" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline">
                uniprot.org
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
