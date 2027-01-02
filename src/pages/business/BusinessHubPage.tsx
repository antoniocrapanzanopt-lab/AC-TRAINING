import React, { useMemo, useState } from 'react';
import {
  Euro,
  Plus,
  TrendingUp,
  TrendingDown,
  Wallet,
  Clock,
  Receipt,
  Users,
  SlidersHorizontal,
  Download,
  Search,
  CheckCircle2,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  RefreshCw,
  Award,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useBusiness } from '../../context/BusinessContext';
import { useAthletes } from '../../context/AthletesContext';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  BusinessExpense,
  BusinessExpenseInput,
  BusinessPayment,
  BusinessPaymentInput,
  BusinessPaymentMethod,
  BusinessPaymentStatus,
  BusinessSettings,
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_TYPE_LABELS,
} from '../../types/business';
import {
  buildLast12MonthsSeries,
  calculateClientKpis,
  calculateMethodBreakdown,
  calculateMonthlySummary,
  calculateTypeBreakdown,
  computePosFee,
  formatCurrencyEUR,
  formatMonthLabel,
  getMonthKey,
  getPreviousMonthKey,
} from '../../utils/businessCalculations';
import { BusinessPaymentModal } from './components/BusinessPaymentModal';
import { BusinessExpenseModal } from './components/BusinessExpenseModal';
import { BusinessSettingsModal } from './components/BusinessSettingsModal';

type HubTab = 'overview' | 'ledger' | 'clients';

const STATUS_BADGE_STYLES: Record<BusinessPaymentStatus, string> = {
  incassato: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  in_attesa: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  rimborsato: 'bg-red-500/15 text-red-400 border-red-500/30',
};

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getNextMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

