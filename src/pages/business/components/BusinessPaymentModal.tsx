import React, { useState, useEffect, useMemo, useRef } from 'react';
import { X, Save, Euro, UserCheck, CreditCard } from 'lucide-react';
import { Athlete } from '../../../types';
import { formatCurrencyEUR } from '../../../utils/businessCalculations';
import {
  BusinessPayment,
  BusinessPaymentInput,
  BusinessPaymentMethod,
  BusinessPaymentStatus,
  BusinessPaymentType,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_TYPE_LABELS,
} from '../../../types/business';

interface BusinessPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (input: BusinessPaymentInput) => Promise<void>;
  athletes: Athlete[];
  editingPayment: BusinessPayment | null;
  defaultMonthKey: string;
  posFeeRate: number;
}

export const BusinessPaymentModal: React.FC<BusinessPaymentModalProps> = ({
  isOpen,
  onClose,
  onSave,
  athletes,
  editingPayment,
  defaultMonthKey,
  posFeeRate,
}) => {
  const getDefaultDate = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (today.startsWith(defaultMonthKey)) return today;
    return `${defaultMonthKey}-01`;
  };

  const [athleteId, setAthleteId] = useState<string>('');
  const [clientName, setClientName] = useState<string>('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [amount, setAmount] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(getDefaultDate());
  const [method, setMethod] = useState<BusinessPaymentMethod>('bonifico');
  const [paymentType, setPaymentType] = useState<BusinessPaymentType>('rinnovo');
  const [packageName, setPackageName] = useState<string>('');
  const [status, setStatus] = useState<BusinessPaymentStatus>('incassato');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setShowSuggestions(false);
    if (editingPayment) {
      setAthleteId(editingPayment.athlete_id || '');
      setClientName(editingPayment.client_name);
      setAmount(String(editingPayment.amount));
      setPaymentDate(editingPayment.payment_date);
      setMethod(editingPayment.method);
      setPaymentType(editingPayment.payment_type);
      setPackageName(editingPayment.package_name || '');
      setStatus(editingPayment.status);
      setNotes(editingPayment.notes || '');
    } else {
      setAthleteId('');
      setClientName('');
      setAmount('');
      setPaymentDate(getDefaultDate());
      setMethod('bonifico');
      setPaymentType('rinnovo');
      setPackageName('');
      setStatus('incassato');
      setNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingPayment, defaultMonthKey]);

  const sortedAthletes = useMemo(
    () =>
      athletes
        .slice()
        .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)),
    [athletes]
  );

  const matchingAthletes = useMemo(() => {
    const q = clientName.trim().toLowerCase();
    if (!q) return sortedAthletes.slice(0, 6);
    return sortedAthletes
      .filter((a) => `${a.firstName} ${a.lastName}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [clientName, sortedAthletes]);

  if (!isOpen) return null;

  const handleClientNameChange = (value: string) => {
    setClientName(value);
    setShowSuggestions(true);
    const normalized = value.trim().toLowerCase();
    const exact = sortedAthletes.find(
      (a) => `${a.firstName} ${a.lastName}`.trim().toLowerCase() === normalized
    );
    setAthleteId(exact ? exact.id : '');
  };

  const handlePickAthlete = (athlete: Athlete) => {
    setAthleteId(athlete.id);
    setClientName(`${athlete.firstName} ${athlete.lastName}`.trim());
    setShowSuggestions(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = clientName.trim();
    const numericAmount = Number(amount.replace(',', '.'));
    if (!trimmedName) {
      setFormError('Inserisci il nome del cliente o atleta.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setFormError('Inserisci un importo valido.');
      return;
    }
    if (!paymentDate) {
      setFormError('Seleziona la data del pagamento.');
      return;
    }

    const resolvedAthleteId =
      athleteId ||
      sortedAthletes.find(
        (a) => `${a.firstName} ${a.lastName}`.trim().toLowerCase() === trimmedName.toLowerCase()
      )?.id ||
      null;

    setFormError(null);
    setIsSubmitting(true);
    try {
      await onSave({
        athlete_id: resolvedAthleteId,
        client_name: trimmedName,
        amount: numericAmount,
        payment_date: paymentDate,
        method,
        payment_type: paymentType,
        package_name: packageName.trim() || null,
        status,
        notes: notes.trim() || null,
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
              <Euro className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-white">
                {editingPayment ? 'Modifica Incasso' : 'Registra Incasso'}
              </h3>
              <p className="text-[11px] text-zinc-400">Salvato in tempo reale su Supabase</p>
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

          {/* Campo unico: scrivi liberamente il nome o clicca un suggerimento */}
          <div className="relative" ref={suggestionsRef}>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                Cliente / Atleta *
              </label>
              {athleteId && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400">
                  <UserCheck className="w-3 h-3" />
                  Atleta collegato
                </span>
              )}
            </div>
            <input
              type="text"
              value={clientName}
              onChange={(e) => handleClientNameChange(e.target.value)}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => {
                // Piccola attesa per consentire il click sul suggerimento
                window.setTimeout(() => setShowSuggestions(false), 150);
              }}
              placeholder="Scrivi nome e cognome (es. Marco Rossi)..."
              autoFocus={!editingPayment}
              autoComplete="off"
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            {showSuggestions && matchingAthletes.length > 0 && (
              <div className="absolute z-20 left-0 right-0 mt-1 rounded-xl bg-zinc-900 border border-zinc-700 shadow-2xl overflow-hidden max-h-52 overflow-y-auto">
                {matchingAthletes.map((a) => {
                  const fullName = `${a.firstName} ${a.lastName}`.trim();
                  const isSelected = a.id === athleteId;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handlePickAthlete(a)}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-amber-500/15 text-amber-300 font-bold'
                          : 'text-zinc-200 hover:bg-zinc-800'
                      }`}
                    >
                      <span>{fullName}</span>
                      <span className="text-[10px] text-zinc-500 capitalize">
                        {a.status === 'active' ? 'Attivo' : a.status === 'trial' ? 'Prova' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                placeholder="Es. 150.00"
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white font-mono placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Data *
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Metodo
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as BusinessPaymentMethod)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:outline-none focus:border-amber-500"
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as BusinessPaymentMethod[]).map((k) => (
                  <option key={k} value={k}>
                    {PAYMENT_METHOD_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Tipo
              </label>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value as BusinessPaymentType)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:outline-none focus:border-amber-500"
              >
                {(Object.keys(PAYMENT_TYPE_LABELS) as BusinessPaymentType[]).map((k) => (
                  <option key={k} value={k}>
                    {PAYMENT_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                Stato
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as BusinessPaymentStatus)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:outline-none focus:border-amber-500"
              >
                {(Object.keys(PAYMENT_STATUS_LABELS) as BusinessPaymentStatus[]).map((k) => (
                  <option key={k} value={k}>
                    {PAYMENT_STATUS_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {method === 'pos' && Number(amount.replace(',', '.')) > 0 && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/25 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-red-300 font-semibold">
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>Commissione POS ({posFeeRate.toFixed(2).replace('.', ',')}%)</span>
              </div>
              <div className="text-right font-mono">
                <span className="text-red-400 font-bold">
                  -{formatCurrencyEUR(Number(amount.replace(',', '.')) * (posFeeRate / 100))}
                </span>
                <span className="text-zinc-400 ml-2">
                  → Netto conto:{' '}
                  <strong className="text-amber-300">
                    {formatCurrencyEUR(
                      Number(amount.replace(',', '.')) * (1 - posFeeRate / 100)
                    )}
                  </strong>
                </span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
              Pacchetto / Causale (opzionale)
            </label>
            <input
              type="text"
              value={packageName}
              onChange={(e) => setPackageName(e.target.value)}
              placeholder="Es. Trimestrale Coaching Online"
              className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
              Note (opzionale)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Es. Fattura n. 12, seconda rata..."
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
              <span>{isSubmitting ? 'Salvataggio...' : editingPayment ? 'Aggiorna' : 'Salva Incasso'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
