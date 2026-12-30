import React, { useState, useEffect } from 'react';
import { X, Save, Receipt } from 'lucide-react';
import {
  BusinessExpense,
  BusinessExpenseCategory,
  BusinessExpenseInput,
  EXPENSE_CATEGORY_LABELS,
} from '../../../types/business';

interface BusinessExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (input: BusinessExpenseInput) => Promise<void>;
  editingExpense: BusinessExpense | null;
  defaultMonthKey: string;
}

export const BusinessExpenseModal: React.FC<BusinessExpenseModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingExpense,
  defaultMonthKey,
}) => {
  const getDefaultDate = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (today.startsWith(defaultMonthKey)) return today;
    return `${defaultMonthKey}-01`;
  };

  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<BusinessExpenseCategory>('software');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(getDefaultDate());
  const [isRecurring, setIsRecurring] = useState(false);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (editingExpense) {
      setDescription(editingExpense.description);
      setCategory(editingExpense.category);
      setAmount(String(editingExpense.amount));
      setExpenseDate(editingExpense.expense_date);
      setIsRecurring(editingExpense.is_recurring);
      setNotes(editingExpense.notes || '');
    } else {
      setDescription('');
      setCategory('software');
      setAmount('');
      setExpenseDate(getDefaultDate());
      setIsRecurring(false);
      setNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingExpense, defaultMonthKey]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount.replace(',', '.'));
    if (!description.trim()) {
      setFormError('Inserisci una descrizione per la spesa.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setFormError('Inserisci un importo valido.');
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      await onSave({
        description: description.trim(),
        category,
        amount: numericAmount,
        expense_date: expenseDate,
        is_recurring: isRecurring,
        notes: notes.trim() || null,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-white">
                {editingExpense ? 'Modifica Spesa' : 'Registra Spesa'}
              </h3>
              <p className="text-[11px] text-zinc-400">Scalata dal guadagno netto mensile</p>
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
          {formError && (
            <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-semibold">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
              Descrizione *
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Es. Supabase Pro, Meta Ads, Affitto sala..."
              className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Importo (€) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Es. 25.00"
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white font-mono placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Data *
              </label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
              Categoria
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as BusinessExpenseCategory)}
              className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:outline-none focus:border-amber-500"
            >
              {(Object.keys(EXPENSE_CATEGORY_LABELS) as BusinessExpenseCategory[]).map((k) => (
                <option key={k} value={k}>
                  {EXPENSE_CATEGORY_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
              className="w-4 h-4 rounded accent-amber-400"
            />
            <span>Spesa ricorrente mensile</span>
          </label>

          <div>
            <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
              Note (opzionale)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 resize-none"
            />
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
              <span>{isSubmitting ? 'Salvataggio...' : editingExpense ? 'Aggiorna' : 'Salva Spesa'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
