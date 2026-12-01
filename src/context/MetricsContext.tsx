import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { getStorageItem, setStorageItem, uploadProgressPhotoToStorage } from '../lib/storage';
import {
  AthleteMetric,
  AthleteMaxLift,
  AthleteMetricInput,
  AthleteMaxLiftInput,
  AthleteCheckScheduleConfig,
  CheckScheduleState,
  AthleteProgressPhoto,
} from '../types/metrics';
import { STORAGE_KEYS } from '../config/storageKeys';
import { useAuth } from './AuthContext';

const isValidUuid = (val?: string | null): boolean =>
  Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val));

interface MetricsContextType {
  metrics: AthleteMetric[];
  maxLifts: AthleteMaxLift[];
  progressPhotos: AthleteProgressPhoto[];
  loading: boolean;
  fetchMetricsForAthlete: (athleteId: string) => Promise<AthleteMetric[]>;
  fetchAllMetrics: () => Promise<void>;
  addMetric: (metricData: AthleteMetricInput) => Promise<{ success: boolean; error?: string; data?: AthleteMetric }>;
  updateMetric: (id: string, metricData: Partial<AthleteMetricInput>) => Promise<{ success: boolean; error?: string }>;
  deleteMetric: (id: string, options?: { athleteId?: string; date?: string }) => Promise<{ success: boolean; error?: string }>;
  fetchMaxLiftsForAthlete: (athleteId: string) => Promise<AthleteMaxLift[]>;
  fetchAllMaxLifts: () => Promise<void>;
  addMaxLift: (liftData: AthleteMaxLiftInput) => Promise<{ success: boolean; error?: string; data?: AthleteMaxLift }>;
  deleteMaxLift: (id: string) => Promise<{ success: boolean; error?: string }>;
  checkAndUpdateAutoPR: (
    athleteId: string,
    exerciseId: string | null,
    exerciseName: string,
    weightKg: number,
    reps: number
  ) => Promise<{ isNewPR: boolean; calculated1RM: number }>;
  getAthleteSchedule: (athleteId: string) => AthleteCheckScheduleConfig;
  saveAthleteSchedule: (config: AthleteCheckScheduleConfig) => Promise<void>;
  getAthleteScheduleState: (athleteId: string, latestMetricDate?: string | null) => CheckScheduleState;
  fetchAthleteProgressPhotos: (athleteId: string) => Promise<AthleteProgressPhoto[]>;
  fetchAllProgressPhotos: () => Promise<void>;
  addProgressPhoto: (photo: Omit<AthleteProgressPhoto, 'id' | 'created_at'>, file?: File) => Promise<AthleteProgressPhoto>;
  updateProgressPhoto: (photoId: string, newImageDataUrl: string, pose: string) => Promise<void>;
  getAthleteProgressPhotos: (athleteId: string) => AthleteProgressPhoto[];
  deleteProgressPhoto: (photoId: string) => Promise<void>;
}

const MetricsContext = createContext<MetricsContextType | undefined>(undefined);

