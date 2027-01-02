/**
 * Sistema di classificazione basato sui Gradi Cavallereschi (0–100) + Gradi Prestige (101–150).
 * I punti da 0 a 100 arrivano dall'Indice di Aderenza (ultimi 28 gg).
 * I punti da 101 a 150 arrivano dal Bonus Trofei (Badge di Sblocco permanenti, fino a +50 pt).
 */

export interface AdherenceRankConfig {
  id: string;
  name: string;
  minScore: number;
  maxScore: number;
  color: string;
  colorName: string;
  isPrestige?: boolean;
}

export const MAX_TOTAL_RANK_SCORE = 150;

export const ADHERENCE_RANKS: readonly AdherenceRankConfig[] = [
  { id: 'senza_stendardo', name: 'Senza Stendardo', minScore: 0, maxScore: 9, color: '#64748B', colorName: 'grafite' },
  { id: 'iniziato', name: 'Iniziato', minScore: 10, maxScore: 19, color: '#3B82F6', colorName: 'blu acciaio' },
  { id: 'scudiero', name: 'Scudiero', minScore: 20, maxScore: 29, color: '#38BDF8', colorName: 'azzurro' },
  { id: 'portastendardo', name: 'Portastendardo', minScore: 30, maxScore: 39, color: '#22D3EE', colorName: 'ciano' },
  { id: 'guardia', name: 'Guardia', minScore: 40, maxScore: 49, color: '#2DD4BF', colorName: 'turchese' },
  { id: 'cavaliere', name: 'Cavaliere', minScore: 50, maxScore: 59, color: '#34D399', colorName: 'smeraldo' },
  { id: 'cavaliere_giurato', name: 'Cavaliere Giurato', minScore: 60, maxScore: 69, color: '#84CC16', colorName: 'verde lime' },
  { id: 'cavaliere_onore', name: "Cavaliere d'Onore", minScore: 70, maxScore: 79, color: '#A3E635', colorName: 'lime chiaro' },
  { id: 'cavaliere_elite', name: "Cavaliere d'Élite", minScore: 80, maxScore: 89, color: '#F59E0B', colorName: 'ambra' },
  { id: 'maestro_armi', name: "Maestro d'Armi", minScore: 90, maxScore: 99, color: '#FACC15', colorName: 'oro' },
  { id: 'gran_maestro', name: 'Gran Maestro', minScore: 100, maxScore: 100, color: '#FDE047', colorName: 'oro brillante' },
  // ─── Fascia Prestige (101–150, sbloccabile con i Bonus Trofei) ───
  { id: 'leggenda', name: 'Leggenda', minScore: 101, maxScore: 114, color: '#67E8F9', colorName: 'platino glaciale', isPrestige: true },
  { id: 'campione_eterno', name: 'Campione Eterno', minScore: 115, maxScore: 129, color: '#FB923C', colorName: 'oro solare', isPrestige: true },
  { id: 'titano', name: 'Titano', minScore: 130, maxScore: 144, color: '#F43F5E', colorName: 'rubino imperiale', isPrestige: true },
  { id: 'immortale', name: 'Immortale', minScore: 145, maxScore: 150, color: '#E879F9', colorName: 'diamante prismatico', isPrestige: true },
] as const;

export interface AdherenceRankResult {
  isValid: boolean;
  score: number | null;
  rank: AdherenceRankConfig | null;
  nextRank: AdherenceRankConfig | null;
  pointsToNextRank: number | null;
  nextThreshold: number | null;
  nextRankMessage: string;
  pointsRemainingMessage: string;
  tooltipText: string;
  ariaLabel: string;
  isMaxRank: boolean;
}

/**
 * Calcola il grado cavalleresco / prestige associato a un punteggio (0–150).
 * Compatibile al 100% anche con punteggi puri 0–100.
 */
export function getAdherenceRank(adherence: number | null | undefined): AdherenceRankResult {
  if (adherence === null || adherence === undefined || isNaN(adherence)) {
    return {
      isValid: false,
      score: null,
      rank: null,
      nextRank: null,
      pointsToNextRank: null,
      nextThreshold: null,
      nextRankMessage: '',
      pointsRemainingMessage: '',
      tooltipText: 'Dati insufficienti per calcolare il grado',
      ariaLabel: 'Dati insufficienti',
      isMaxRank: false,
    };
  }

  const score = Math.min(MAX_TOTAL_RANK_SCORE, Math.max(0, Math.round(adherence)));

  const rankIndex = ADHERENCE_RANKS.findIndex(
    (r) => score >= r.minScore && score <= r.maxScore
  );

  const rank = rankIndex !== -1 ? ADHERENCE_RANKS[rankIndex] : ADHERENCE_RANKS[0];
  const isMaxRank = rank.id === 'immortale' || score >= 145;
  const nextRank = !isMaxRank && rankIndex < ADHERENCE_RANKS.length - 1 ? ADHERENCE_RANKS[rankIndex + 1] : null;

  const nextThreshold = nextRank ? nextRank.minScore : null;
  const pointsToNextRank = nextThreshold !== null ? Math.max(1, nextThreshold - score) : null;

  let nextRankMessage = '';
  let pointsRemainingMessage = '';

  if (nextRank && nextThreshold !== null && pointsToNextRank !== null) {
    nextRankMessage = `Prossimo rango: ${nextRank.name} a ${nextThreshold}`;
    pointsRemainingMessage =
      pointsToNextRank === 1
        ? `Manca 1 punto al rango ${nextRank.name}`
        : `Mancano ${pointsToNextRank} punti al rango ${nextRank.name}`;
  } else {
    nextRankMessage = 'Rango massimo raggiunto: Immortale';
    pointsRemainingMessage = 'Hai raggiunto la vetta assoluta!';
  }

  const tooltipText =
    nextRank && nextThreshold !== null && pointsToNextRank !== null
      ? `Rango: ${rank.name} (${score} pt) · ${pointsRemainingMessage} (Soglia: ${nextThreshold})`
      : `Rango: ${rank.name} (${score} pt) · Massimo rango raggiunto`;

  const ariaLabel =
    nextRank && nextThreshold !== null
      ? `Rango ${rank.name}, punteggio ${score}. Prossimo rango ${nextRank.name} a ${nextThreshold}.`
      : `Rango ${rank.name}, punteggio ${score}. Massimo rango raggiunto.`;

  return {
    isValid: true,
    score,
    rank,
    nextRank,
    pointsToNextRank,
    nextThreshold,
    nextRankMessage,
    pointsRemainingMessage,
    tooltipText,
    ariaLabel,
    isMaxRank,
  };
}
