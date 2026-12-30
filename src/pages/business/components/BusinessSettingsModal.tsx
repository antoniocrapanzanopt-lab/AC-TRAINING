import React, { useState, useEffect } from 'react';
import { X, Save, SlidersHorizontal } from 'lucide-react';
import { BusinessSettings } from '../../../types/business';
import { computeForfettarioBreakdown, formatCurrencyEUR } from '../../../utils/businessCalculations';

interface BusinessSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: BusinessSettings;
  onSave: (next: Omit<BusinessSettings, 'coach_id' | 'updated_at'>) => Promise<void>;
}

export const BusinessSettingsModal: React.FC<BusinessSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
}) => {
  const [taxRate, setTaxRate] = useState(String(settings.estimated_tax_rate));
  const [coeff, setCoeff] = useState(String(settings.profitability_coeff));
  const [inpsRate, setInpsRate] = useState(String(settings.inps_rate));
  const [posFeeRate, setPosFeeRate] = useState(String(settings.pos_fee_rate));
  const [goal, setGoal] = useState(String(settings.monthly_goal));
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTaxRate(String(settings.estimated_tax_rate));
    setCoeff(String(settings.profitability_coeff));
    setInpsRate(String(settings.inps_rate));
    setPosFeeRate(String(settings.pos_fee_rate));
    setGoal(String(settings.monthly_goal));
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const numTax = Math.min(100, Math.max(0, Number(taxRate.replace(',', '.')) || 0));
  const numCoeff = Math.min(100, Math.max(1, Number(coeff.replace(',', '.')) || 78));
  const numInps = Math.min(100, Math.max(0, Number(inpsRate.replace(',', '.')) || 0));
  const numPosFee = Math.min(20, Math.max(0, Number(posFeeRate.replace(',', '.')) || 0));
  const numGoal = Math.max(0, Number(goal.replace(',', '.')) || 0);

  const previewSettings: BusinessSettings = {
    estimated_tax_rate: numTax,
    profitability_coeff: numCoeff,
    inps_rate: numInps,
    pos_fee_rate: numPosFee,
    monthly_goal: numGoal,
  };
  const exampleGross = 1000;
  const examplePosFee = exampleGross * (numPosFee / 100);
  const exampleBreakdown = computeForfettarioBreakdown(exampleGross, previewSettings);
  const exampleNet = exampleGross - examplePosFee - exampleBreakdown.totalTaxes;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onSave({
        estimated_tax_rate: numTax,
        profitability_coeff: numCoeff,
        inps_rate: numInps,
        pos_fee_rate: numPosFee,
        monthly_goal: numGoal,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-white">Forfettario PT, Commissioni & Obiettivo</h3>
              <p className="text-[11px] text-zinc-400">Calcolo preciso del netto reale in tasca</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Preset rapidi Forfettario */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setCoeff('78');
                setTaxRate('5');
                setInpsRate('26.07');
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                numTax === 5 && numCoeff === 78
                  ? 'bg-amber-400/15 border-amber-400/50 text-amber-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              Forfettario Start-up (5% + INPS)
            </button>
            <button
              type="button"
              onClick={() => {
                setCoeff('78');
                setTaxRate('15');
                setInpsRate('26.07');
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                numTax === 15 && numCoeff === 78
                  ? 'bg-amber-400/15 border-amber-400/50 text-amber-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              Forfettario Ordinario (15% + INPS)
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Obiettivo Mensile (€)
              </label>
              <input
                type="number"
                min="0"
                step="50"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Commissione POS (%)
              </label>
              <input
                type="number"
                min="0"
                max="20"
                step="0.01"
                value={posFeeRate}
                onChange={(e) => setPosFeeRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white font-mono focus:outline-none focus:border-amber-500"
              />
              <p className="text-[10px] text-zinc-500 mt-1">Applicata auto su pagamenti POS</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Coeff. PT (%)
              </label>
              <input
                type="number"
                min="1"
                max="100"
                step="1"
                value={coeff}
                onChange={(e) => setCoeff(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white font-mono focus:outline-none focus:border-amber-500"
              />
              <p className="text-[10px] text-zinc-500 mt-1">78% servizi PT</p>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Imposta Sost. (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white font-mono focus:outline-none focus:border-amber-500"
              />
              <p className="text-[10px] text-zinc-500 mt-1">5% o 15%</p>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                INPS (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={inpsRate}
                onChange={(e) => setInpsRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white font-mono focus:outline-none focus:border-amber-500"
              />
              <p className="text-[10px] text-zinc-500 mt-1">26,07% Gest. Sep.</p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-1.5">
            <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              Simulazione su 1.000,00 € incassati (con POS)
            </p>
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Imponibile forfettario ({numCoeff}%)</span>
              <span className="font-mono text-zinc-200">{formatCurrencyEUR(exampleBreakdown.taxableBase)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>Commissione POS ({numPosFee.toFixed(2).replace('.', ',')}%)</span>
              <span className="font-mono text-red-400">-{formatCurrencyEUR(examplePosFee)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>Imposta sostitutiva ({numTax}% su imponibile)</span>
              <span className="font-mono text-red-400">-{formatCurrencyEUR(exampleBreakdown.substituteTax)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>Contributi INPS ({numInps.toFixed(2).replace('.', ',')}% su imponibile)</span>
              <span className="font-mono text-red-400">-{formatCurrencyEUR(exampleBreakdown.inpsContribution)}</span>
            </div>
            <div className="flex items-center justify-between text-sm font-black text-amber-400 pt-1.5 border-t border-zinc-800">
              <span>Netto reale in tasca (prima delle spese)</span>
              <span className="font-mono">{formatCurrencyEUR(exampleNet)}</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Salvataggio...' : 'Salva'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