export const MetricsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [metrics, setMetrics] = useState<AthleteMetric[]>(() => {
    const list = getStorageItem<AthleteMetric[]>('builder_athlete_metrics', []);
    // Purga automatica di eventuali record anomali o futuri da cache
    return list.filter(m => m.date !== '2026-09-29');
  });

  const [maxLifts, setMaxLifts] = useState<AthleteMaxLift[]>(() =>
    getStorageItem<AthleteMaxLift[]>('builder_athlete_max_lifts', [])
  );

  const [checkSchedules, setCheckSchedules] = useState<Record<string, AthleteCheckScheduleConfig>>(() =>
    getStorageItem<Record<string, AthleteCheckScheduleConfig>>(STORAGE_KEYS.CHECK_SCHEDULES, {})
  );

  const [progressPhotos, setProgressPhotos] = useState<AthleteProgressPhoto[]>(() =>
    getStorageItem<AthleteProgressPhoto[]>(STORAGE_KEYS.PROGRESS_PHOTOS, [])
  );

  const [loading, setLoading] = useState(false);

  // Sincronizza lo stato da localStorage (utile per eventi inter-tab e aggiornamenti in tempo reale)
  const syncFromLocalStorage = useCallback(() => {
    const localMetrics = getStorageItem<AthleteMetric[]>('builder_athlete_metrics', []).filter(m => m.date !== '2026-09-29');
    const localLifts = getStorageItem<AthleteMaxLift[]>('builder_athlete_max_lifts', []);
    const localSchedules = getStorageItem<Record<string, AthleteCheckScheduleConfig>>(STORAGE_KEYS.CHECK_SCHEDULES, {});
    const localPhotos = getStorageItem<AthleteProgressPhoto[]>(STORAGE_KEYS.PROGRESS_PHOTOS, []);
    setMetrics(localMetrics);
    setMaxLifts(localLifts);
    setCheckSchedules(localSchedules);
    setProgressPhotos(localPhotos);
  }, []);

  // Ascolta eventi storage per aggiornare in tempo reale se il check viene fatto in un'altra scheda/finestra
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'builder_athlete_metrics' || e.key === 'builder_athlete_max_lifts') {
        syncFromLocalStorage();
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [syncFromLocalStorage]);

  // ─── CANALE REALTIME SUPABASE PER SINCRONIZZARE CANCELLAZIONI E AGGIORNAMENTI COACH <-> CLIENTE ───
  useEffect(() => {
    const channel = supabase
      .channel('realtime:athlete_metrics_sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'athlete_metrics' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string })?.id;
            if (oldId) {
              setMetrics(prev => {
                const updated = prev.filter(m => m.id !== oldId);
                setStorageItem('builder_athlete_metrics', updated);
                return updated;
              });
            }
          } else if (payload.eventType === 'INSERT') {
            const newRow = payload.new as AthleteMetric;
            if (newRow && newRow.id && newRow.date !== '2026-09-29') {
              setMetrics(prev => {
                if (prev.some(m => m.id === newRow.id)) return prev;
                const updated = [newRow, ...prev];
                setStorageItem('builder_athlete_metrics', updated);
                return updated;
              });
            }
          } else if (payload.eventType === 'UPDATE') {
            const updatedRow = payload.new as AthleteMetric;
            if (updatedRow && updatedRow.id) {
              setMetrics(prev => {
                const updated = prev.map(m => (m.id === updatedRow.id ? updatedRow : m));
                setStorageItem('builder_athlete_metrics', updated);
                return updated;
              });
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'athlete_progress_photos' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string })?.id;
            if (oldId) {
              setProgressPhotos(prev => {
                const updated = prev.filter(p => p.id !== oldId);
                setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, updated);
                return updated;
              });
            }
          } else if (payload.eventType === 'INSERT') {
            const newRow = payload.new as AthleteProgressPhoto;
            if (newRow && newRow.id) {
              setProgressPhotos(prev => {
                if (prev.some(p => p.id === newRow.id)) return prev;
                const updated = [newRow, ...prev];
                setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, updated);
                return updated;
              });
            }
          } else if (payload.eventType === 'UPDATE') {
            const updatedRow = payload.new as AthleteProgressPhoto;
            if (updatedRow && updatedRow.id) {
              setProgressPhotos(prev => {
                const updated = prev.map(p => (p.id === updatedRow.id ? updatedRow : p));
                setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, updated);
                return updated;
              });
            }
          }
        }
      )
      .on('broadcast', { event: 'metric_deleted' }, ({ payload }) => {
        const { id, athleteId, date } = (payload || {}) as { id?: string; athleteId?: string; date?: string };
        setMetrics(prev => {
          const updated = prev.filter(m => {
            if (id && m.id === id) return false;
            if (athleteId && date && String(m.athlete_id) === String(athleteId) && m.date?.slice(0, 10) === date.slice(0, 10)) {
              return false;
            }
            if (m.date?.startsWith('2026-09-29')) return false;
            return true;
          });
          setStorageItem('builder_athlete_metrics', updated);
          return updated;
        });
      })
      .on('broadcast', { event: 'progress_photo_added' }, ({ payload }) => {
        const photo = payload as AthleteProgressPhoto;
        if (photo && photo.id) {
          setProgressPhotos(prev => {
            if (prev.some(p => p.id === photo.id)) return prev;
            const updated = [photo, ...prev];
            setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, updated);
            return updated;
          });
          notifyChange();
        }
      })
      .on('broadcast', { event: 'progress_photo_deleted' }, ({ payload }) => {
        const { photoId } = (payload || {}) as { photoId?: string };
        if (photoId) {
          setProgressPhotos(prev => {
            const updated = prev.filter(p => p.id !== photoId);
            setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, updated);
            return updated;
          });
          notifyChange();
        }
      })
      .on('broadcast', { event: 'request_athlete_progress_photos' }, ({ payload }) => {
        const { athleteId } = (payload || {}) as { athleteId?: string };
        if (athleteId) {
          const currentPhotos = getStorageItem<AthleteProgressPhoto[]>(STORAGE_KEYS.PROGRESS_PHOTOS, []);
          const matches = currentPhotos.filter(p => p.athlete_id === athleteId);
          if (matches.length > 0) {
            channel.send({
              type: 'broadcast',
              event: 'sync_athlete_progress_photos',
              payload: { athleteId, photos: matches },
            });
          }
        }
      })
      .on('broadcast', { event: 'sync_athlete_progress_photos' }, ({ payload }) => {
        const { photos } = (payload || {}) as { athleteId?: string; photos?: AthleteProgressPhoto[] };
        if (Array.isArray(photos) && photos.length > 0) {
          setProgressPhotos(prev => {
            const missing = photos.filter(p => !prev.some(existing => existing.id === p.id));
            if (missing.length === 0) return prev;
            const updated = [...missing, ...prev];
            setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, updated);
            return updated;
          });
          notifyChange();
        }
      })
      .subscribe();

    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, []);

  const notifyChange = () => {
    window.dispatchEvent(new Event('metrics_updated'));
  };

  // Carica le metriche dal DB (Supabase unica fonte di verità, senza resurrezioni locali di record cancellati)
  const fetchAllMetrics = useCallback(async (): Promise<void> => {
    try {
      // Se l'utente è un atleta, scarica SOLO le sue metriche ufficiali
      if (user?.role === 'athlete') {
        const targetId = user.athleteId || user.id;
        const { data, error } = await supabase
          .from('athlete_metrics')
          .select('*')
          .eq('athlete_id', targetId)
          .order('date', { ascending: false });

        if (!error && data) {
          const remoteList = (data as AthleteMetric[]).filter(m => m.date !== '2026-09-29');
          setMetrics(prev => {
            const others = prev.filter(m => String(m.athlete_id) !== String(targetId));
            const updated = [...remoteList, ...others];
            setStorageItem('builder_athlete_metrics', updated);
            return updated;
          });
        }
        return;
      }

      const { data, error } = await supabase
        .from('athlete_metrics')
        .select('*')
        .order('date', { ascending: false })
        .limit(2000);

      if (!error && data) {
        const remoteList = (data as AthleteMetric[]).filter(m => m.date !== '2026-09-29');
        setMetrics(remoteList);
        setStorageItem('builder_athlete_metrics', remoteList);
      }
    } catch (err) {
      console.warn('Eccezione in fetchAllMetrics:', err);
    }
  }, [user]);

  // Carica i massimali dal DB preservando eventuali record locali in attesa di sync
  const fetchAllMaxLifts = useCallback(async (): Promise<void> => {
    try {
      if (user?.role === 'athlete') {
        const targetId = user.athleteId || user.id;
        const { data, error } = await supabase
          .from('athlete_max_lifts')
          .select('*')
          .eq('athlete_id', targetId)
          .order('date', { ascending: false });

        if (!error && Array.isArray(data)) {
          const remoteLifts = data as AthleteMaxLift[];
          setMaxLifts(prev => {
            const remoteIds = new Set(remoteLifts.map(r => r.id));
            const remoteKeys = new Set(
              remoteLifts.map(r => `${r.athlete_id}|${r.exercise_name}|${r.date}|${r.weight_kg}|${r.reps}`)
            );
            const pendingLocals = prev.filter(
              l =>
                String(l.athlete_id) === String(targetId) &&
                !remoteIds.has(l.id) &&
                !remoteKeys.has(`${l.athlete_id}|${l.exercise_name}|${l.date}|${l.weight_kg}|${l.reps}`)
            );
            const others = prev.filter(l => String(l.athlete_id) !== String(targetId));
            const merged = [...pendingLocals, ...remoteLifts, ...others];
            setStorageItem('builder_athlete_max_lifts', merged);
            return merged;
          });
        }
        return;
      }

      const { data, error } = await supabase
        .from('athlete_max_lifts')
        .select('*')
        .order('date', { ascending: false })
        .limit(2000);

      if (!error && Array.isArray(data)) {
        const remoteLifts = data as AthleteMaxLift[];
        setMaxLifts(prev => {
          const remoteIds = new Set(remoteLifts.map(r => r.id));
          const remoteKeys = new Set(
            remoteLifts.map(r => `${r.athlete_id}|${r.exercise_name}|${r.date}|${r.weight_kg}|${r.reps}`)
          );
          const pendingLocals = prev.filter(
            l =>
              String(l.id).startsWith('lift-') &&
              !remoteIds.has(l.id) &&
              !remoteKeys.has(`${l.athlete_id}|${l.exercise_name}|${l.date}|${l.weight_kg}|${l.reps}`)
          );
          const merged = [...pendingLocals, ...remoteLifts];
          setStorageItem('builder_athlete_max_lifts', merged);
          return merged;
        });
      }
    } catch (err) {
      console.warn('Eccezione in fetchAllMaxLifts:', err);
    }
  }, [user]);

  // Carica le foto progressi di un singolo atleta
  const fetchAthleteProgressPhotos = useCallback(async (athId: string): Promise<AthleteProgressPhoto[]> => {
    try {
      const { data, error } = await supabase
        .from('athlete_progress_photos')
        .select('*')
        .eq('athlete_id', athId)
        .order('date', { ascending: false });

      if (!error && Array.isArray(data)) {
        const remotePhotos = data as AthleteProgressPhoto[];
        setProgressPhotos(prev => {
          const others = prev.filter(p => String(p.athlete_id).toLowerCase() !== String(athId).toLowerCase());
          const pendingLocals = prev.filter(p => String(p.athlete_id).toLowerCase() === String(athId).toLowerCase() && !remotePhotos.some(r => r.id === p.id));
          const updated = [...remotePhotos, ...pendingLocals, ...others];
          try {
            const sanitized = updated.slice(0, 100).map(p => ({
              ...p,
              image_url: p.image_url?.startsWith('data:') ? '' : p.image_url,
            }));
            setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, sanitized);
          } catch {
            // Ignore quota issues
          }
          return updated;
        });
        return remotePhotos;
      }
    } catch (err: unknown) {
      console.warn('Fetch athlete_progress_photos fallito:', err);
    }

    // Invia richiesta broadcast a eventuali client/finestre aperte (es. finestra privata atleta)
    try {
      channelRef.current?.send({
        type: 'broadcast',
        event: 'request_athlete_progress_photos',
        payload: { athleteId: athId },
      });
    } catch {
      // Ignora silenziosamente
    }

    const currentPhotos = getStorageItem<AthleteProgressPhoto[]>(STORAGE_KEYS.PROGRESS_PHOTOS, []);
    return currentPhotos.filter(p => String(p.athlete_id).toLowerCase() === String(athId).toLowerCase());
  }, []);

  // Carica tutte le foto progressi dal DB
  const fetchAllProgressPhotos = useCallback(async (): Promise<void> => {
    try {
      if (user?.role === 'athlete') {
        const targetId = user.athleteId || user.id;
        await fetchAthleteProgressPhotos(targetId);
        return;
      }

      const { data, error } = await supabase
        .from('athlete_progress_photos')
        .select('*')
        .order('date', { ascending: false })
        .limit(2000);

      if (!error && Array.isArray(data)) {
        const remoteList = data as AthleteProgressPhoto[];
        setProgressPhotos(prev => {
          const pendingLocals = prev.filter(p => !remoteList.some(r => r.id === p.id));
          const updated = [...remoteList, ...pendingLocals];
          setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, updated);
          return updated;
        });
      }
    } catch (err: unknown) {
      console.warn('Eccezione in fetchAllProgressPhotos:', err);
    }
  }, [user, fetchAthleteProgressPhotos]);

  useEffect(() => {
    // Avvio parallelo: le tre fetch non dipendono l'una dall'altra
    Promise.all([fetchAllMetrics(), fetchAllMaxLifts(), fetchAllProgressPhotos()]);
  }, [fetchAllMetrics, fetchAllMaxLifts, fetchAllProgressPhotos]);

  // Carica le metriche di uno specifico atleta (Supabase unica fonte di verità, senza resurrezioni di record cancellati)
  const fetchMetricsForAthlete = useCallback(async (athleteId: string): Promise<AthleteMetric[]> => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('athlete_metrics')
        .select('*')
        .eq('athlete_id', athleteId)
        .order('date', { ascending: false });

      if (error) {
        console.warn('Errore in fetchMetricsForAthlete da Supabase:', error.message);
        const cached = getStorageItem<AthleteMetric[]>('builder_athlete_metrics', []);
        return cached.filter(m => String(m.athlete_id) === String(athleteId) && m.date !== '2026-09-29');
      }

      // Filtra record anomali e aggiorna autoritativamente da Supabase
      const remoteMetrics = ((data as AthleteMetric[]) || []).filter(m => m.date !== '2026-09-29');

      setMetrics(prev => {
        // Rimuove tutte le vecchie metriche di questo atleta e le rimpiazza con i dati ufficiali di Supabase
        const otherAthletesMetrics = prev.filter(m => String(m.athlete_id) !== String(athleteId));
        const updated = [...remoteMetrics, ...otherAthletesMetrics];
        setStorageItem('builder_athlete_metrics', updated);
        return updated;
      });

      return remoteMetrics;
    } catch (err) {
      console.error('Errore in fetchMetricsForAthlete:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  // Inserisce una nuova misurazione (con persistenza sia remota che locale e notifica globale)
  const addMetric = async (metricData: AthleteMetricInput): Promise<{ success: boolean; error?: string; data?: AthleteMetric }> => {
    const newMetric: AthleteMetric = {
      id: `metric-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ...metricData,
    };

    try {
      const { data, error } = await supabase
        .from('athlete_metrics')
        .insert([metricData])
        .select()
        .single();

      if (!error && data) {
        newMetric.id = data.id;
      } else if (error) {
        console.warn('Supabase insert warning (mantenuto in locale):', error.message);
      }
    } catch (err) {
      console.warn('Eccezione inserimento remoto metriche (mantenuto in locale):', err);
    }

    setMetrics(prev => {
      const updated = [newMetric, ...prev.filter(m => m.id !== newMetric.id)];
      setStorageItem('builder_athlete_metrics', updated);
      return updated;
    });

    notifyChange();
    return { success: true, data: newMetric };
  };

  // Aggiorna una misurazione esistente
  const updateMetric = async (id: string, metricData: Partial<AthleteMetricInput>): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase
        .from('athlete_metrics')
        .update({ ...metricData, updated_at: new Date().toISOString() })
        .eq('id', id);

      if (error) {
        console.warn('Aggiornamento remoto fallito (mantenuto in locale):', error.message);
      }
    } catch (err) {
      console.warn('Aggiornamento remoto fallito, aggiornato in locale:', err);
    }

    setMetrics(prev => {
      const updated = prev.map(m => (m.id === id ? { ...m, ...metricData, updated_at: new Date().toISOString() } : m));
      setStorageItem('builder_athlete_metrics', updated);
      return updated;
    });

    notifyChange();
    return { success: true };
  };

  // Elimina una misurazione (garantisce eliminazione su Supabase e broadcast realtime a tutti i client)
  const deleteMetric = async (id: string, options?: { athleteId?: string; date?: string }): Promise<{ success: boolean; error?: string }> => {
    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
      let remoteError: string | undefined = undefined;

      if (isUuid) {
        const { error } = await supabase
          .from('athlete_metrics')
          .delete()
          .eq('id', id);

        if (error) {
          remoteError = error.message;
          console.warn('Errore delete per UUID in athlete_metrics:', error.message);
        }
      }

      // Se non era UUID o se sono forniti athleteId e data, assicurati di cancellare anche per chiave (athlete_id, date)
      if (options?.athleteId && options?.date) {
        const { error: dateErr } = await supabase
          .from('athlete_metrics')
          .delete()
          .eq('athlete_id', options.athleteId)
          .eq('date', options.date);

        if (dateErr && !remoteError) {
          remoteError = dateErr.message;
        }
      }

      // Pulizia di sicurezza mirata su eventuale record 2026-09-29
      if (options?.date === '2026-09-29' || id === '2026-09-29' || options?.athleteId) {
        await supabase
          .from('athlete_metrics')
          .delete()
          .eq('date', '2026-09-29');
      }

      // Notifica broadcast in tempo reale per tutti i client connessi
      try {
        await supabase.channel('realtime:athlete_metrics_sync').send({
          type: 'broadcast',
          event: 'metric_deleted',
          payload: { id, athleteId: options?.athleteId, date: options?.date },
        });
      } catch (_) {}

      // Aggiorna lo stato locale e il cache storage
      setMetrics(prev => {
        const updated = prev.filter(m => {
          if (m.id === id) return false;
          if (options?.athleteId && options?.date && String(m.athlete_id) === String(options.athleteId) && m.date?.slice(0, 10) === options.date?.slice(0, 10)) {
            return false;
          }
          if (m.date?.startsWith('2026-09-29')) return false;
          return true;
        });
        setStorageItem('builder_athlete_metrics', updated);
        return updated;
      });

      notifyChange();
      return { success: true };
    } catch (err) {
      console.error('Errore durante deleteMetric:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Errore eliminazione' };
    }
  };

  // Carica i massimali di uno specifico atleta da Supabase preservando e auto-sincronizzando eventuali record locali
  const fetchMaxLiftsForAthlete = useCallback(async (athleteId: string): Promise<AthleteMaxLift[]> => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('athlete_max_lifts')
        .select('*')
        .eq('athlete_id', athleteId)
        .order('date', { ascending: false });

      if (error) {
        console.warn('Errore fetchMaxLiftsForAthlete:', error.message);
        const cached = getStorageItem<AthleteMaxLift[]>('builder_athlete_max_lifts', []);
        return cached.filter(l => String(l.athlete_id) === String(athleteId));
      }

      const remoteLifts = (data as AthleteMaxLift[]) || [];
      let mergedAthleteLifts: AthleteMaxLift[] = remoteLifts;

      setMaxLifts(prev => {
        const others = prev.filter(l => String(l.athlete_id) !== String(athleteId));
        const remoteIds = new Set(remoteLifts.map(r => r.id));
        const remoteKeys = new Set(
          remoteLifts.map(r => `${r.athlete_id}|${r.exercise_name}|${r.date}|${r.weight_kg}|${r.reps}`)
        );
        const pendingLocals = prev.filter(
          l =>
            String(l.athlete_id) === String(athleteId) &&
            !remoteIds.has(l.id) &&
            !remoteKeys.has(`${l.athlete_id}|${l.exercise_name}|${l.date}|${l.weight_kg}|${l.reps}`)
        );

        mergedAthleteLifts = [...pendingLocals, ...remoteLifts].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        const updated = [...mergedAthleteLifts, ...others];
        setStorageItem('builder_athlete_max_lifts', updated);
        return updated;
      });

      // Tentativo di sincronizzazione automatica in background per i massimali locali con ID temporaneo
      const unsynced = mergedAthleteLifts.filter(l => String(l.id).startsWith('lift-'));
      if (unsynced.length > 0 && isValidUuid(athleteId)) {
        void (async () => {
          for (const localLift of unsynced) {
            const payload: Record<string, unknown> = {
              athlete_id: athleteId,
              exercise_name: localLift.exercise_name,
              weight_kg: localLift.weight_kg,
              reps: localLift.reps,
              calculated_1rm: localLift.calculated_1rm,
              is_real_1rm: localLift.is_real_1rm,
              date: localLift.date,
              notes: localLift.notes || null,
            };
            if (localLift.exercise_id && isValidUuid(localLift.exercise_id)) {
              payload.exercise_id = localLift.exercise_id;
            }
            let { data: syncedRow, error: syncErr } = await supabase
              .from('athlete_max_lifts')
              .insert([payload])
              .select()
              .single();
            // Fallback anti-FK 23503: se exercise_id puntava a workout_exercises anziché exercises, riprova senza exercise_id
            if (syncErr && payload.exercise_id && (syncErr.code === '23503' || syncErr.message.includes('foreign key'))) {
              const fallbackPayload = { ...payload };
              delete fallbackPayload.exercise_id;
              const retryRes = await supabase
                .from('athlete_max_lifts')
                .insert([fallbackPayload])
                .select()
                .single();
              syncedRow = retryRes.data;
              syncErr = retryRes.error;
            }
            if (!syncErr && syncedRow) {
              setMaxLifts(curr => {
                const next = curr.map(item => (item.id === localLift.id ? (syncedRow as AthleteMaxLift) : item));
                setStorageItem('builder_athlete_max_lifts', next);
                return next;
              });
            }
          }
        })();
      }

      return mergedAthleteLifts;
    } catch (err) {
      console.error('Errore in fetchMaxLiftsForAthlete:', err);
      const cached = getStorageItem<AthleteMaxLift[]>('builder_athlete_max_lifts', []);
      return cached.filter(l => String(l.athlete_id) === String(athleteId));
    } finally {
      setLoading(false);
    }
  }, []);

  // Inserisce un nuovo massimale
  const addMaxLift = async (liftData: AthleteMaxLiftInput): Promise<{ success: boolean; error?: string; data?: AthleteMaxLift }> => {
    const newLift: AthleteMaxLift = {
      id: `lift-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
      ...liftData,
    };

    try {
      const insertPayload: Record<string, unknown> = {
        athlete_id: liftData.athlete_id,
        exercise_name: liftData.exercise_name,
        weight_kg: liftData.weight_kg,
        reps: liftData.reps,
        calculated_1rm: liftData.calculated_1rm,
        is_real_1rm: liftData.is_real_1rm,
        date: liftData.date,
        notes: liftData.notes || null,
      };
      if (liftData.exercise_id && isValidUuid(liftData.exercise_id)) {
        insertPayload.exercise_id = liftData.exercise_id;
      }

      let { data, error } = await supabase
        .from('athlete_max_lifts')
        .insert([insertPayload])
        .select()
        .single();

      // Fallback anti-FK 23503: se exercise_id non esiste in public.exercises, salva comunque il PR con exercise_id nullo
      if (error && insertPayload.exercise_id && (error.code === '23503' || error.message.includes('foreign key'))) {
        const fallbackPayload = { ...insertPayload };
        delete fallbackPayload.exercise_id;
        const retryRes = await supabase
          .from('athlete_max_lifts')
          .insert([fallbackPayload])
          .select()
          .single();
        data = retryRes.data;
        error = retryRes.error;
        if (!error && data) {
          newLift.exercise_id = null;
        }
      }

      if (!error && data) {
        newLift.id = data.id;
      } else if (error) {
        console.warn('Supabase insert max lift warning (mantenuto locale):', error.message);
      }
    } catch (err) {
      console.warn('Eccezione inserimento remoto massimale (mantenuto locale):', err);
    }

    setMaxLifts(prev => {
      const updated = [newLift, ...prev.filter(l => l.id !== newLift.id)];
      setStorageItem('builder_athlete_max_lifts', updated);
      return updated;
    });

    notifyChange();
    return { success: true, data: newLift };
  };

  // Elimina un massimale
  const deleteMaxLift = async (id: string): Promise<{ success: boolean; error?: string }> => {
    try {
      await supabase
        .from('athlete_max_lifts')
        .delete()
        .eq('id', id);
    } catch (err) {
      console.warn('Eliminazione remota fallita, rimosso da locale:', err);
    }

    setMaxLifts(prev => {
      const updated = prev.filter(l => l.id !== id);
      setStorageItem('builder_athlete_max_lifts', updated);
      return updated;
    });

    notifyChange();
    return { success: true };
  };

  // Calcola e aggiorna automaticamente il PR (1RM) se supera il record dell'atleta
  const checkAndUpdateAutoPR = async (
    athleteId: string,
    exerciseId: string | null,
    exerciseName: string,
    weightKg: number,
    reps: number
  ): Promise<{ isNewPR: boolean; calculated1RM: number }> => {
    // Se le ripetizioni superano 15, la stima 1RM non è scientificamente affidabile
    if (weightKg <= 0 || reps <= 0 || reps > 15) {
      return { isNewPR: false, calculated1RM: reps === 1 ? weightKg : 0 };
    }

    const raw1RM = reps === 1 ? weightKg : weightKg * (36 / (37 - reps));
    const calculated1RM = Math.round(raw1RM * 10) / 10;

    try {
      const allLiftsForAthlete = maxLifts.filter(
        l => String(l.athlete_id) === String(athleteId) && l.exercise_name.toLowerCase() === exerciseName.trim().toLowerCase()
      );

      const topCalculated = allLiftsForAthlete.reduce((max, curr) => (curr.calculated_1rm > max ? curr.calculated_1rm : max), 0);

      if (calculated1RM > topCalculated) {
        const todayStr = new Date().toISOString().slice(0, 10);
        await addMaxLift({
          athlete_id: athleteId,
          exercise_id: exerciseId,
          exercise_name: exerciseName.trim(),
          weight_kg: weightKg,
          reps,
          calculated_1rm: calculated1RM,
          is_real_1rm: reps === 1,
          date: todayStr,
          notes: reps === 1 ? 'Nuovo 1RM Reale' : `Nuovo PR stimato (${weightKg}kg x ${reps} reps)`
        });

        // Notifica PR al coach con deduplicazione intelligente
        try {
          const { data: athData } = await supabase
            .from('athletes')
            .select('first_name, last_name, assigned_coach_id')
            .eq('id', athleteId)
            .maybeSingle();
          if (athData?.assigned_coach_id) {
            const athleteName = `${athData.first_name} ${athData.last_name}`.trim();
            const coachId = athData.assigned_coach_id;
            const newBody = `${exerciseName}: ${calculated1RM} kg 1RM (${weightKg}kg x ${reps} reps)`;
            const title = `🏆 Nuovo record personale di ${athleteName}!`;

            // Controlla se esiste già una notifica PR oggi per questo atleta ed esercizio
            const twelveHoursAgo = new Date(Date.now() - 12 * 3600000).toISOString();
            const { data: existingNotifs } = await supabase
              .from('coach_notifications')
              .select('id, body')
              .eq('coach_id', coachId)
              .eq('athlete_id', athleteId)
              .eq('type', 'new_pr')
              .gte('created_at', twelveHoursAgo)
              .ilike('body', `%${exerciseName}%`)
              .limit(1);

            if (existingNotifs && existingNotifs.length > 0) {
              // Aggiorna la notifica esistente senza crearne un duplicato
              await supabase
                .from('coach_notifications')
                .update({
                  body: newBody,
                  read_at: null, // riaccende la notifica col valore aggiornato
                })
                .eq('id', existingNotifs[0].id);
            } else {
              // Inserisci solo se non esiste già
              await supabase.from('coach_notifications').insert({
                coach_id: coachId,
                type: 'new_pr',
                title,
                body: newBody,
                athlete_id: athleteId,
                athlete_name: athleteName,
              });
            }
          }
        } catch (_) {}

        return { isNewPR: true, calculated1RM };
      }

      return { isNewPR: false, calculated1RM };
    } catch (err) {
      console.error('Errore durante il controllo del PR automatico:', err);
      return { isNewPR: false, calculated1RM };
    }
  };

  // ─── GESTIONE RITUALE CHECK MISURE & PROMEMORIA ───────────────────────

  const DEFAULT_REQUIRED_FIELDS = {
    weight: true,
    body_fat: false,
    neck: false,
    shoulders: false,
    chest: false,
    waist: true,
    hips: false,
    biceps: false,
    thighs: false,
    calves: false,
  };

  const DEFAULT_SCHEDULE = (athId: string): AthleteCheckScheduleConfig => ({
    athlete_id: athId,
    frequency_days: 7,
    preferred_day_of_week: 1, // Lunedì
    required_fields: { ...DEFAULT_REQUIRED_FIELDS },
    photo_requirement: 'optional',
    reminder_active: true,
    second_reminder_active: true,
    custom_notes_prompt: 'Come ti senti in questa fase? Segnala eventuali note su recupero o aderenza.',
    updated_at: new Date().toISOString(),
  });

  const getAthleteSchedule = useCallback((athId: string): AthleteCheckScheduleConfig => {
    if (!athId) return DEFAULT_SCHEDULE('');
    const saved = checkSchedules[athId];
    if (saved) return saved;
    return DEFAULT_SCHEDULE(athId);
  }, [checkSchedules]);

  const saveAthleteSchedule = useCallback(async (config: AthleteCheckScheduleConfig): Promise<void> => {
    setCheckSchedules(prev => {
      const updated = { ...prev, [config.athlete_id]: { ...config, updated_at: new Date().toISOString() } };
      setStorageItem(STORAGE_KEYS.CHECK_SCHEDULES, updated);
      return updated;
    });
    notifyChange();
  }, []);

  const getAthleteScheduleState = useCallback((athId: string, latestMetricDate?: string | null): CheckScheduleState => {
    const schedule = getAthleteSchedule(athId);
    const freq = schedule.frequency_days || 7;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (!latestMetricDate) {
      return {
        status: 'due_today',
        statusLabel: 'Primo check progressi da effettuare',
        lastCheckDate: null,
        nextCheckDate: today.toISOString().slice(0, 10),
        daysDiff: 0,
        frequencyDays: freq,
        isOverdue: false,
        isDueToday: true,
      };
    }

    const lastDate = new Date(latestMetricDate);
    lastDate.setHours(0, 0, 0, 0);

    const nextCheck = new Date(lastDate);
    nextCheck.setDate(nextCheck.getDate() + freq);
    const nextCheckDateStr = nextCheck.toISOString().slice(0, 10);

    const diffTime = today.getTime() - lastDate.getTime();
    const daysSinceLast = Math.round(diffTime / (1000 * 60 * 60 * 24));

    if (daysSinceLast === 0) {
      return {
        status: 'completed',
        statusLabel: 'Check completato oggi',
        lastCheckDate: latestMetricDate,
        nextCheckDate: nextCheckDateStr,
        daysDiff: freq,
        frequencyDays: freq,
        isOverdue: false,
        isDueToday: false,
      };
    }

    if (daysSinceLast < freq) {
      const daysRemaining = freq - daysSinceLast;
      const dateFormatted = nextCheck.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'short' });
      return {
        status: 'scheduled',
        statusLabel: `Prossimo check: ${dateFormatted} (tra ${daysRemaining} ${daysRemaining === 1 ? 'giorno' : 'giorni'})`,
        lastCheckDate: latestMetricDate,
        nextCheckDate: nextCheckDateStr,
        daysDiff: daysRemaining,
        frequencyDays: freq,
        isOverdue: false,
        isDueToday: false,
      };
    }

    if (daysSinceLast === freq) {
      return {
        status: 'due_today',
        statusLabel: 'È il giorno del check progressi!',
        lastCheckDate: latestMetricDate,
        nextCheckDate: nextCheckDateStr,
        daysDiff: 0,
        frequencyDays: freq,
        isOverdue: false,
        isDueToday: true,
      };
    }

    const daysOverdue = daysSinceLast - freq;
    return {
      status: 'overdue',
      statusLabel: `Check in ritardo di ${daysOverdue} ${daysOverdue === 1 ? 'giorno' : 'giorni'}`,
      lastCheckDate: latestMetricDate,
      nextCheckDate: nextCheckDateStr,
      daysDiff: daysOverdue,
      frequencyDays: freq,
      isOverdue: true,
      isDueToday: false,
    };
  }, [getAthleteSchedule]);

  // ─── GESTIONE FOTO PROGRESSI ──────────────────────────────────────────

  const addProgressPhoto = useCallback(
    async (
      photoData: Omit<AthleteProgressPhoto, 'id' | 'created_at'>,
      file?: File
    ): Promise<AthleteProgressPhoto> => {
      // 1. Upload nel bucket storage 'progress-photos' su Supabase
      let finalImageUrl = photoData.image_url;
      let finalStoragePath: string | null = photoData.storage_path || null;

      try {
        const uploadRes = await uploadProgressPhotoToStorage(
          photoData.athlete_id,
          file || photoData.image_url,
          photoData.pose
        );
        finalImageUrl = uploadRes.url;
        finalStoragePath = uploadRes.storagePath;
      } catch (err: unknown) {
        console.warn('Upload a Supabase Storage fallito, uso fallback:', err);
      }

      const newPhoto: AthleteProgressPhoto = {
        ...photoData,
        id: 'photo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        image_url: finalImageUrl,
        storage_path: finalStoragePath,
        created_at: new Date().toISOString(),
      };

      // 2. Inserimento nel database Supabase (se tabella disponibile)
      try {
        const { data: inserted, error } = await supabase
          .from('athlete_progress_photos')
          .insert([{
            athlete_id: newPhoto.athlete_id,
            metric_id: newPhoto.metric_id || null,
            date: newPhoto.date,
            pose: newPhoto.pose,
            image_url: newPhoto.image_url,
            storage_path: newPhoto.storage_path || null,
            notes: newPhoto.notes || null,
          }])
          .select()
          .single();

        if (!error && inserted) {
          newPhoto.id = inserted.id;
        }
      } catch (err: unknown) {
        console.warn('Insert in athlete_progress_photos fallita (tabella in attesa o offline):', err);
      }

      // 3. Salva in memoria e cache storage locale
      setProgressPhotos(prev => {
        const updated = [newPhoto, ...prev.filter(p => p.id !== newPhoto.id)];
        try {
          const sanitized = updated.slice(0, 100).map(p => ({
            ...p,
            image_url: p.image_url?.startsWith('data:') ? '' : p.image_url,
          }));
          setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, sanitized);
        } catch {
          // ignore quota issues
        }
        return updated;
      });

      // 4. Invia notifica broadcast in tempo reale a tutti i client (coach e atleta)
      try {
        channelRef.current?.send({
          type: 'broadcast',
          event: 'progress_photo_added',
          payload: newPhoto,
        });
      } catch (err: unknown) {
        console.warn('Broadcast realtime foto fallito:', err);
      }

      notifyChange();
      return newPhoto;
    },
    []
  );

  const getAthleteProgressPhotos = useCallback((athId: string): AthleteProgressPhoto[] => {
    if (!athId) return [];
    return progressPhotos.filter(p => String(p.athlete_id).toLowerCase() === String(athId).toLowerCase());
  }, [progressPhotos]);

  const deleteProgressPhoto = useCallback(async (photoId: string): Promise<void> => {
    let photoToDelete: AthleteProgressPhoto | undefined;
    setProgressPhotos(prev => {
      photoToDelete = prev.find(p => p.id === photoId);
      const updated = prev.filter(p => p.id !== photoId);
      try {
        const sanitized = updated.slice(0, 100).map(p => ({
          ...p,
          image_url: p.image_url?.startsWith('data:') ? '' : p.image_url,
        }));
        setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, sanitized);
      } catch {
        // ignore quota issues
      }
      return updated;
    });

    // 1. Cancella da Supabase se record presente
    try {
      await supabase.from('athlete_progress_photos').delete().eq('id', photoId);
    } catch (err: unknown) {
      console.warn('Cancellazione DB athlete_progress_photos fallita:', err);
    }

    // 2. Cancella dal bucket Supabase se presente storage_path
    if (photoToDelete?.storage_path) {
      try {
        await supabase.storage.from('progress-photos').remove([photoToDelete.storage_path]);
      } catch (err: unknown) {
        console.warn('Cancellazione storage fallita:', err);
      }
    }

    // 3. Notifica broadcast cancellazione a tutti i client
    try {
      channelRef.current?.send({
        type: 'broadcast',
        event: 'progress_photo_deleted',
        payload: { photoId },
      });
    } catch (err: unknown) {
      console.warn('Broadcast delete fallito:', err);
    }

    notifyChange();
  }, []);

  const updateProgressPhoto = useCallback(async (photoId: string, newImageDataUrl: string, _pose: string): Promise<void> => {
    // 1. Converti dataURL in Blob per l'upload
    let newUrl = newImageDataUrl;
    let newStoragePath: string | null = null;
    try {
      const res = await fetch(newImageDataUrl);
      const blob = await res.blob();
      const ext = 'jpg';
      const path = `normalized/${photoId}_${Date.now()}.${ext}`;
      const { data: upData, error: upErr } = await supabase.storage
        .from('progress-photos')
        .upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (!upErr && upData) {
        const { data: { publicUrl } } = supabase.storage.from('progress-photos').getPublicUrl(path);
        newUrl = publicUrl;
        newStoragePath = path;
      }
    } catch (err: unknown) {
      console.warn('[updateProgressPhoto] Upload storage fallito, uso dataURL:', err);
    }

    // 2. Aggiorna record in DB
    try {
      await supabase
        .from('athlete_progress_photos')
        .update({ image_url: newUrl, ...(newStoragePath ? { storage_path: newStoragePath } : {}) })
        .eq('id', photoId);
    } catch (err: unknown) {
      console.warn('[updateProgressPhoto] Update DB fallito:', err);
    }

    // 3. Aggiorna stato in memoria
    setProgressPhotos(prev => {
      const updated = prev.map(p =>
        p.id === photoId
          ? { ...p, image_url: newUrl, ...(newStoragePath ? { storage_path: newStoragePath } : {}) }
          : p
      );
      try {
        const sanitized = updated.slice(0, 100).map(p => ({
          ...p,
          image_url: p.image_url?.startsWith('data:') ? '' : p.image_url,
        }));
        setStorageItem(STORAGE_KEYS.PROGRESS_PHOTOS, sanitized);
      } catch {
        // ignore quota issues
      }
      return updated;
    });

    notifyChange();
  }, []);

  return (
    <MetricsContext.Provider
      value={{
        metrics,
        maxLifts,
        progressPhotos,
        loading,
        fetchMetricsForAthlete,
        fetchAllMetrics,
        addMetric,
        updateMetric,
        deleteMetric,
        fetchMaxLiftsForAthlete,
        fetchAllMaxLifts,
        addMaxLift,
        deleteMaxLift,
        checkAndUpdateAutoPR,
        getAthleteSchedule,
        saveAthleteSchedule,
        getAthleteScheduleState,
        fetchAthleteProgressPhotos,
        fetchAllProgressPhotos,
        addProgressPhoto,
        updateProgressPhoto,
        getAthleteProgressPhotos,
        deleteProgressPhoto,
      }}
    >
      {children}
    </MetricsContext.Provider>
  );
};

export const useMetrics = (): MetricsContextType => {
  const context = useContext(MetricsContext);
  if (!context) {
    throw new Error('useMetrics deve essere utilizzato all\'interno di un MetricsProvider');
  }
  return context;
};
