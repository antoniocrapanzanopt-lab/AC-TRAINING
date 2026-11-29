import { User } from '@supabase/supabase-js';
import { MFAState, UserRole } from '../types';

export type AuthScreenState = 'LOADING' | 'LOGIN' | 'SETUP_REQUIRED' | 'CHALLENGE_REQUIRED' | 'ALLOWED';

export type PasswordUpdateGateState = 'LOADING' | 'MFA_CHALLENGE_REQUIRED' | 'READY';

/**
 * Pure function to determine whether an authenticated session (including a
 * PASSWORD_RECOVERY session) can update the user's password directly or must
 * first elevate from AAL1 to AAL2 via an MFA challenge.
 *
 * Supabase Auth rule:
 *  - When the user has any verified MFA factor (`hasVerifiedFactors === true`),
 *    `supabase.auth.updateUser({ password })` requires `currentAAL === 'aal2'`.
 *  - When no verified MFA factor exists, updating the password is allowed at AAL1.
 */
export const resolvePasswordUpdateGateState = (
  mfaState: Pick<MFAState, 'currentAAL' | 'hasVerifiedFactors' | 'isLoading'>
): PasswordUpdateGateState => {
  if (mfaState.currentAAL === 'aal2') {
    return 'READY';
  }

  if (mfaState.hasVerifiedFactors) {
    return 'MFA_CHALLENGE_REQUIRED';
  }

  if (mfaState.isLoading) {
    return 'LOADING';
  }

  return 'READY';
};

/**
 * Detects whether a Supabase Auth error indicates that an AAL2 MFA session
 * is required before updating email or password.
 */
export const isAAL2RequiredError = (message: string | null | undefined): boolean => {
  if (!message) return false;
  const normalized = message.toLowerCase();
  return normalized.includes('aal2') && (normalized.includes('mfa') || normalized.includes('password') || normalized.includes('email'));
};

/**
 * Pure function to determine the correct MFA and Auth Screen State.
 * Handles race conditions, loading states, and factor checks.
 *
 * Regola prodotto:
 *  - MFA obbligatoria: SOLO owner e admin
 *  - coach, receptionist, collaborator, athlete: NESSUN obbligo MFA
 */
export const resolveMFAAccessState = (
  sessionUser: User | null | undefined,
  mfaState: MFAState,
  role: UserRole
): AuthScreenState => {
  // 1. Nessuna sessione
  if (!sessionUser) return 'LOGIN';

  // 2. MFA richiesta solo per owner e admin (NON per coach)
  const mfaRequired = role === 'owner' || role === 'admin';

  // 3. Ruoli non obbligati all'MFA (coach, athlete, receptionist, collaborator, ecc.)
  if (!mfaRequired) {
    // Se ha fattori MFA registrati e verificati ma è su aal1, chiedi la challenge
    if (mfaState.hasVerifiedFactors) {
      const isAal1 = mfaState.currentAAL === 'aal1' || mfaState.currentAAL === null;
      return isAal1 ? 'CHALLENGE_REQUIRED' : 'ALLOWED';
    }
    return 'ALLOWED';
  }

  // 4. Ruoli con MFA obbligatoria (owner, admin)
  //    Se i dati MFA non sono ancora stati caricati, aspetta sempre
  if (mfaState.isLoading) return 'LOADING';

  const isAal1 = mfaState.currentAAL === 'aal1' || mfaState.currentAAL === null;

  if (mfaState.hasVerifiedFactors) {
    return isAal1 ? 'CHALLENGE_REQUIRED' : 'ALLOWED';
  }

  // Nessun fattore MFA verificato e ruolo richiede MFA: blocca su setup
  return 'SETUP_REQUIRED';
};