function buildClonedExpenseDate(sourceDate: string, targetMonthKey: string): string {
  const [yStr, mStr] = targetMonthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const sourceDay = Number(sourceDate.split('-')[2]) || 1;
  const lastDayOfTargetMonth = new Date(year, month, 0).getDate();
  const clampedDay = Math.min(Math.max(1, sourceDay), lastDayOfTargetMonth);
  return `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export const BusinessHubPage: React.FC = () => {
  const {
    payments,
    expenses,
    settings,
    isLoading,
    migrationMissing,
    error,
    refreshBusinessData,
    addPayment,
    updatePayment,
    deletePayment,
    addExpense,
    updateExpense,
    deleteExpense,
    saveSettings,
  } = useBusiness();
  const { athletes, setSelectedAthleteId } = useAthletes();
  const { setActiveTab } = useApp();
  const { showSuccess, showError } = useToast();

  const [hubTab, setHubTab] = useState<HubTab>('overview');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);

  // Filtri Registro
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<BusinessPaymentStatus | 'all'>('all');
  const [methodFilter, setMethodFilter] = useState<BusinessPaymentMethod | 'all'>('all');
  const [ledgerScope, setLedgerScope] = useState<'month' | 'all'>('month');

  // Modali
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<BusinessPayment | null>(null);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<BusinessExpense | null>(null);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isCloningRecurring, setIsCloningRecurring] = useState(false);

  const activeAthletesCount = useMemo(
    () => athletes.filter((a) => a.status === 'active').length,
    [athletes]
  );

  const summary = useMemo(
    () => calculateMonthlySummary(payments, expenses, settings, selectedMonth),
    [payments, expenses, settings, selectedMonth]
  );

  const chartSeries = useMemo(
    () => buildLast12MonthsSeries(payments, expenses, settings, selectedMonth),
    [payments, expenses, settings, selectedMonth]
  );

  const methodBreakdown = useMemo(
    () => calculateMethodBreakdown(payments, selectedMonth),
    [payments, selectedMonth]
  );

  const typeBreakdown = useMemo(
    () => calculateTypeBreakdown(payments, selectedMonth),
    [payments, selectedMonth]
  );

  const clientKpis = useMemo(
    () => calculateClientKpis(payments, activeAthletesCount, selectedMonth),
    [payments, activeAthletesCount, selectedMonth]
  );

  const filteredPaymentsBase = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return payments.filter((p) => {
      if (ledgerScope === 'month' && getMonthKey(p.payment_date) !== selectedMonth) return false;
      if (methodFilter !== 'all' && p.method !== methodFilter) return false;
      if (q) {
        const hay = `${p.client_name} ${p.package_name || ''} ${p.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payments, ledgerScope, selectedMonth, methodFilter, searchQuery]);

  const filteredPayments = useMemo(() => {
    if (statusFilter === 'all') return filteredPaymentsBase;
    return filteredPaymentsBase.filter((p) => p.status === statusFilter);
  }, [filteredPaymentsBase, statusFilter]);

  const ledgerStatusSummary = useMemo(() => {
    let paidCount = 0;
    let paidTotal = 0;
    let pendingCount = 0;
    let pendingTotal = 0;
    let refundedCount = 0;
    let refundedTotal = 0;

    for (const p of filteredPaymentsBase) {
      if (p.status === 'incassato') {
        paidCount += 1;
        paidTotal += p.amount;
      } else if (p.status === 'in_attesa') {
        pendingCount += 1;
        pendingTotal += p.amount;
      } else if (p.status === 'rimborsato') {
        refundedCount += 1;
        refundedTotal += p.amount;
      }
    }

    return {
      allCount: filteredPaymentsBase.length,
      paidCount,
      paidTotal: Number(paidTotal.toFixed(2)),
      pendingCount,
      pendingTotal: Number(pendingTotal.toFixed(2)),
      refundedCount,
      refundedTotal: Number(refundedTotal.toFixed(2)),
    };
  }, [filteredPaymentsBase]);

  const monthExpenses = useMemo(
    () => expenses.filter((e) => ledgerScope === 'all' || getMonthKey(e.expense_date) === selectedMonth),
    [expenses, ledgerScope, selectedMonth]
  );

  const missingRecurringExpenses = useMemo(() => {
    const existingInSelectedMonth = new Set<string>();
    const recurringTemplates = new Map<string, BusinessExpense>();

    for (const exp of expenses) {
      const key = `${exp.description.trim().toLowerCase()}__${exp.category}`;
      if (getMonthKey(exp.expense_date) === selectedMonth) {
        existingInSelectedMonth.add(key);
      }
      if (exp.is_recurring) {
        const current = recurringTemplates.get(key);
        if (
          !current ||
          exp.expense_date > current.expense_date ||
          (exp.expense_date === current.expense_date && exp.created_at > current.created_at)
        ) {
          recurringTemplates.set(key, exp);
        }
      }
    }

    return Array.from(recurringTemplates.entries())
      .filter(([key]) => !existingInSelectedMonth.has(key))
      .map(([, exp]) => exp)
      .sort((a, b) => a.description.localeCompare(b.description, 'it'));
  }, [expenses, selectedMonth]);

  const handleCloneRecurringExpenses = async () => {
    if (isCloningRecurring || missingRecurringExpenses.length === 0) return;
    setIsCloningRecurring(true);
    let cloned = 0;
    let failed = 0;
    try {
      for (const tpl of missingRecurringExpenses) {
        const res = await addExpense({
          description: tpl.description,
          category: tpl.category,
          amount: tpl.amount,
          expense_date: buildClonedExpenseDate(tpl.expense_date, selectedMonth),
          is_recurring: true,
          notes: tpl.notes,
        });
        if (res.success) {
          cloned += 1;
        } else {
          failed += 1;
        }
      }
      const monthLabel = formatMonthLabel(selectedMonth);
      if (cloned > 0 && failed === 0) {
        showSuccess(
          cloned === 1
            ? `1 spesa ricorrente clonata in ${monthLabel}`
            : `${cloned} spese ricorrenti clonate in ${monthLabel}`
        );
      } else if (cloned > 0) {
        showError(`Clonate ${cloned} spese, ${failed} non riuscite in ${monthLabel}`);
      } else {
        showError('Impossibile clonare le spese ricorrenti');
      }
    } finally {
      setIsCloningRecurring(false);
    }
  };

  const pendingPaymentsAll = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'in_attesa')
        .sort((a, b) => a.payment_date.localeCompare(b.payment_date)),
    [payments]
  );

  const pendingTotalAll = useMemo(
    () => Number(pendingPaymentsAll.reduce((sum, p) => sum + p.amount, 0).toFixed(2)),
    [pendingPaymentsAll]
  );

  const pendingOtherMonthsTotal = useMemo(
    () =>
      Number(
        pendingPaymentsAll
          .filter((p) => getMonthKey(p.payment_date) !== selectedMonth)
          .reduce((sum, p) => sum + p.amount, 0)
          .toFixed(2)
      ),
    [pendingPaymentsAll, selectedMonth]
  );

  const handleSavePayment = async (input: BusinessPaymentInput) => {
    const res = editingPayment
      ? await updatePayment(editingPayment.id, input)
      : await addPayment(input);

    if (res.success) {
      showSuccess(editingPayment ? 'Incasso aggiornato' : 'Incasso registrato');
      setEditingPayment(null);
    } else {
      showError(res.error || 'Errore durante il salvataggio');
    }
  };

  const handleMarkCollected = async (payment: BusinessPayment) => {
    const res = await updatePayment(payment.id, { status: 'incassato' });
    if (res.success) {
      showSuccess('Segnato come incassato', `${payment.client_name} · ${formatCurrencyEUR(payment.amount)}`);
    } else {
      showError(res.error || 'Errore aggiornamento stato');
    }
  };

  const handleDeletePayment = async (payment: BusinessPayment) => {
    const confirmed = window.confirm(
      `Eliminare l'incasso di ${payment.client_name} (${formatCurrencyEUR(payment.amount)})?`
    );
    if (!confirmed) return;
    const res = await deletePayment(payment.id);
    if (res.success) {
      showSuccess('Incasso eliminato');
    } else {
      showError(res.error || 'Errore eliminazione');
    }
  };

  const handleSaveExpense = async (input: BusinessExpenseInput) => {
    const res = editingExpense
      ? await updateExpense(editingExpense.id, input)
      : await addExpense(input);

    if (res.success) {
      showSuccess(editingExpense ? 'Spesa aggiornata' : 'Spesa registrata');
      setEditingExpense(null);
    } else {
      showError(res.error || 'Errore durante il salvataggio');
    }
  };

  const handleDeleteExpense = async (expense: BusinessExpense) => {
    const confirmed = window.confirm(
      `Eliminare la spesa "${expense.description}" (${formatCurrencyEUR(expense.amount)})?`
    );
    if (!confirmed) return;
    const res = await deleteExpense(expense.id);
    if (res.success) {
      showSuccess('Spesa eliminata');
    } else {
      showError(res.error || 'Errore eliminazione spesa');
    }
  };

  const handleSaveSettings = async (next: Omit<BusinessSettings, 'coach_id' | 'updated_at'>) => {
    const res = await saveSettings(next);
    if (res.success) {
      showSuccess('Impostazioni fiscali salvate');
    } else {
      showError(res.error || 'Errore salvataggio impostazioni');
    }
  };

  const handleExportCsv = () => {
    const header = ['Data', 'Cliente', 'Importo', 'Metodo', 'Tipo', 'Pacchetto', 'Stato', 'Note'];
    const rows = filteredPayments.map((p) => [
      p.payment_date,
      `"${p.client_name.replace(/"/g, '""')}"`,
      p.amount.toFixed(2).replace('.', ','),
      PAYMENT_METHOD_LABELS[p.method],
      PAYMENT_TYPE_LABELS[p.payment_type],
      `"${(p.package_name || '').replace(/"/g, '""')}"`,
      PAYMENT_STATUS_LABELS[p.status],
      `"${(p.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `incassi_${ledgerScope === 'month' ? selectedMonth : 'tutti'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openAthleteProfile = (athleteId: string | null) => {
    if (!athleteId) return;
    setSelectedAthleteId(athleteId);
    setActiveTab('atleti');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-10">
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
          Business
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selettore Mese */}
          <div className="flex items-center gap-1 bg-slate-900/80 border border-slate-800 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => getPreviousMonthKey(m))}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Mese precedente"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs font-black text-white capitalize min-w-[128px] text-center">
              {formatMonthLabel(selectedMonth)}
            </span>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => getNextMonthKey(m))}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Mese successivo"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsSettingsModalOpen(true)}
            className="px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Impostazioni fiscali e obiettivo mensile"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tasse & Obiettivo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setIsExpenseModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-900/80 border border-slate-700 hover:border-red-500/50 text-slate-200 hover:text-red-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>+ Spesa</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingPayment(null);
              setIsPaymentModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-slate-950 font-black text-xs flex items-center gap-1.5 transition-colors shadow-lg shadow-[var(--color-primary)]/15 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Registra Incasso</span>
          </button>
        </div>
      </div>

      {/* AVVISO MIGRATION MANCANTE */}
      {migrationMissing && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-black text-amber-300 uppercase tracking-wide">
                Tabelle Business non ancora create su Supabase
              </p>
              <p className="text-zinc-300">
                Esegui il file <code className="px-1.5 py-0.5 rounded bg-zinc-900 text-amber-300">supabase/migrations/20261229_business_and_automations.sql</code> nel SQL Editor di Supabase per attivare il salvataggio reale in cloud.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshBusinessData()}
            className="px-3.5 py-2 rounded-xl bg-amber-400 text-zinc-950 font-black text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Riprova</span>
          </button>
        </div>
      )}

      {error && !migrationMissing && (
        <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-semibold flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void refreshBusinessData()}
            className="px-3 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 font-bold cursor-pointer"
          >
            Ricarica
          </button>
        </div>
      )}

      {/* TAB SWITCHER */}
      <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)] shadow-xl">
        {(
          [
            { id: 'overview', label: 'Panoramica', icon: BarChart3 },
            { id: 'ledger', label: `Incassi & Spese (${payments.length})`, icon: Euro },
            { id: 'clients', label: 'KPI Clienti', icon: Users },
          ] as Array<{ id: HubTab; label: string; icon: React.FC<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = hubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setHubTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer ${
                active
                  ? 'bg-[var(--color-primary)] text-slate-950 shadow-md shadow-[var(--color-primary)]/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ══════════════════ TAB 1: PANORAMICA ══════════════════ */}
      {hubTab === 'overview' && (
        <div className="space-y-5">
          {/* KPI PRINCIPALI */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Incassato Lordo
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Euro className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-black text-white font-mono">
                {isLoading ? '…' : formatCurrencyEUR(summary.collectedGross)}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
                {summary.posFeesTotal > 0 ? (
                  <span className="text-zinc-400">
                    POS ({settings.pos_fee_rate.toFixed(2).replace('.', ',')}%):{' '}
                    <span className="text-red-400 font-mono font-bold">
                      -{formatCurrencyEUR(summary.posFeesTotal)}
                    </span>{' '}
                    · Conto:{' '}
                    <span className="text-zinc-200 font-mono font-bold">
                      {formatCurrencyEUR(summary.netAfterPosFees)}
                    </span>
                  </span>
                ) : summary.deltaVsPrevPct !== null ? (
                  <span
                    className={`font-bold flex items-center gap-0.5 ${
                      summary.deltaVsPrevPct >= 0 ? 'text-amber-400' : 'text-red-400'
                    }`}
                  >
                    {summary.deltaVsPrevPct >= 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {summary.deltaVsPrevPct >= 0 ? '+' : ''}
                    {summary.deltaVsPrevPct}% vs mese prec.
                  </span>
                ) : (
                  <span className="text-zinc-500">
                    {summary.paymentsCount} {summary.paymentsCount === 1 ? 'incasso' : 'incassi'} nel mese
                  </span>
                )}
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-amber-500/35 shadow-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  Guadagno Netto Stimato
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-black text-amber-400 font-mono">
                {isLoading ? '…' : formatCurrencyEUR(summary.estimatedNet)}
              </p>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Imposta <span className="text-red-400 font-mono">-{formatCurrencyEUR(summary.estimatedSubstituteTax)}</span> · INPS{' '}
                <span className="text-red-400 font-mono">-{formatCurrencyEUR(summary.estimatedInps)}</span>
                {summary.posFeesTotal > 0 && (
                  <>
                    {' '}· POS <span className="text-red-400 font-mono">-{formatCurrencyEUR(summary.posFeesTotal)}</span>
                  </>
                )}
                {summary.expensesTotal > 0 && (
                  <>
                    {' '}· Spese <span className="text-red-400 font-mono">-{formatCurrencyEUR(summary.expensesTotal)}</span>
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setLedgerScope('all');
                setStatusFilter('in_attesa');
                setHubTab('ledger');
              }}
              className={`p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border shadow-xl space-y-2 text-left transition-colors cursor-pointer ${
                pendingPaymentsAll.length > 0
                  ? 'border-slate-700 hover:border-cyan-400/50'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
              title="Vedi tutti gli incassi in attesa (tutti i mesi)"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  In Attesa (Totale)
                </span>
                <div className="w-8 h-8 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-cyan-400">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-black text-white font-mono">
                {isLoading ? '…' : formatCurrencyEUR(pendingTotalAll)}
              </p>
              <p className="text-[11px] text-slate-400">
                {pendingPaymentsAll.length > 0 ? (
                  <span className="text-amber-300 font-semibold">
                    {pendingPaymentsAll.length}{' '}
                    {pendingPaymentsAll.length === 1 ? 'saldo aperto' : 'saldi aperti'}
                    {pendingOtherMonthsTotal > 0 ? ` (${formatCurrencyEUR(pendingOtherMonthsTotal)} altri mesi)` : ''} →
                  </span>
                ) : (
                  <span className="text-slate-500">
                    Rimborsi mese: <span className="font-mono">{formatCurrencyEUR(summary.refundedAmount)}</span>
                  </span>
                )}
              </p>
            </button>

            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Fatturato Anno ({selectedMonth.slice(0, 4)})
                </span>
                <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-black text-white font-mono">
                {isLoading ? '…' : formatCurrencyEUR(summary.ytdCollected)}
              </p>
              <p className="text-[11px] text-slate-400">
                Media/mese: <span className="text-slate-200 font-mono font-bold">{formatCurrencyEUR(summary.monthlyAverageYtd)}</span>
              </p>
            </div>
          </div>

          {/* BARRA OBIETTIVO MENSILE */}
          <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-300">
                Obiettivo Mensile: <span className="text-white font-mono">{formatCurrencyEUR(settings.monthly_goal)}</span>
              </span>
              <span className="font-black text-amber-400 font-mono">{summary.goalProgressPct}% raggiunto</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden border border-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-500"
                style={{ width: `${summary.goalProgressPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                Forfettario PT: coeff. {settings.profitability_coeff}% · imposta {settings.estimated_tax_rate}% · INPS {settings.inps_rate.toFixed(2).replace('.', ',')}% · POS {settings.pos_fee_rate.toFixed(2).replace('.', ',')}%
              </span>
              <span>
                Netto annuo stimato: <strong className="text-amber-300 font-mono">{formatCurrencyEUR(summary.ytdNet)}</strong>
              </span>
            </div>
          </div>

          {/* BANNER SPESE RICORRENTI DA CLONARE */}
          {missingRecurringExpenses.length > 0 && (
            <div className="px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-200">
                <RefreshCw className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  <strong className="font-black text-amber-300">{missingRecurringExpenses.length}</strong>{' '}
                  {missingRecurringExpenses.length === 1 ? 'spesa ricorrente manca' : 'spese ricorrenti mancano'} in{' '}
                  <span className="capitalize font-semibold">{formatMonthLabel(selectedMonth)}</span>
                  {' '}({formatCurrencyEUR(missingRecurringExpenses.reduce((sum, e) => sum + e.amount, 0))})
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCloneRecurringExpenses()}
                disabled={isCloningRecurring}
                className="px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-[11px] flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3 h-3 ${isCloningRecurring ? 'animate-spin' : ''}`} />
                <span>{isCloningRecurring ? 'Clonazione…' : 'Clona ora'}</span>
              </button>
            </div>
          )}

          {/* CLIENTI IN ATTESA DI SALDO (TUTTI I MESI) */}
          {pendingPaymentsAll.length > 0 && (
            <div className="rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-cyan-400" />
                  <h2 className="text-xs font-black uppercase tracking-wider text-slate-200">
                    In Attesa di Saldo — Tutti i Mesi ({pendingPaymentsAll.length})
                  </h2>
                </div>
                <span className="text-xs font-mono font-black text-amber-400">
                  Totale da incassare: {formatCurrencyEUR(pendingTotalAll)}
                </span>
              </div>
              <div className="divide-y divide-slate-800/70">
                {pendingPaymentsAll.map((p) => {
                  const pMonth = getMonthKey(p.payment_date);
                  const isOtherMonth = pMonth !== selectedMonth;
                  return (
                  <div
                    key={p.id}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-900/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {p.athlete_id ? (
                          <button
                            type="button"
                            onClick={() => openAthleteProfile(p.athlete_id)}
                            className="text-sm font-bold text-white hover:text-amber-400 transition-colors cursor-pointer text-left"
                          >
                            {p.client_name}
                          </button>
                        ) : (
                          <span className="text-sm font-bold text-white">{p.client_name}</span>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-300">
                          {PAYMENT_TYPE_LABELS[p.payment_type]}
                        </span>
                        {isOtherMonth && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 capitalize">
                            {formatMonthLabel(pMonth, true)}
                          </span>
                        )}
                        <span className="text-[11px] font-mono text-zinc-500">
                          {new Date(`${p.payment_date}T00:00:00`).toLocaleDateString('it-IT')}
                        </span>
                      </div>
                      {(p.package_name || p.notes) && (
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {[p.package_name, p.notes].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-black font-mono text-white">
                        {formatCurrencyEUR(p.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleMarkCollected(p)}
                        className="px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400 text-amber-300 hover:text-zinc-950 border border-amber-400/30 font-black text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Segna incassato</span>
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* GRAFICO 12 MESI + BREAKDOWN */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="xl:col-span-2 p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-white">Andamento Ultimi 12 Mesi</h2>
                  <p className="text-[11px] text-slate-400">Confronto tra Incassato Lordo e Spese</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-bold">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
                    Incassato
                  </span>
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-sm bg-red-500" />
                    Spese
                  </span>
                </div>
              </div>

              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#020617',
                        borderColor: '#1e293b',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                      formatter={(value: unknown, name: string) => [
                        formatCurrencyEUR(Number(value) || 0),
                        name === 'incassato' ? 'Incassato Lordo' : name === 'spese' ? 'Spese' : 'Netto',
                      ]}
                    />
                    <Bar dataKey="incassato" fill="#facc15" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="spese" fill="#ef4444" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="space-y-4">
              <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                  Per Metodo ({formatMonthLabel(selectedMonth, true)})
                </h3>
                {methodBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">Nessun incasso in questo mese.</p>
                ) : (
                  <div className="space-y-2.5">
                    {methodBreakdown.map((item) => (
                      <div key={item.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-300 font-semibold">{item.label}</span>
                          <span className="font-mono text-white font-bold">
                            {formatCurrencyEUR(item.amount)} ({item.pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                          <div className="h-full bg-amber-400 rounded-full" style={{ width: `${item.pct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                  Per Tipo Entrata
                </h3>
                {typeBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">Nessun dato nel mese.</p>
                ) : (
                  <div className="space-y-2">
                    {typeBreakdown.map((item) => (
                      <div key={item.key} className="flex items-center justify-between text-xs py-1 border-b border-slate-800/70 last:border-0">
                        <span className="text-slate-300 font-semibold">
                          {item.label} <span className="text-slate-500">({item.count})</span>
                        </span>
                        <span className="font-mono text-amber-300 font-bold">
                          {formatCurrencyEUR(item.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 2: REGISTRO INCASSI & SPESE ══════════════════ */}
      {hubTab === 'ledger' && (
        <div className="space-y-5">
          {/* Barra filtri */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3.5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cerca cliente, pacchetto o note..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <select
                value={ledgerScope}
                onChange={(e) => setLedgerScope(e.target.value as 'month' | 'all')}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="month">Solo {formatMonthLabel(selectedMonth)}</option>
                <option value="all">Tutti i mesi</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as BusinessPaymentStatus | 'all')}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="all">Tutti gli stati</option>
                {(Object.keys(PAYMENT_STATUS_LABELS) as BusinessPaymentStatus[]).map((k) => (
                  <option key={k} value={k}>
                    {PAYMENT_STATUS_LABELS[k]}
                  </option>
                ))}
              </select>

              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value as BusinessPaymentMethod | 'all')}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="all">Tutti i metodi</option>
                {(Object.keys(PAYMENT_METHOD_LABELS) as BusinessPaymentMethod[]).map((k) => (
                  <option key={k} value={k}>
                    {PAYMENT_METHOD_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-400/50 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Esporta CSV</span>
            </button>
          </div>

          {/* Pill rapide: chi ha già pagato vs chi è in attesa */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-slate-900 border-cyan-400/60 shadow-md'
                  : 'bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border-slate-800 hover:border-slate-700'
              }`}
            >
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Tutti ({ledgerStatusSummary.allCount})
              </span>
              <span className="text-base font-black font-mono text-white">
                {formatCurrencyEUR(ledgerStatusSummary.paidTotal + ledgerStatusSummary.pendingTotal)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('incassato')}
              className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                statusFilter === 'incassato'
                  ? 'bg-amber-500/10 border-amber-400/70 shadow-md'
                  : 'bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border-slate-800 hover:border-amber-500/40'
              }`}
            >
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 block">
                Già Pagati ({ledgerStatusSummary.paidCount})
              </span>
              <span className="text-base font-black font-mono text-amber-300">
                {formatCurrencyEUR(ledgerStatusSummary.paidTotal)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('in_attesa')}
              className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                statusFilter === 'in_attesa'
                  ? 'bg-cyan-500/10 border-cyan-400/60 shadow-md'
                  : 'bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border-slate-800 hover:border-cyan-400/40'
              }`}
            >
              <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 block">
                In Attesa ({ledgerStatusSummary.pendingCount})
              </span>
              <span className="text-base font-black font-mono text-slate-100">
                {formatCurrencyEUR(ledgerStatusSummary.pendingTotal)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('rimborsato')}
              className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                statusFilter === 'rimborsato'
                  ? 'bg-red-500/10 border-red-500/60 shadow-md'
                  : 'bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border-slate-800 hover:border-red-500/40'
              }`}
            >
              <span className="text-[10px] font-black uppercase tracking-wider text-red-400 block">
                Rimborsati ({ledgerStatusSummary.refundedCount})
              </span>
              <span className="text-base font-black font-mono text-red-300">
                {formatCurrencyEUR(ledgerStatusSummary.refundedTotal)}
              </span>
            </button>
          </div>

          {/* Tabella Incassi */}
          <div className="rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-200">
                Incassi ({filteredPayments.length})
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono font-bold">
                <span className="text-amber-400">
                  Pagati: {formatCurrencyEUR(ledgerStatusSummary.paidTotal)}
                </span>
                <span className="text-slate-300">
                  In attesa: {formatCurrencyEUR(ledgerStatusSummary.pendingTotal)}
                </span>
              </div>
            </div>

            {filteredPayments.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Euro className="w-8 h-8 text-slate-700 mx-auto" />
                <p className="text-sm font-bold text-slate-300">Nessun incasso trovato</p>
                <p className="text-xs text-slate-500">
                  Clicca su <strong>Registra Incasso</strong> per aggiungere il primo pagamento.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-3">Data</th>
                      <th className="px-4 py-3">Cliente</th>
                      <th className="px-4 py-3">Tipo / Pacchetto</th>
                      <th className="px-4 py-3">Metodo</th>
                      <th className="px-4 py-3">Stato</th>
                      <th className="px-4 py-3 text-right">Importo</th>
                      <th className="px-5 py-3 text-right">Azioni</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-900/50 transition-colors">
                        <td className="px-5 py-3 font-mono text-slate-400 whitespace-nowrap">
                          {new Date(`${p.payment_date}T00:00:00`).toLocaleDateString('it-IT')}
                        </td>
                        <td className="px-4 py-3">
                          {p.athlete_id ? (
                            <button
                              type="button"
                              onClick={() => openAthleteProfile(p.athlete_id)}
                              className="font-bold text-white hover:text-cyan-400 transition-colors cursor-pointer text-left"
                            >
                              {p.client_name}
                            </button>
                          ) : (
                            <span className="font-bold text-white">{p.client_name}</span>
                          )}
                          {p.notes && <p className="text-[11px] text-slate-500 truncate max-w-[220px]">{p.notes}</p>}
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-slate-300 font-semibold">{PAYMENT_TYPE_LABELS[p.payment_type]}</span>
                          {p.package_name && <p className="text-[11px] text-slate-500">{p.package_name}</p>}
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          <span>{PAYMENT_METHOD_LABELS[p.method]}</span>
                          {p.method === 'pos' && p.status === 'incassato' && (
                            <p className="text-[10px] text-red-400 font-mono">
                              -{formatCurrencyEUR(computePosFee(p.amount, p.method, settings))} ({settings.pos_fee_rate.toFixed(2).replace('.', ',')}%)
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${STATUS_BADGE_STYLES[p.status]}`}>
                            {PAYMENT_STATUS_LABELS[p.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-black text-white whitespace-nowrap">
                          {formatCurrencyEUR(p.amount)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {p.status === 'in_attesa' && (
                              <button
                                type="button"
                                onClick={() => void handleMarkCollected(p)}
                                className="p-1.5 rounded-lg text-amber-400 hover:bg-amber-500/15 transition-colors cursor-pointer"
                                title="Segna come incassato"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPayment(p);
                                setIsPaymentModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Modifica"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePayment(p)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                              title="Elimina"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Tabella Spese */}
          <div className="rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-200">
                Spese & Uscite ({monthExpenses.length})
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-mono font-bold text-red-400">
                  -{formatCurrencyEUR(monthExpenses.reduce((s, e) => s + e.amount, 0))}
                </span>
                {missingRecurringExpenses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCloneRecurringExpenses()}
                    disabled={isCloningRecurring}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    title={`Clona in ${formatMonthLabel(selectedMonth)} le spese ricorrenti mancanti`}
                  >
                    <RefreshCw className={`w-3 h-3 ${isCloningRecurring ? 'animate-spin' : ''}`} />
                    <span>
                      {isCloningRecurring
                        ? 'Clonazione…'
                        : `Clona ricorrenti (${missingRecurringExpenses.length})`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setIsExpenseModalOpen(true);
                  }}
                  className="text-[11px] font-bold text-cyan-400 hover:underline cursor-pointer"
                >
                  + Aggiungi spesa
                </button>
              </div>
            </div>

            {monthExpenses.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Nessuna spesa registrata nel periodo selezionato.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-slate-800/60">
                    {monthExpenses.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-900/50 transition-colors">
                        <td className="px-5 py-2.5 font-mono text-slate-400 whitespace-nowrap w-28">
                          {new Date(`${e.expense_date}T00:00:00`).toLocaleDateString('it-IT')}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-bold text-white">{e.description}</span>
                          {e.is_recurring && (
                            <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                              Ricorrente
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-slate-400">{EXPENSE_CATEGORY_LABELS[e.category]}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-black text-red-400 whitespace-nowrap">
                          -{formatCurrencyEUR(e.amount)}
                        </td>
                        <td className="px-5 py-2.5 text-right w-20">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingExpense(e);
                                setIsExpenseModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteExpense(e)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 3: KPI CLIENTI ══════════════════ */}
      {hubTab === 'clients' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Clienti Paganti (Mese)
              </span>
              <p className="text-2xl font-black text-white font-mono">{clientKpis.payingClientsMonth}</p>
              <p className="text-[11px] text-slate-500">
                Su {activeAthletesCount} atleti attivi in gestionale
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Ticket Medio (Mese)
              </span>
              <p className="text-2xl font-black text-amber-400 font-mono">
                {formatCurrencyEUR(clientKpis.avgTicketMonth)}
              </p>
              <p className="text-[11px] text-slate-500">
                Ricavo / atleta attivo: {formatCurrencyEUR(clientKpis.revenuePerActiveAthlete)}
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                LTV Medio Cliente
              </span>
              <p className="text-2xl font-black text-cyan-400 font-mono">
                {formatCurrencyEUR(clientKpis.avgLtv)}
              </p>
              <p className="text-[11px] text-slate-500">
                Su {clientKpis.totalUniqueClients} clienti unici storici
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Mix Rinnovi vs Nuovi
              </span>
              <p className="text-2xl font-black text-amber-400 font-mono">
                {clientKpis.renewalRevenuePct}% / {clientKpis.newClientsRevenuePct}%
              </p>
              <p className="text-[11px] text-slate-500">Quote sul fatturato del mese</p>
            </div>
          </div>

          <div className="rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-200">
                Top Clienti per Valore Totale (LTV)
              </h2>
            </div>

            {clientKpis.topClients.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                Registra i primi incassi per vedere la classifica dei clienti e i KPI storici.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-3">#</th>
                      <th className="px-4 py-3">Cliente</th>
                      <th className="px-4 py-3 text-center">Pagamenti</th>
                      <th className="px-4 py-3 text-center">Permanenza</th>
                      <th className="px-4 py-3">Ultimo Incasso</th>
                      <th className="px-5 py-3 text-right">Totale Speso</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {clientKpis.topClients.map((c, idx) => (
                      <tr key={c.key} className="hover:bg-slate-900/50 transition-colors">
                        <td className="px-5 py-3 font-mono font-bold text-slate-500">{idx + 1}</td>
                        <td className="px-4 py-3">
                          {c.athleteId ? (
                            <button
                              type="button"
                              onClick={() => openAthleteProfile(c.athleteId)}
                              className="font-bold text-white hover:text-cyan-400 transition-colors cursor-pointer"
                            >
                              {c.clientName}
                            </button>
                          ) : (
                            <span className="font-bold text-white">{c.clientName}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-slate-300">{c.paymentsCount}</td>
                        <td className="px-4 py-3 text-center text-slate-400">
                          {c.monthsActive} {c.monthsActive === 1 ? 'mese' : 'mesi'}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-400">
                          {new Date(`${c.lastPaymentDate}T00:00:00`).toLocaleDateString('it-IT')}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-black text-amber-400">
                          {formatCurrencyEUR(c.totalSpent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODALI */}
      <BusinessPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false);
          setEditingPayment(null);
        }}
        onSave={handleSavePayment}
        athletes={athletes}
        editingPayment={editingPayment}
        defaultMonthKey={selectedMonth}
        posFeeRate={settings.pos_fee_rate}
      />

      <BusinessExpenseModal
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
        editingExpense={editingExpense}
        defaultMonthKey={selectedMonth}
      />

      <BusinessSettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        settings={settings}
        onSave={handleSaveSettings}
      />
    </div>
  );
};
