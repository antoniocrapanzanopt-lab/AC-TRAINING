import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ClipboardCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
  Dumbbell,
  SlidersHorizontal,
  Euro,
  HeartPulse,
} from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAthletes } from '../../../context/AthletesContext';
import { useWorkouts } from '../../../context/WorkoutsContext';
import { useBusiness } from '../../../context/BusinessContext';
import { useAuth } from '../../../context/AuthContext';
import { useCommunications } from '../../../context/CommunicationsContext';
import { useNotifications } from '../../../context/NotificationsContext';
import { useToast } from '../../../context/ToastContext';
import { useAthletesWorkoutProgress } from '../../workouts/hooks/useAthletesWorkoutProgress';
import { formatCurrencyEUR } from '../../../utils/businessCalculations';
import { isUrgentNotification } from '../../../utils/painAnalysis';
import { BusinessPayment } from '../../../types/business';
import { NavigationTab } from '../../../types';

interface AutomationDecisionsWidgetProps {
  onNavigate: (tab: NavigationTab, athleteId?: string) => void;
}

type RuleType = 'urgent_pain' | 'inactivity' | 'program_ending' | 'pending_payment';

interface ActionStateRow {
  action_key: string;
  rule_type: RuleType;
  athlete_id: string | null;
  status: 'handled' | 'snoozed';
  snooze_until: string | null;
}

interface AutomationDecisionItem {
  key: string;
  ruleType: RuleType;
  athleteId: string | null;
  athleteName: string;
  athletePhone: string;
  title: string;
  subtitle: string;
  badge: string;
  readyMessage: string;
  priority: number; // 0 = urgenze, 1 = più alta
  payment?: BusinessPayment;
  notificationId?: string;
}

const DEFAULT_INACTIVITY_DAYS = 7;
const DEFAULT_ENDING_PCT = 80;
const DEFAULT_PENDING_DAYS = 5;

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('does not exist')) ||
    Boolean(err.message?.includes('schema cache'))
  );
}

function getDaysSinceDate(dateStr: string): number {
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 0;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  return Math.max(0, Math.floor((todayStart - targetStart) / (1000 * 60 * 60 * 24)));
}

