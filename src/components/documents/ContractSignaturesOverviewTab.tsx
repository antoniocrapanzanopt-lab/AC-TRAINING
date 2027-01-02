import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  ExternalLink,
  RefreshCw,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { useAthletes } from '../../context/AthletesContext';
import { useApp } from '../../context/AppContext';
import {
  fetchBatchContractStatus,
  AthleteContractSummary,
} from '../../services/contractService';
import { ContractSignatureModal } from '../contract/ContractSignatureModal';
import { Athlete } from '../../types';

type FilterStatus = 'all' | 'unsigned' | 'signed' | 'renewal';

interface ContractSignaturesOverviewTabProps {
  onCountsChange?: (counts: { active: number; signed: number; unsigned: number }) => void;
}

export const ContractSignaturesOverviewTab: React.FC<ContractSignaturesOverviewTabProps> = ({
  onCountsChange,
}) => {
  const { athletes, setSelectedAthleteId } = useAthletes();
  const { setActiveTab } = useApp();

  const [loading, setLoading] = useState(true);
  const [statusMap, setStatusMap] = useState<Record<string, AthleteContractSummary>>({});
  const [activeVersion, setActiveVersion] = useState<string>('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [previewAthlete, setPreviewAthlete] = useState<Athlete | null>(null);

  const activeAthletes = useMemo(
    () =>
      athletes
        .filter((a) => a.status === 'active')
        .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || '', 'it')),
    [athletes]
  );

  const activeIdsKey = useMemo(
    () => activeAthletes.map((a) => a.id).filter(Boolean).join(','),
    [activeAthletes]
  );

  const loadStatuses = async () => {
    setLoading(true);
    try {
      const ids = activeIdsKey ? activeIdsKey.split(',') : [];
      const res = await fetchBatchContractStatus(ids, true);
      setStatusMap(res.statusMap);
      setActiveVersion(res.activeTemplate.versionLabel);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const ids = activeIdsKey ? activeIdsKey.split(',') : [];
    if (ids.length === 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchBatchContractStatus(ids)
      .then((res) => {
        if (!cancelled) {
          setStatusMap(res.statusMap);
          setActiveVersion(res.activeTemplate.versionLabel);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeIdsKey]);

  const counts = useMemo(() => {
    let signed = 0;
    let unsigned = 0;
    let renewal = 0;
    for (const a of activeAthletes) {
      const st = statusMap[a.id];
      if (!st || !st.signed) {
        unsigned++;
      } else if (st.needsSignature) {
        renewal++;
      } else {
        signed++;
      }
    }
    return { active: activeAthletes.length, signed, unsigned, renewal };
  }, [activeAthletes, statusMap]);

  useEffect(() => {
    onCountsChange?.({
      active: counts.active,
      signed: counts.signed,
      unsigned: counts.unsigned + counts.renewal,
    });
  }, [counts, onCountsChange]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeAthletes
      .map((athlete) => {
        const st = statusMap[athlete.id];
        const state: 'signed' | 'renewal' | 'unsigned' = !st || !st.signed
          ? 'unsigned'
          : st.needsSignature
          ? 'renewal'
          : 'signed';
        return { athlete, st, state };
      })
      .filter(({ athlete, state }) => {
        if (filter !== 'all' && state !== filter) return false;
        if (q) {
          const hay = `${athlete.fullName} ${athlete.email || ''} ${athlete.phone || ''}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        const order = { unsigned: 0, renewal: 1, signed: 2 };
        if (order[a.state] !== order[b.state]) return order[a.state] - order[b.state];
        return (a.athlete.fullName || '').localeCompare(b.athlete.fullName || '', 'it');
      });
  }, [activeAthletes, statusMap, query, filter]);

  const openAthleteProfile = (athleteId: string) => {
    setSelectedAthleteId(athleteId);
    setActiveTab('atleti');
  };

  return (
    <div className="space-y-5">
      {/* KPI Compatti */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)]">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-cyan-400" /> Utenza Attiva
          </span>
          <span className="text-2xl font-black text-white font-mono mt-1 block">{counts.active}</span>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--color-panel)] border border-emerald-500/30">
          <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Firmato
          </span>
          <span className="text-2xl font-black text-emerald-400 font-mono mt-1 block">{counts.signed}</span>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--color-panel)] border border-rose-500/30">
          <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5" /> Non Firmato
          </span>
          <span className="text-2xl font-black text-rose-400 font-mono mt-1 block">{counts.unsigned}</span>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--color-panel)] border border-amber-500/30">
          <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> Da Rinnovare
          </span>
          <span className="text-2xl font-black text-amber-400 font-mono mt-1 block">{counts.renewal}</span>
        </div>
      </div>

      {/* Barra Filtri + Ricerca */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)]">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca atleta per nome, email o telefono..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'all', label: `Tutti (${counts.active})` },
              { id: 'unsigned', label: `Non firmati (${counts.unsigned})` },
              ...(counts.renewal > 0 ? [{ id: 'renewal' as const, label: `Da rinnovare (${counts.renewal})` }] : []),
              { id: 'signed', label: `Firmati (${counts.signed})` },
            ] as { id: FilterStatus; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                filter === item.id
                  ? 'bg-cyan-400 text-slate-950 font-black'
                  : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}

          <button
            type="button"
            onClick={loadStatuses}
            disabled={loading}
            title="Aggiorna stato firme"
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Elenco Utenza Attiva */}
      <div className="rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)] overflow-hidden shadow-xl">
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--color-panel-border)] flex items-center justify-between gap-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
            Stato Liberatoria &amp; Contratto ({rows.length})
          </span>
          {activeVersion && (
            <span className="text-[10px] text-slate-500 normal-case font-semibold">
              Versione attiva: <strong className="text-slate-300">{activeVersion}</strong>
            </span>
          )}
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
            Caricamento stato firme dell&apos;utenza attiva...
          </div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Nessun atleta trovato con i filtri selezionati.
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-panel-border)]">
            {rows.map(({ athlete, st, state }) => {
              const formattedDate = st?.signedAt
                ? new Date(st.signedAt).toLocaleDateString('it-IT')
                : null;

              return (
                <div
                  key={athlete.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-900/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-black shrink-0 border ${
                        state === 'signed'
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : state === 'renewal'
                          ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                      }`}
                    >
                      {(athlete.firstName?.charAt(0) || athlete.fullName?.charAt(0) || 'A').toUpperCase()}
                      {(athlete.lastName?.charAt(0) || '').toUpperCase()}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-black text-white truncate">
                          {athlete.fullName}
                        </span>
                        {state === 'signed' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle2 className="w-3 h-3" /> Firmato
                          </span>
                        ) : state === 'renewal' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-400 border border-amber-500/30">
                            <AlertTriangle className="w-3 h-3" /> Da rinnovare
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-400 border border-rose-500/30">
                            <XCircle className="w-3 h-3" /> Non firmato
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap mt-0.5">
                        {athlete.email && <span className="truncate">{athlete.email}</span>}
                        {formattedDate && (
                          <span className="text-slate-500">
                            · Firmato il {formattedDate}
                            {st?.contractVersion ? ` (v. ${st.contractVersion})` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {st?.signed && (
                      <button
                        type="button"
                        onClick={() => setPreviewAthlete(athlete)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Visualizza / PDF</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openAthleteProfile(athlete.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Scheda</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modale PDF Firma in Sola Lettura */}
      {previewAthlete && (
        <ContractSignatureModal
          isOpen={true}
          onClose={() => setPreviewAthlete(null)}
          athleteId={previewAthlete.id}
          athleteName={previewAthlete.fullName}
          athleteBirthDate={previewAthlete.dateOfBirth}
          athleteBirthPlace={previewAthlete.city}
          athleteAddress={previewAthlete.address}
          athleteFiscalCode={previewAthlete.fiscalCode}
          readOnly={true}
        />
      )}
    </div>
  );
};
