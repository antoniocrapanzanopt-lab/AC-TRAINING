import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { MFASecurityStatusCard } from '../../components/auth/MFASecurityStatusCard';
import { MFAFactorsList } from '../../components/auth/MFAFactorsList';
import { MFASetup } from '../../components/auth/MFASetup';
import { MFAChallengeScreen } from '../../components/auth/MFAChallengeScreen';
import {
  isAAL2RequiredError,
  resolvePasswordUpdateGateState,
} from '../../lib/mfaEngine';
import {
  ShieldCheck,
  Info,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  ShieldAlert,
  Loader2,
} from 'lucide-react';

export const SecuritySettingsPage: React.FC = () => {
  const { mfa, refreshAuthProfile, updateUserPassword } = useAuth();
  const { showSuccess, showError } = useToast();
  const { mfaState } = mfa;
  const [showSetup, setShowSetup] = useState(false);

  // Stato cambio password da sessione autenticata (AAL2)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [requiresMfaModal, setRequiresMfaModal] = useState(false);

  const handleSetupComplete = async () => {
    setShowSetup(false);
    await refreshAuthProfile();
    await mfa.loadMFAStatus();
  };

  const passwordGateState = resolvePasswordUpdateGateState(mfaState);

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (passwordGateState === 'MFA_CHALLENGE_REQUIRED') {
      setRequiresMfaModal(true);
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError('La nuova password deve contenere almeno 6 caratteri.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('Le due password non corrispondono. Riprova.');
      return;
    }

    setIsSavingPassword(true);
    const { error } = await updateUserPassword(newPassword);

    if (error) {
      if (isAAL2RequiredError(error.message)) {
        await mfa.loadMFAStatus();
        setRequiresMfaModal(true);
        setIsSavingPassword(false);
        return;
      }

      const normalizedMsg = error.message.toLowerCase();
      const friendlyMsg = normalizedMsg.includes('different from the old password')
        ? 'La nuova password deve essere diversa da quella attuale.'
        : error.message || "Errore durante l'aggiornamento della password.";

      setPasswordError(friendlyMsg);
      showError('Errore Cambio Password', friendlyMsg);
      setIsSavingPassword(false);
      return;
    }

    setNewPassword('');
    setConfirmPassword('');
    setPasswordSuccess('Password aggiornata con successo.');
    showSuccess('Password Aggiornata', 'La nuova password del tuo account è stata salvata.');
    setIsSavingPassword(false);
  };

  if (requiresMfaModal) {
    return (
      <MFAChallengeScreen
        title="Conferma MFA Richiesta"
        subtitle="Inserisci il codice a 6 cifre della tua app Authenticator per autorizzare il cambio password."
        onSuccess={() => {
          setRequiresMfaModal(false);
          setPasswordError(null);
          void refreshAuthProfile();
        }}
        onCancel={() => setRequiresMfaModal(false)}
      />
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <ShieldCheck className="w-7 h-7 text-[var(--color-primary)]" />
          Sicurezza Account
        </h1>
      </div>

      <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
        <div className="text-sm text-blue-300">
          <p className="font-bold mb-1">Protezione Avanzata</p>
          <p>
            L'autenticazione a due fattori (MFA) aggiunge un livello di sicurezza vitale. 
            Per i Coach e gli Amministratori, l'MFA è <strong>obbligatoria</strong> e non può essere aggirata per accedere ai dati sensibili degli atleti.
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {showSetup ? (
          <div className="max-w-md mx-auto">
            <h2 className="text-lg font-bold text-white mb-4">Configurazione Nuovo Dispositivo</h2>
            <MFASetup 
              onComplete={handleSetupComplete} 
              onCancel={() => setShowSetup(false)} 
            />
          </div>
        ) : (
          <>
            <MFASecurityStatusCard 
              hasVerifiedFactors={mfaState.hasVerifiedFactors} 
              onSetupClick={() => setShowSetup(true)} 
            />

            {mfaState.hasVerifiedFactors && (
              <div className="bg-[var(--color-panel)] border border-[var(--color-panel-border)] rounded-2xl p-6">
                <h3 className="text-lg font-bold text-white mb-4">Dispositivi Authenticator Verificati</h3>
                <MFAFactorsList />
                
                <div className="mt-6 pt-6 border-t border-[var(--color-panel-border)] flex justify-end">
                  <button
                    onClick={() => setShowSetup(true)}
                    className="bg-slate-800 text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-slate-700 transition-colors"
                  >
                    + Aggiungi un altro dispositivo
                  </button>
                </div>
              </div>
            )}

            <div className="bg-[var(--color-panel)] border border-[var(--color-panel-border)] rounded-2xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/30 flex items-center justify-center text-[var(--color-primary)] shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">Password Account</h3>
                    <p className="text-xs text-slate-400">
                      Aggiorna la password del tuo account in modo sicuro con sessione protetta AAL2.
                    </p>
                  </div>
                </div>
              </div>

              <form onSubmit={handlePasswordChangeSubmit} className="space-y-4 max-w-lg">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Nuova Password (min. 6 caratteri)
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Inserisci la nuova password"
                      minLength={6}
                      required
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-900 border border-[var(--color-panel-border)] text-white text-sm focus:outline-none focus:border-[var(--color-primary)] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                      aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Conferma Nuova Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ripeti la nuova password"
                      minLength={6}
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-[var(--color-panel-border)] text-white text-sm focus:outline-none focus:border-[var(--color-primary)] transition-colors"
                    />
                  </div>
                </div>

                {passwordError && (
                  <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-start gap-2.5 text-red-400 text-xs">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-semibold">{passwordError}</span>
                  </div>
                )}

                {passwordSuccess && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-start gap-2.5 text-emerald-400 text-xs">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-semibold">{passwordSuccess}</span>
                  </div>
                )}

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={isSavingPassword}
                    className="inline-flex items-center justify-center gap-2 bg-[var(--color-primary)] text-black px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-[var(--color-primary-hover)] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingPassword ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Salvataggio...</span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4" />
                        <span>Aggiorna Password</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
