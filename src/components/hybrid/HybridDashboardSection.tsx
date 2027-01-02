import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Activity,
  RefreshCw,
  Link2,
  Unlink,
  Plus,
  Upload,
  Trash2,
  Flame,
  HeartPulse,
  Timer,
  Route,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import {
  AthleteHybridConnection,
  HybridActivity,
} from '../../types/hybrid';
import {
  fetchAthleteHybridConnection,
  fetchAthleteHybridActivities,
  getStravaAuthUrl,
  exchangeStravaCode,
  disconnectStrava,
  syncStravaActivities,
  addManualHybridActivity,
  deleteManualHybridActivity,
  importParsedHybridActivity,
  computeHybridSummary,
  generateHybridRecommendations,
  formatPaceMinKm,
  formatDurationHuman,
  getSportLabelIt,
} from '../../services/hybridService';
import { parseEnduranceFile } from '../../utils/enduranceFileParser';
import { useToast } from '../../context/ToastContext';

interface HybridDashboardSectionProps {
  athleteId: string;
  isCoachView?: boolean;
  isReadOnlyPreview?: boolean;
}

const SPORT_OPTIONS = [
  { value: 'Run', label: 'Corsa' },
  { value: 'TrailRun', label: 'Trail Run' },
  { value: 'Ride', label: 'Bici' },
  { value: 'Rowing', label: 'Vogatore' },
  { value: 'Swim', label: 'Nuoto' },
  { value: 'Walk', label: 'Camminata' },
  { value: 'Workout', label: 'Condizionamento / Hyrox' },
];

