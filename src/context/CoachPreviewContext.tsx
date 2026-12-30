import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';

interface CoachPreviewContextType {
  /** True SOLO se l'utente autenticato è Coach/Owner/Admin (MAI un atleta) */
  canUseCoachPreview: boolean;
  /** True quando il Coach sta visualizzando il Portale Atleta in anteprima sola lettura */
  isCoachPreview: boolean;
  /** ID dell'atleta attualmente in anteprima (sempre null per account atleta) */
  previewAthleteId: string | null;
  /** Apre l'anteprima del Portale Atleta per uno specifico atleta (no-op per gli atleti) */
  enterPreview: (athleteId: string) => void;
  /** Cambia l'atleta visualizzato durante l'anteprima (no-op per gli atleti) */
  setPreviewAthleteId: (athleteId: string) => void;
  /** Esce dall'anteprima e torna al gestionale Coach */
  exitPreview: () => void;
}

const CoachPreviewContext = createContext<CoachPreviewContextType | undefined>(undefined);

/**
 * Context strettamente in-memory per la modalità "Anteprima Cliente (Sola Lettura)" riservata al Coach.
 *
 * GARANZIE DI SICUREZZA:
 * 1. Stato tenuto SOLO in memoria React (mai salvato in localStorage o URL).
 * 2. Bloccato a monte sul ruolo autenticato: per qualsiasi utente con role === 'athlete'
 *    `canUseCoachPreview` e `isCoachPreview` sono sempre `false` e tutte le azioni sono no-op.
 * 3. Reset automatico al cambio utente o al logout.
 */
export const CoachPreviewProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [rawPreviewAthleteId, setRawPreviewAthleteId] = useState<string | null>(null);

  const canUseCoachPreview = Boolean(
    isAuthenticated &&
      user &&
      user.role !== 'athlete' &&
      (user.role === 'owner' || user.role === 'admin' || user.role === 'coach')
  );

  // Reset di sicurezza se cambia utente, scade la sessione o il ruolo diventa atleta
  useEffect(() => {
    if (!canUseCoachPreview) {
      setRawPreviewAthleteId(null);
    }
  }, [canUseCoachPreview, user?.id]);

  const enterPreview = useCallback(
    (athleteId: string) => {
      if (!canUseCoachPreview || !athleteId) return;
      setRawPreviewAthleteId(athleteId);
    },
    [canUseCoachPreview]
  );

  const setPreviewAthleteId = useCallback(
    (athleteId: string) => {
      if (!canUseCoachPreview || !athleteId) return;
      setRawPreviewAthleteId(athleteId);
    },
    [canUseCoachPreview]
  );

  const exitPreview = useCallback(() => {
    setRawPreviewAthleteId(null);
  }, []);

  const previewAthleteId = canUseCoachPreview ? rawPreviewAthleteId : null;
  const isCoachPreview = Boolean(canUseCoachPreview && previewAthleteId);

  const value = useMemo<CoachPreviewContextType>(
    () => ({
      canUseCoachPreview,
      isCoachPreview,
      previewAthleteId,
      enterPreview,
      setPreviewAthleteId,
      exitPreview,
    }),
    [canUseCoachPreview, isCoachPreview, previewAthleteId, enterPreview, setPreviewAthleteId, exitPreview]
  );

  return <CoachPreviewContext.Provider value={value}>{children}</CoachPreviewContext.Provider>;
};

export const useCoachPreview = (): CoachPreviewContextType => {
  const ctx = useContext(CoachPreviewContext);
  if (!ctx) {
    throw new Error('useCoachPreview deve essere usato dentro CoachPreviewProvider');
  }
  return ctx;
};