export const AutomationDecisionsWidget: React.FC<AutomationDecisionsWidgetProps> = ({
  onNavigate,
}) => {
  const { athletes } = useAthletes();
  const { allAssignedWorkouts } = useWorkouts();
  const { payments: businessPayments, updatePayment } = useBusiness();
  const { user } = useAuth();
  const { openWhatsApp } = useCommunications();
  const { notifications, markAsRead } = useNotifications();
  const { showSuccess, showError } = useToast();

  // Soglie visive (solo preferenze UI locali)
  const [inactivityDays, setInactivityDays] = useState<number>(() => {
    const saved = Number(localStorage.getItem('ac_auto_inactivity_days'));
    return [5, 7, 10, 14].includes(saved) ? saved : DEFAULT_INACTIVITY_DAYS;
  });
  const [endingPct, setEndingPct] = useState<number>(() => {
    const saved = Number(localStorage.getItem('ac_auto_ending_pct'));
    return [70, 80, 90].includes(saved) ? saved : DEFAULT_ENDING_PCT;
  });
  const [pendingDays, setPendingDays] = useState<number>(() => {
    const saved = Number(localStorage.getItem('ac_auto_pending_days'));
    return [3, 5, 7, 14].includes(saved) ? saved : DEFAULT_PENDING_DAYS;
  });
  const [showRulesConfig, setShowRulesConfig] = useState(false);

  const [actionStates, setActionStates] = useState<Map<string, ActionStateRow>>(new Map());
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);

  const { progressMap } = useAthletesWorkoutProgress(athletes, allAssignedWorkouts);

  // Carica gli stati persistiti su Supabase (`automation_action_states`)
  const loadStates = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('automation_action_states')
      .select('action_key, rule_type, athlete_id, status, snooze_until');

    if (error) {
      if (isMissingTableError(error)) {
        setMigrationMissing(true);
      }
      return;
    }

    setMigrationMissing(false);
    const next = new Map<string, ActionStateRow>();
    for (const row of (data || []) as ActionStateRow[]) {
      next.set(row.action_key, row);
    }
    setActionStates(next);
  }, [user]);

  useEffect(() => {
    void loadStates();
  }, [loadStates]);

  const updateInactivityDays = (days: number) => {
    setInactivityDays(days);
    localStorage.setItem('ac_auto_inactivity_days', String(days));
  };

  const updateEndingPct = (pct: number) => {
    setEndingPct(pct);
    localStorage.setItem('ac_auto_ending_pct', String(pct));
  };

  const updatePendingDays = (days: number) => {
    setPendingDays(days);
    localStorage.setItem('ac_auto_pending_days', String(days));
  };

  const persistActionState = async (
    item: AutomationDecisionItem,
    status: 'handled' | 'snoozed'
  ) => {
    if (!user) return;
    const snoozeUntil =
      status === 'snoozed'
        ? new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
        : null;

    // Aggiornamento ottimistico immediato
    setActionStates((prev) => {
      const next = new Map(prev);
      next.set(item.key, {
        action_key: item.key,
        rule_type: item.ruleType,
        athlete_id: item.athleteId,
        status,
        snooze_until: snoozeUntil,
      });
      return next;
    });

    // Per le urgenze da notifica, segna direttamente la notifica come letta su Supabase
    if (item.ruleType === 'urgent_pain' && status === 'handled' && item.notificationId) {
      await markAsRead(item.notificationId);
      showSuccess('Urgenza segnata come gestita', item.athleteName);
      return;
    }
    if (item.ruleType === 'urgent_pain' && status === 'snoozed') {
      showSuccess('Rimandato di 3 giorni', item.athleteName);
      return;
    }

    if (migrationMissing) {
      showError(
        'Esegui prima supabase/migrations/20261229_business_and_automations.sql su Supabase per salvare lo stato.'
      );
      return;
    }

    const { error } = await supabase.from('automation_action_states').upsert(
      {
        action_key: item.key,
        coach_id: user.id,
        rule_type: item.ruleType,
        athlete_id: item.athleteId,
        status,
        snooze_until: snoozeUntil,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'action_key' }
    );

    if (error) {
      if (isMissingTableError(error)) {
        setMigrationMissing(true);
      } else if (error.code === '23514' && item.ruleType === 'pending_payment') {
        showError(
          'Esegui supabase/migrations/20261229_automation_pending_payment_rule.sql su Supabase per salvare lo stato dei solleciti incassi.'
        );
        return;
      }
      showError('Impossibile salvare lo stato della decisione.');
      return;
    }

    showSuccess(
      status === 'handled' ? 'Segnato come gestito' : 'Rimandato di 3 giorni',
      item.athleteName
    );
  };

  const handleMarkPaymentCollected = async (payment: BusinessPayment) => {
    setMarkingPaidId(payment.id);
    try {
      const res = await updatePayment(payment.id, { status: 'incassato' });
      if (res.success) {
        showSuccess('Segnato come incassato', `${payment.client_name} · ${formatCurrencyEUR(payment.amount)}`);
      } else {
        showError(res.error || 'Errore aggiornamento pagamento');
      }
    } finally {
      setMarkingPaidId(null);
    }
  };

  const handleCopyMessage = (item: AutomationDecisionItem) => {
    void navigator.clipboard.writeText(item.readyMessage);
    showSuccess('Messaggio copiato', `Pronto da inviare a ${item.athleteName}`);
  };

  const handleSendWhatsApp = (item: AutomationDecisionItem) => {
    openWhatsApp(item.athletePhone, item.readyMessage);
    showSuccess(
      'WhatsApp aperto',
      item.athletePhone
        ? `Chat pronta con ${item.athleteName}`
        : `Seleziona il contatto di ${item.athleteName} su WhatsApp`
    );
  };

  const decisions = useMemo<AutomationDecisionItem[]>(() => {
    const list: AutomationDecisionItem[] = [];
    const nowMs = Date.now();

    // Regola #0 (Massima Priorità): Urgenze — dolori/fastidi o fatica alta (Fatica > 3/5 || Dolore > 1/5)
    for (const n of notifications) {
      if (n.read_at) continue;
      if (!isUrgentNotification(n)) continue;

      const key = `urgent:${n.id}`;
      const state = actionStates.get(key);
      const isSnoozedActive =
        state?.status === 'snoozed' &&
        state.snooze_until &&
        new Date(state.snooze_until).getTime() > nowMs;

      if (state?.status === 'handled' || isSnoozedActive) continue;

      const linkedAthlete = n.athlete_id
        ? athletes.find((a) => a.id === n.athlete_id)
        : undefined;
      const athleteName = linkedAthlete
        ? `${linkedAthlete.firstName} ${linkedAthlete.lastName}`.trim()
        : (n.title.split(':')[0] || 'Atleta').trim();
      const firstName = athleteName.split(/\s+/)[0] || athleteName;
      const cleanTitle = n.title.replace(/🚨\s*/g, '').trim();

      list.push({
        key,
        ruleType: 'urgent_pain',
        athleteId: n.athlete_id || linkedAthlete?.id || null,
        athleteName,
        athletePhone: linkedAthlete?.phone || '',
        title: cleanTitle,
        subtitle: n.body || 'Segnalazione di fastidio/dolore o fatica elevata',
        badge: 'Urgente',
        readyMessage: `Ciao ${firstName}! Ho visto la tua segnalazione di fastidio/fatica alta dopo l'ultimo allenamento. Come ti senti adesso? Fammi sapere così adattiamo subito carichi o esercizi!`,
        priority: 0,
        notificationId: n.id,
      });
    }

    // Regola #2 (Business): Incassi "In attesa" da >= pendingDays giorni
    for (const p of businessPayments) {
      if (p.status !== 'in_attesa') continue;
      const daysPending = getDaysSinceDate(p.payment_date);
      if (daysPending < pendingDays) continue;

      const key = `pending:${p.id}`;
      const state = actionStates.get(key);
      const isSnoozedActive =
        state?.status === 'snoozed' &&
        state.snooze_until &&
        new Date(state.snooze_until).getTime() > nowMs;

      if (state?.status !== 'handled' && !isSnoozedActive) {
        const firstName = p.client_name.trim().split(/\s+/)[0] || p.client_name.trim();
        const linkedAthlete = p.athlete_id ? athletes.find((a) => a.id === p.athlete_id) : undefined;
        const formattedAmt = formatCurrencyEUR(p.amount);
        const formattedDate = new Date(`${p.payment_date}T00:00:00`).toLocaleDateString('it-IT');
        list.push({
          key,
          ruleType: 'pending_payment',
          athleteId: p.athlete_id,
          athleteName: p.client_name,
          athletePhone: linkedAthlete?.phone || '',
          title: `${p.client_name} · ${formattedAmt} in attesa`,
          subtitle: `In sospeso da ${daysPending} ${daysPending === 1 ? 'giorno' : 'giorni'} (data: ${formattedDate})${p.package_name ? ` · ${p.package_name}` : ''}`,
          badge: `${daysPending} gg`,
          readyMessage: `Ciao ${firstName}! Ti scrivo un promemoria veloce per il saldo di ${formattedAmt} in sospeso dal ${formattedDate}. Quando riesci fammi sapere, grazie mille!`,
          priority: daysPending >= pendingDays + 5 ? 1 : 2,
          payment: p,
        });
      }
    }

    for (const athlete of athletes) {
      if (athlete.status !== 'active') continue;
      const prog = progressMap.get(athlete.id);
      if (!prog || prog.status !== 'success' || !prog.hasActiveWorkout) continue;

      const fullName = `${athlete.firstName} ${athlete.lastName}`.trim();
      const firstName = athlete.firstName.trim();

      // Regola #3: Scheda in chiusura (>= endingPct%)
      if (prog.plannedSessions > 0 && prog.progressPercentage >= endingPct) {
        const key = `ending:${athlete.id}:${prog.workoutId || 'active'}`;
        const state = actionStates.get(key);
        const isSnoozedActive =
          state?.status === 'snoozed' &&
          state.snooze_until &&
          new Date(state.snooze_until).getTime() > nowMs;

        if (state?.status !== 'handled' && !isSnoozedActive) {
          list.push({
            key,
            ruleType: 'program_ending',
            athleteId: athlete.id,
            athleteName: fullName,
            athletePhone: athlete.phone || '',
            title: `${fullName} · Scheda in chiusura`,
            subtitle: `${prog.completedSessions}/${prog.plannedSessions} sessioni (${prog.progressPercentage}%) · ${prog.workoutTitle || 'Programma attivo'}`,
            badge: `${prog.progressPercentage}%`,
            readyMessage: `Ciao ${firstName}! Sei arrivato al ${prog.progressPercentage}% della scheda attuale (${prog.workoutTitle || 'programma'}). Quando hai 2 minuti mandami un feedback così preparo subito il prossimo blocco! 💪`,
            priority: prog.progressPercentage >= 100 ? 1 : 2,
          });
        }
      }

      // Regola #1: Allarme inattività (>= inactivityDays senza allenamenti completati)
      if (
        prog.daysSinceLastWorkout !== null &&
        prog.daysSinceLastWorkout >= inactivityDays &&
        prog.progressPercentage < 100
      ) {
        const key = `inactive:${athlete.id}`;
        const state = actionStates.get(key);
        const isSnoozedActive =
          state?.status === 'snoozed' &&
          state.snooze_until &&
          new Date(state.snooze_until).getTime() > nowMs;

        if (state?.status !== 'handled' && !isSnoozedActive) {
          list.push({
            key,
            ruleType: 'inactivity',
            athleteId: athlete.id,
            athleteName: fullName,
            athletePhone: athlete.phone || '',
            title: `${fullName} · Fermo da ${prog.daysSinceLastWorkout} giorni`,
            subtitle: `Ultimo allenamento: ${prog.lastWorkoutLabel}`,
            badge: `${prog.daysSinceLastWorkout} gg`,
            readyMessage: `Ciao ${firstName}! Ho visto che è qualche giorno che non registri allenamenti. Tutto ok? Se c'è qualche imprevisto o qualcosa da adattare alla scheda dimmelo che lo sistemiamo subito!`,
            priority: prog.daysSinceLastWorkout >= inactivityDays + 5 ? 1 : 2,
          });
        }
      }
    }

    return list.sort((a, b) => a.priority - b.priority || a.athleteName.localeCompare(b.athleteName));
  }, [athletes, progressMap, businessPayments, notifications, actionStates, inactivityDays, endingPct, pendingDays]);

  return (
    <div className="rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-950 to-slate-950 border border-slate-800 overflow-hidden shadow-2xl relative">
      <div className="absolute right-0 top-0 w-80 h-80 bg-[var(--color-primary)]/10 rounded-full blur-[100px] pointer-events-none" />
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 relative z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-black text-white uppercase tracking-wider">
              Da Approvare Oggi
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30">
              {decisions.length}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowRulesConfig((prev) => !prev)}
          className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs font-bold text-zinc-300 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Regole</span>
        </button>
      </div>

      {/* Configurazione rapida soglie */}
      {showRulesConfig && (
        <div className="px-4 sm:px-5 py-3 bg-slate-900/60 border-b border-slate-800/80 flex flex-wrap items-center gap-4 text-xs relative z-10">
          <div className="flex items-center gap-2">
            <span className="text-zinc-400 font-semibold">Inattività dopo:</span>
            <div className="flex items-center gap-1">
              {[5, 7, 10, 14].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => updateInactivityDays(d)}
                  className={`px-2 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    inactivityDays === d
                      ? 'bg-amber-400 text-zinc-950 font-black'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-white'
                  }`}
                >
                  {d} gg
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-400 font-semibold">Incassi in attesa dopo:</span>
            <div className="flex items-center gap-1">
              {[3, 5, 7, 14].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => updatePendingDays(d)}
                  className={`px-2 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    pendingDays === d
                      ? 'bg-amber-400 text-zinc-950 font-black'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-white'
                  }`}
                >
                  {d} gg
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-400 font-semibold">Scheda in chiusura da:</span>
            <div className="flex items-center gap-1">
              {[70, 80, 90].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => updateEndingPct(pct)}
                  className={`px-2 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    endingPct === pct
                      ? 'bg-amber-400 text-zinc-950 font-black'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-white'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Lista decisioni */}
      {decisions.length === 0 ? (
        <div className="px-5 py-7 text-center space-y-1">
          <CheckCircle2 className="w-6 h-6 text-amber-400 mx-auto" />
          <p className="text-sm font-bold text-white">Tutto sotto controllo</p>
          <p className="text-xs text-zinc-500">
            Nessun atleta fermo da ≥ {inactivityDays} giorni, nessun incasso in attesa da ≥ {pendingDays} giorni e nessuna scheda in chiusura (≥ {endingPct}%).
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-900 max-h-[420px] overflow-y-auto">
          {decisions.map((item) => {
            const isUrgentPain = item.ruleType === 'urgent_pain';
            const isInactivity = item.ruleType === 'inactivity';
            const isPendingPayment = item.ruleType === 'pending_payment';
            const iconBoxClass = isUrgentPain
              ? 'bg-rose-500/20 border-rose-500/45 text-rose-400'
              : isInactivity
              ? 'bg-red-500/15 border-red-500/30 text-red-400'
              : 'bg-amber-500/15 border-amber-500/30 text-amber-400';
            const badgeClass = isUrgentPain
              ? 'bg-rose-500/20 border-rose-500/45 text-rose-300'
              : isInactivity
              ? 'bg-red-500/15 border-red-500/30 text-red-300'
              : 'bg-amber-500/15 border-amber-500/30 text-amber-300';

            return (
              <div
                key={item.key}
                className="px-4 sm:px-5 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-zinc-900/40 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${iconBoxClass}`}>
                    {isUrgentPain ? (
                      <HeartPulse className="w-4 h-4" />
                    ) : isInactivity ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : isPendingPayment ? (
                      <Euro className="w-4 h-4" />
                    ) : (
                      <Dumbbell className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {item.athleteId ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('atleti', item.athleteId || undefined)}
                          className="text-sm font-bold text-white hover:text-amber-400 transition-colors cursor-pointer text-left"
                        >
                          {item.title}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigate('business')}
                          className="text-sm font-bold text-white hover:text-amber-400 transition-colors cursor-pointer text-left"
                        >
                          {item.title}
                        </button>
                      )}
                      <span className={`text-[10px] font-black font-mono px-2 py-0.5 rounded-full border ${badgeClass}`}>
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 truncate mt-0.5">{item.subtitle}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSendWhatsApp(item)}
                    className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                    title={
                      item.athletePhone
                        ? `Apri WhatsApp con ${item.athleteName} (${item.athletePhone})`
                        : 'Apri WhatsApp con il messaggio precompilato'
                    }
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyMessage(item)}
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                    title="Copia il messaggio pronto da inviare su WhatsApp / Telegram"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copia</span>
                  </button>

                  {isPendingPayment && item.payment && (
                    <button
                      type="button"
                      disabled={markingPaidId === item.payment.id}
                      onClick={() => {
                        if (item.payment) void handleMarkPaymentCollected(item.payment);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-black text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      title="Segna questo pagamento come incassato"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{markingPaidId === item.payment.id ? 'Salvo…' : 'Segna incassato'}</span>
                    </button>
                  )}

                  {item.ruleType === 'program_ending' && item.athleteId && (
                    <button
                      type="button"
                      onClick={() => onNavigate('schede', item.athleteId || undefined)}
                      className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-[11px] cursor-pointer"
                    >
                      Apri scheda
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void persistActionState(item, 'snoozed')}
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                    title="Rimanda questo avviso di 3 giorni"
                  >
                    <Clock className="w-3 h-3" />
                    <span>3 gg</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void persistActionState(item, 'handled')}
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-amber-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                    title="Segna come gestito"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Gestito</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