export const HybridDashboardSection: React.FC<HybridDashboardSectionProps> = ({
  athleteId,
  isCoachView = false,
  isReadOnlyPreview = false,
}) => {
  const { showSuccess, showError, showWarning } = useToast();

  const [connection, setConnection] = useState<AthleteHybridConnection | null>(null);
  const [activities, setActivities] = useState<HybridActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [importingFile, setImportingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Form inserimento rapido manuale
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualSport, setManualSport] = useState('Run');
  const [manualDate, setManualDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [manualDistanceKm, setManualDistanceKm] = useState('');
  const [manualDurationMin, setManualDurationMin] = useState('');
  const [manualAvgHr, setManualAvgHr] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const loadData = useCallback(async () => {
    if (!athleteId) return;
    setLoading(true);
    try {
      const [conn, acts] = await Promise.all([
        fetchAthleteHybridConnection(athleteId),
        fetchAthleteHybridActivities(athleteId, 40),
      ]);
      setConnection(conn);
      setActivities(acts);
    } finally {
      setLoading(false);
    }
  }, [athleteId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Gestione automatica ritorno OAuth da Strava (?code=...&state=athleteId)
  useEffect(() => {
    if (isCoachView || isReadOnlyPreview || !athleteId || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    if (!code || state !== athleteId) return;

    // Rimuove subito i parametri dall'URL per evitare doppi exchange
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.replaceState({}, document.title, cleanUrl);

    setConnecting(true);
    exchangeStravaCode(athleteId, code)
      .then(async (res) => {
        if (res.success) {
          showSuccess('Strava collegato!', `Account ${res.displayName || ''} connesso con successo.`);
          await syncStravaActivities(athleteId, 30);
          await loadData();
        } else {
          showError('Errore collegamento Strava', res.error || 'Riprova tra poco.');
        }
      })
      .finally(() => setConnecting(false));
  }, [athleteId, isCoachView, isReadOnlyPreview, loadData, showSuccess, showError]);

  const summary = useMemo(() => computeHybridSummary(activities), [activities]);
  const recommendations = useMemo(
    () => generateHybridRecommendations(activities, summary),
    [activities, summary]
  );

  const handleConnectStrava = async () => {
    if (isReadOnlyPreview) {
      showWarning('Anteprima sola lettura', 'Non puoi collegare Strava per conto dell’atleta.');
      return;
    }
    setConnecting(true);
    try {
      const res = await getStravaAuthUrl(athleteId);
      if (res.url) {
        window.location.href = res.url;
      } else {
        showError(
          'Configurazione Strava mancante',
          res.error || 'Imposta STRAVA_CLIENT_ID e STRAVA_CLIENT_SECRET nei secrets di Supabase.'
        );
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await syncStravaActivities(athleteId, 30);
      if (res.success) {
        showSuccess('Sincronizzazione completata', `${res.syncedCount ?? 0} attività aggiornate da Strava.`);
        await loadData();
      } else {
        showError('Errore sincronizzazione', res.error || 'Impossibile sincronizzare.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Vuoi scollegare l’account Strava? Le attività già importate resteranno nello storico.')) {
      return;
    }
    const res = await disconnectStrava(athleteId);
    if (res.success) {
      showSuccess('Strava scollegato');
      setConnection(null);
    } else {
      showError('Errore', res.error || 'Impossibile scollegare Strava.');
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyPreview) {
      showWarning('Anteprima sola lettura', 'Non puoi aggiungere attività per conto dell’atleta.');
      return;
    }
    const durationVal = Number(manualDurationMin);
    if (!durationVal || durationVal <= 0) {
      showError('Durata obbligatoria', 'Inserisci la durata in minuti.');
      return;
    }

    setSavingManual(true);
    try {
      const res = await addManualHybridActivity({
        athlete_id: athleteId,
        name: manualName,
        sport_type: manualSport,
        start_date: manualDate,
        distance_km: Number(manualDistanceKm) || 0,
        duration_min: durationVal,
        average_hr: manualAvgHr ? Number(manualAvgHr) : null,
        notes: manualNotes,
      });
      if (res.success) {
        showSuccess('Attività Hybrid salvata');
        setShowManualForm(false);
        setManualName('');
        setManualDistanceKm('');
        setManualDurationMin('');
        setManualAvgHr('');
        setManualNotes('');
        await loadData();
      } else {
        showError('Errore salvataggio', res.error || 'Verifica che la migration Hybrid sia stata applicata.');
      }
    } finally {
      setSavingManual(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (isReadOnlyPreview) {
      showWarning('Anteprima sola lettura', 'Non puoi importare attività per conto dell’atleta.');
      return;
    }

    setImportingFile(true);
    try {
      const parsed = await parseEnduranceFile(file);
      const res = await importParsedHybridActivity(athleteId, parsed);
      if (res.success) {
        const km = Math.round((parsed.distance_m / 1000) * 10) / 10;
        const mins = Math.round(parsed.moving_time_s / 60);
        const hrPart = parsed.average_hr ? ` · ${parsed.average_hr} bpm` : '';
        showSuccess(
          `File .${parsed.sourceFormat.toUpperCase()} importato!`,
          `${getSportLabelIt(parsed.sport_type)}: ${km} km · ${mins} min${hrPart}`
        );
        await loadData();
      } else {
        showError('Errore salvataggio', res.error || 'Impossibile salvare l’attività importata.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore nella lettura del file.';
      showError('Importazione fallita', msg);
    } finally {
      setImportingFile(false);
    }
  };

  const handleDeleteManual = async (id: string) => {
    if (!window.confirm('Eliminare questa attività manuale?')) return;
    const res = await deleteManualHybridActivity(id);
    if (res.success) {
      setActivities((prev) => prev.filter((a) => a.id !== id));
      showSuccess('Attività eliminata');
    } else {
      showError('Errore', res.error || 'Impossibile eliminare.');
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ── 1. CARD CONNESSIONE STRAVA (Apple Watch / Garmin / Polar / Suunto) ── */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[var(--color-panel)] border border-[var(--color-panel-border)] shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
              connection
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500 dark:text-emerald-400'
                : 'bg-cyan-400/15 border-cyan-400/35 text-cyan-600 dark:text-cyan-400'
            }`}
          >
            <Activity className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black text-[var(--color-text)] tracking-tight">
                Hybrid &amp; Endurance
              </h3>
              {connection ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  Strava attivo
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
                  Non collegato
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              {connection
                ? `Collegato come ${connection.display_name || 'Atleta'}${
                    connection.last_synced_at
                      ? ` · Ultimo sync: ${new Date(connection.last_synced_at).toLocaleDateString('it-IT', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : ''
                  }`
                : 'Collega Strava per sincronizzare automaticamente Apple Watch, Garmin, Polar e Suunto.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {connection ? (
            <>
              <button
                type="button"
                onClick={handleSync}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-black text-xs transition-all cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Sincronizzo…' : 'Sincronizza'}</span>
              </button>
              {!isCoachView && !isReadOnlyPreview && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] hover:bg-rose-500/15 text-[var(--color-text-muted)] hover:text-rose-400 border border-[var(--color-border)] text-xs font-bold transition-colors cursor-pointer"
                  title="Scollega Strava"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Scollega</span>
                </button>
              )}
            </>
          ) : !isCoachView ? (
            <button
              type="button"
              onClick={handleConnectStrava}
              disabled={connecting}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-xs transition-all shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Link2 className="w-4 h-4" />
              <span>{connecting ? 'Connessione…' : 'Collega Strava'}</span>
            </button>
          ) : null}

          {!isReadOnlyPreview && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".gpx,.tcx"
                onChange={handleFileImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={importingFile}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-400/15 hover:bg-cyan-400/25 text-cyan-600 dark:text-cyan-300 border border-cyan-400/40 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                title="Importa un file .gpx o .tcx da Garmin, Apple Watch, Polar, Suunto o Strava"
              >
                <Upload className={`w-3.5 h-3.5 ${importingFile ? 'animate-pulse' : ''}`} />
                <span>{importingFile ? 'Importo…' : 'GPX / TCX'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowManualForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] hover:border-cyan-400/50 text-[var(--color-text)] border border-[var(--color-border)] text-xs font-bold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-cyan-400" />
                <span>Attività</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── FORM RAPIDO ATTIVITÀ MANUALE ── */}
      {showManualForm && (
        <form
          onSubmit={handleSaveManual}
          className="p-4 sm:p-5 rounded-2xl bg-[var(--color-panel)] border border-cyan-400/40 space-y-3 animate-in fade-in duration-150"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-cyan-500 dark:text-cyan-400">
              Registra attività endurance
            </h4>
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              placeholder="Titolo (es. Corsa Z2, Ripetute 1000m)"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-cyan-400"
            />
            <select
              value={manualSport}
              onChange={(e) => setManualSport(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-cyan-400"
            >
              {SPORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-cyan-400"
            />
            <input
              type="number"
              step="0.1"
              min="0"
              placeholder="Distanza (km)"
              value={manualDistanceKm}
              onChange={(e) => setManualDistanceKm(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] text-[var(--color-text)] font-mono focus:outline-none focus:border-cyan-400"
            />
            <input
              type="number"
              min="1"
              placeholder="Durata (min) *"
              value={manualDurationMin}
              onChange={(e) => setManualDurationMin(e.target.value)}
              required
              className="px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] text-[var(--color-text)] font-mono focus:outline-none focus:border-cyan-400"
            />
            <input
              type="number"
              min="40"
              max="230"
              placeholder="FC media (bpm, opz.)"
              value={manualAvgHr}
              onChange={(e) => setManualAvgHr(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] text-[var(--color-text)] font-mono focus:outline-none focus:border-cyan-400"
            />
          </div>

          <input
            type="text"
            placeholder="Note opzionali (sensazioni gambe, fatica, meteo...)"
            value={manualNotes}
            onChange={(e) => setManualNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] text-xs text-[var(--color-text)] focus:outline-none focus:border-cyan-400"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={savingManual}
              className="px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-black text-xs cursor-pointer disabled:opacity-60"
            >
              {savingManual ? 'Salvataggio…' : 'Salva Attività'}
            </button>
          </div>
        </form>
      )}

      {/* ── 2. KPI ULTIMI 7 GIORNI ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1">
            <Route className="w-3.5 h-3.5 text-cyan-400" /> Distanza (7 gg)
          </span>
          <span className="text-xl font-black font-mono text-[var(--color-text)] mt-1 block">
            {summary.totalKm7d} <span className="text-xs font-sans text-[var(--color-text-muted)]">km</span>
          </span>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1">
            <Timer className="w-3.5 h-3.5 text-amber-400" /> Tempo (7 gg)
          </span>
          <span className="text-xl font-black font-mono text-[var(--color-text)] mt-1 block">
            {formatDurationHuman(summary.totalMinutes7d * 60)}
          </span>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> Passo Corsa
          </span>
          <span className="text-lg sm:text-xl font-black font-mono text-[var(--color-text)] mt-1 block">
            {formatPaceMinKm(summary.avgPaceSecPerKm)}
          </span>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1">
            <HeartPulse className="w-3.5 h-3.5 text-rose-400" /> FC Media
          </span>
          <span className="text-xl font-black font-mono text-[var(--color-text)] mt-1 block">
            {summary.avgHr7d ?? '—'} <span className="text-xs font-sans text-[var(--color-text-muted)]">{summary.avgHr7d ? 'bpm' : ''}</span>
          </span>
        </div>
      </div>

      {/* ── 3. CONSIGLI & ADATTAMENTI HYBRID ── */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-black uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5 px-1">
          <Flame className="w-3.5 h-3.5 text-amber-400" /> Consigli Hybrid
        </h4>
        <div className="grid grid-cols-1 gap-2.5">
          {recommendations.map((rec) => {
            const Icon =
              rec.level === 'alert' || rec.level === 'warning'
                ? AlertTriangle
                : rec.level === 'positive'
                ? CheckCircle2
                : Info;
            const styleCls =
              rec.level === 'alert'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-400'
                : rec.level === 'warning'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                : rec.level === 'positive'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                : 'border-cyan-500/30 bg-[var(--color-panel)] text-cyan-400';

            return (
              <div
                key={rec.id}
                className={`p-3.5 sm:p-4 rounded-2xl border flex items-start gap-3 ${styleCls}`}
              >
                <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs sm:text-sm font-black text-[var(--color-text)]">{rec.title}</p>
                  <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">{rec.message}</p>
                  {rec.actionHint && (
                    <p className="text-[11px] font-bold text-amber-600 dark:text-amber-300 pt-0.5">
                      → {rec.actionHint}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── 4. STORICO ATTIVITÀ RECENTI ── */}
      <div className="rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between text-xs font-black uppercase tracking-wider text-[var(--color-text-muted)]">
          <span>Attività recenti ({activities.length})</span>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[var(--color-text-muted)]">
            Caricamento attività endurance…
          </div>
        ) : activities.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--color-text-muted)] px-4">
            Nessuna attività ancora registrata.
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border)]">
            {activities.map((act) => {
              const km = act.distance_m > 0 ? Math.round((act.distance_m / 1000) * 100) / 100 : 0;
              const pace = km > 0 ? act.moving_time_s / km : null;
              return (
                <div
                  key={act.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[var(--color-surface-strong)]/40 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-[var(--color-text)] truncate">
                        {act.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
                        {getSportLabelIt(act.sport_type)}
                      </span>
                      {act.provider === 'strava' && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-amber-400/15 text-amber-500 border border-amber-400/30">
                          Strava
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] flex items-center gap-2.5 flex-wrap font-mono">
                      <span>
                        {new Date(act.start_date).toLocaleDateString('it-IT', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                      {km > 0 && <span>· {km} km</span>}
                      <span>· {formatDurationHuman(act.moving_time_s)}</span>
                      {pace !== null && km >= 0.5 && <span>· {formatPaceMinKm(pace)}</span>}
                      {act.average_hr ? <span>· {Math.round(act.average_hr)} bpm</span> : null}
                    </div>
                    {act.notes && (
                      <p className="text-[11px] text-[var(--color-text-muted)] italic truncate">
                        “{act.notes}”
                      </p>
                    )}
                  </div>

                  {act.provider === 'manual' && !isReadOnlyPreview && (
                    <button
                      type="button"
                      onClick={() => handleDeleteManual(act.id)}
                      className="p-2 text-[var(--color-text-muted)] hover:text-rose-400 rounded-lg transition-colors cursor-pointer self-end sm:self-center shrink-0"
                      title="Elimina attività"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
