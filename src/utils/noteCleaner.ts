/**
 * Utility per pulire e formattare le note esecutive degli esercizi.
 * Rimuove i dump tecnici grezzi (n_s, t_w, tut, rir, rir_target, target_weight, notes:, fine note., etc.)
 * ed elimina le frasi duplicate per mostrare solo le note cliniche/tecniche chiare.
 */
export function cleanExecutiveNotes(rawNotes?: string): string {
  if (!rawNotes) return '';
  let str = rawNotes;

  // 1. Rimuovi marcatori di fine nota e tag di raggruppamento (es. [GROUP:...], [SS:...], [JS:...], [CIRCUIT:...])
  str = str.replace(/fine note\.?/gi, ' ');
  str = str.replace(/\[(?:GROUP|SS|JS|CIRCUIT|HIIT):[^\]]+\]\s*/gi, ' ');

  // 2. Rimuovi prefissi/marche tecniche
  str = str.replace(/\b(n_s|t_w|rir|tut|rir_target|target_weight)\s*:\s*[^.]+(\.|$)/gi, ' ');
  str = str.replace(/\b(notes|n)\s*:\s*/gi, ' ');
  str = str.replace(/\bTUT:\s*[\d\-]+/gi, ' ');
  str = str.replace(/\bRIR\s*\d+\b/gi, ' ');
  str = str.replace(/\b\d+%\s*1RM\b/gi, ' ');
  str = str.replace(/\b\d-\d-\d-\d\b/g, ' ');

  // 3. Normalizza spazi e punteggiatura
  str = str.replace(/\s+/g, ' ').trim();

  // 4. Splitta in frasi e rimuovi duplicati
  const rawSentences = str
    .split(/(?<=\.|\!|\?)\s+/)
    .map(s => s.trim().replace(/^[\.,:;\s]+/, '').replace(/[\.,:;\s]+$/, ''))
    .filter(s => s.length > 2);

  const uniqueSentences: string[] = [];
  for (const sentence of rawSentences) {
    const lower = sentence.toLowerCase();
    // Ignora frasi troppo brevi o che sono puri resti di chiavi
    if (lower === 'notes' || lower === 'tut' || lower === 'rir' || lower.startsWith('t_w')) continue;
    
    if (!uniqueSentences.some(existing => existing.toLowerCase() === lower || existing.toLowerCase().includes(lower))) {
      uniqueSentences.push(sentence);
    }
  }

  if (uniqueSentences.length === 0) return '';
  
  return uniqueSentences
    .map(s => s.charAt(0).toUpperCase() + s.slice(1))
    .join('. ') + '.';
}

/**
 * Estrae l'eventuale tag di raggruppamento Super Serie / Jump Set / Circuito codificato nelle note (es. [GROUP:A] o [SS:1])
 */
export function extractGroupTagFromNotes(rawNotes?: string): { groupTag?: string; cleanNotes: string } {
  if (!rawNotes) return { cleanNotes: '' };
  const match = rawNotes.match(/\[(?:GROUP|SS|JS):([^\]]+)\]\s*/i);
  if (match) {
    const groupTag = match[1].trim() || undefined;
    const cleanNotes = rawNotes.replace(/\[(?:GROUP|SS|JS):[^\]]+\]\s*/gi, '').trim();
    return { groupTag, cleanNotes };
  }
  return { cleanNotes: rawNotes };
}

/**
 * Codifica il tag del gruppo Super Serie / Jump Set / Circuito nelle note per la persistenza sicura e retrocompatibile
 */
export function encodeGroupTagInNotes(cleanNotes?: string, groupTag?: string): string {
  const baseNotes = (cleanNotes || '').replace(/\[(?:GROUP|SS|JS):[^\]]+\]\s*/gi, '').trim();
  const cleanTag = groupTag?.trim();
  if (!cleanTag) return baseNotes;
  return `[GROUP:${cleanTag}] ${baseNotes}`.trim();
}

/**
 * Idrata il campo `group_tag` degli esercizi esclusivamente dai tag espliciti [GROUP:...], [SS:...], [JS:...]
 * salvati nelle note (o già presenti sull'oggetto).
 * Non applica euristiche automatiche su recuperi o testo delle note, così da rispettare sempre
 * le modifiche del coach quando scollega una Super Serie / Circuito.
 */
export function hydrateGroupTagsForExercises<T extends {
  id?: string;
  name?: string;
  notes?: string;
  group_tag?: string;
  order_label?: string;
  rest_seconds?: number;
  week_number?: number;
  day_name?: string;
  is_time_based?: boolean;
}>(exercises: T[]): T[] {
  if (!exercises || exercises.length === 0) return exercises;

  return exercises.map((ex) => {
    const { groupTag } = extractGroupTagFromNotes(ex.notes);
    return {
      ...ex,
      group_tag: ex.group_tag || groupTag,
    };
  });
}

/**
 * Estrae la configurazione Circuito/HIIT codificata nelle note (es. [CIRCUIT:3:90])
 */
export function extractCircuitConfigFromNotes(rawNotes?: string): {
  isCircuit: boolean;
  totalRounds: number;
  restBetweenRoundsSec: number;
  cleanNotes: string;
} {
  if (!rawNotes) {
    return { isCircuit: false, totalRounds: 3, restBetweenRoundsSec: 90, cleanNotes: '' };
  }
  const match = rawNotes.match(/\[(?:CIRCUIT|HIIT):(\d+):(\d+)\]\s*/i);
  if (match) {
    const totalRounds = parseInt(match[1], 10) || 3;
    const restBetweenRoundsSec = parseInt(match[2], 10) || 90;
    const cleanNotes = rawNotes.replace(match[0], '').trim();
    return {
      isCircuit: true,
      totalRounds,
      restBetweenRoundsSec,
      cleanNotes,
    };
  }
  return { isCircuit: false, totalRounds: 3, restBetweenRoundsSec: 90, cleanNotes: rawNotes };
}

/**
 * Codifica o aggiorna/rimuove la configurazione Circuito/HIIT nelle note
 */
export function encodeCircuitConfigInNotes(
  cleanNotes?: string,
  isCircuit?: boolean,
  totalRounds: number = 3,
  restBetweenRoundsSec: number = 90
): string {
  let str = (cleanNotes || '').replace(/\[(?:CIRCUIT|HIIT):(\d+):(\d+)\]\s*/gi, '').trim();
  if (isCircuit) {
    str = `[CIRCUIT:${totalRounds}:${restBetweenRoundsSec}] ${str}`.trim();
  }
  return str;
}


