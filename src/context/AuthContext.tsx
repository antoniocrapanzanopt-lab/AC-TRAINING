import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { User, AuthError } from '@supabase/supabase-js';
import { UserProfile, Organization, OrganizationMember, UserRole } from '../types';
import { getLocalOwnerProfile } from '../lib/ownerProfile';
import { getStorageItem, setStorageItem } from '../lib/storage';
import { hasPermission } from '../lib/permissionsMatrix';
import { supabase } from '../lib/supabase';
import { useMFA } from '../hooks/useMFA';
import { AuthScreenState } from '../lib/mfaEngine';

export interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  loading: boolean;
  authScreenState: AuthScreenState;
  mfa: ReturnType<typeof useMFA>;
  canViewFinancials: boolean;
  currentOrganization: Organization;
  members: OrganizationMember[];
  simulatedRole: UserRole;
  switchSimulatedRole: (role: UserRole) => void;
  addMember: (data: Omit<OrganizationMember, 'id' | 'organizationId'>) => OrganizationMember;
  updateMemberRole: (memberId: string, role: UserRole) => void;
  toggleFinancialVisibility: (memberId: string) => void;
  toggleMemberStatus: (memberId: string) => void;
  deleteMember: (memberId: string) => void;
  transferOwnership: (newOwnerMemberId: string) => boolean;
  loginAsOwner: () => void;
  loginWithCredentials: (email: string, password?: string) => Promise<{ error: Error | AuthError | null }>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ success: boolean; message: string }>;
  isPasswordRecovery: boolean;
  setIsPasswordRecovery: (val: boolean) => void;
  updateUserPassword: (newPassword: string) => Promise<{ error: Error | null }>;
  signUpAthlete: (email: string, password: string) => Promise<{ error: Error | AuthError | null }>;
  refreshAuthProfile: () => Promise<void>;
  markDisclaimerAsSeen: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_USER_CACHE_KEY = 'ac_auth_user_cache_v1';

const getCachedAuthUser = (): UserProfile | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTH_USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.id && parsed.role) {
      return parsed as UserProfile;
    }
  } catch {
    // fallback
  }
  return null;
};

const getDefaultMembers = (_orgId: string): OrganizationMember[] => {
  return [];
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => getCachedAuthUser());
  const [sessionUser, setSessionUser] = useState<User | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      const search = window.location.search || '';
      return hash.includes('type=recovery') || search.includes('type=recovery');
    }
    return false;
  });
  const mfa = useMFA();
  const [loading, setLoading] = useState<boolean>(() => !getCachedAuthUser());
  const [ownerProfile] = useState(() => getLocalOwnerProfile());
  const [simulatedRole, setSimulatedRole] = useState<UserRole>('owner');

  const currentOrganization: Organization = {
    id: 'org-demo-01',
    name: ownerProfile?.organizationName || 'Builder Athlete Manager Demo',
    code: 'DEMO-ORG-2026',
    createdAt: ownerProfile?.createdAt || new Date().toISOString(),
  };

  const [members, setMembers] = useState<OrganizationMember[]>(() => {
    const raw = getStorageItem<OrganizationMember[]>('builder_athlete_members', getDefaultMembers(currentOrganization.id));
    const demoEmails = [
      'marco.admin@example.com',
      'giuseppe.coach@example.com',
      'laura.frontdesk@example.com',
      'owner.demo@example.com',
    ];
    const filtered = (raw || []).filter(
      m => !demoEmails.includes(m.email.toLowerCase().trim()) && m.fullName.toLowerCase().trim() !== 'aa aa'
    );
    return filtered;
  });

  const persistMembers = useCallback((updated: OrganizationMember[]) => {
    setMembers(updated);
    setStorageItem('builder_athlete_members', updated);
  }, []);

  const checkUserRoleAndSet = useCallback(async (sessionUserArg: User | null | undefined) => {
    if (!sessionUserArg) {
      try {
        localStorage.removeItem(AUTH_USER_CACHE_KEY);
      } catch (_) {}
      setUser(null);
      setSessionUser(null);
      setLoading(false);
      return;
    }
    setSessionUser(sessionUserArg);
    
    const email = sessionUserArg.email;
    if (!email) {
      try {
        localStorage.removeItem(AUTH_USER_CACHE_KEY);
      } catch (_) {}
      setUser(null);
      setLoading(false);
      return;
    }

    const localSeen = localStorage.getItem(`builder_athlete_disclaimer_seen_${sessionUserArg.id}`) === 'true';
    const metadataSeen = Boolean(sessionUserArg.user_metadata?.has_seen_disclaimer);

    const owner = getLocalOwnerProfile();
    const ownerEmail = owner?.email?.toLowerCase().trim();
    const currentEmail = email.toLowerCase().trim();

    // Se l'email è quella del proprietario/coach, assegna SEMPRE il ruolo 'owner' (Dashboard Coach)
    const isOwnerEmail = currentEmail === 'antonio.crapanzano' || currentEmail === 'antonio.crapanzanopt@gmail.com' || (ownerEmail && currentEmail === ownerEmail);

    if (isOwnerEmail) {
      const ownerUser: UserProfile = {
        id: sessionUserArg.id,
        name: owner?.fullName || sessionUserArg.user_metadata?.full_name || email.split('@')[0] || 'Coach',
        email: email,
        role: 'owner',
        canViewFinancials: true,
        hasSeenDisclaimer: localSeen || metadataSeen,
      };
      setUser(ownerUser);
      try {
        localStorage.setItem(AUTH_USER_CACHE_KEY, JSON.stringify(ownerUser));
      } catch (_) {}
      setLoading(false);
      return;
    }

    try {
      // Check if the user is an athlete
      try {
        await supabase.rpc('link_athlete_account');
      } catch (linkErr) {
        console.warn('[AuthContext] link_athlete_account notice:', linkErr);
      }

      const { data: athleteData } = await supabase
        .from('athletes')
        .select('id, first_name, last_name, auth_user_id')
        .or(`auth_user_id.eq.${sessionUserArg.id},email.ilike.${email.trim()}`)
        .maybeSingle();

      if (athleteData) {
        const athleteUser: UserProfile = {
          id: sessionUserArg.id,
          athleteId: athleteData.id,
          name: `${athleteData.first_name || ''} ${athleteData.last_name || ''}`.trim() || 'Atleta',
          email: email,
          role: 'athlete',
          canViewFinancials: false,
          hasSeenDisclaimer: localSeen || metadataSeen,
        };
        setUser(athleteUser);
        try {
          localStorage.setItem(AUTH_USER_CACHE_KEY, JSON.stringify(athleteUser));
        } catch (_) {}
      } else {
        const cachedUser = getCachedAuthUser();
        if (cachedUser && cachedUser.id === sessionUserArg.id) {
          setUser(cachedUser);
        } else if (!navigator.onLine) {
          console.warn('[AuthContext] Offline: preservata sessione locale senza logout forzato.');
        } else {
          console.warn('Security: utente non autorizzato, logout forzato.', email);
          await supabase.auth.signOut();
          try {
            localStorage.removeItem(AUTH_USER_CACHE_KEY);
          } catch (_) {}
          setUser(null);
          setSessionUser(null);
        }
      }
    } catch (err: unknown) {
      console.warn('Errore in checkUserRoleAndSet:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Timeout di sicurezza: non bloccare mai la schermata su "Caricamento in corso..." per più di 3 secondi
    const safetyTimeout = setTimeout(() => {
      setLoading(false);
    }, 3000);

    // 1. Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      checkUserRoleAndSet(session?.user).finally(() => {
        clearTimeout(safetyTimeout);
      });
    }).catch(() => {
      setLoading(false);
      clearTimeout(safetyTimeout);
    });

    // 2. Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      if (event === 'SIGNED_OUT') {
        try {
          localStorage.removeItem(AUTH_USER_CACHE_KEY);
        } catch (_) {}
        setIsPasswordRecovery(false);
        setUser(null);
        setSessionUser(null);
        setLoading(false);
        return;
      }
      if (session?.user) {
        await checkUserRoleAndSet(session.user);
        await mfa.loadMFAStatus();
      }
    });

    return () => {
      clearTimeout(safetyTimeout);
      subscription.unsubscribe();
    };
  }, [checkUserRoleAndSet, mfa.loadMFAStatus]);

  const markDisclaimerAsSeen = useCallback(async () => {
    if (!user) return;

    // Aggiornamento immediato dello stato locale in React
    setUser(prev => prev ? { ...prev, hasSeenDisclaimer: true } : null);

    // 1. Salva in localStorage per rendering istantaneo privo di ritardi di rete
    try {
      localStorage.setItem(`builder_athlete_disclaimer_seen_${user.id}`, 'true');
    } catch (e) {
      console.warn('localStorage non disponibile:', e);
    }

    // 2. Salva nei metadata dell'utente Supabase Auth (persistente sul cloud)
    try {
      await supabase.auth.updateUser({
        data: { has_seen_disclaimer: true },
      });
    } catch (e) {
      console.warn('Errore aggiornamento metadata utente Supabase:', e);
    }

    // 3. Salva nella tabella del DB Supabase (athletes per il profilo atleta)
    try {
      if (user.role === 'athlete' && user.athleteId) {
        await supabase.from('athletes').update({ has_seen_disclaimer: true } as Record<string, unknown>).eq('id', user.athleteId);
      }
    } catch {
      // Fallback se la colonna non è ancora stata creata sul DB via SQL
    }
  }, [user]);

  const refreshAuthProfile = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        await checkUserRoleAndSet(session.user);
      }
      await mfa.loadMFAStatus();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore nel refresh del profilo auth';
      console.error('Errore durante refreshAuthProfile:', msg);
    }
  }, [checkUserRoleAndSet, mfa.loadMFAStatus]);

  const switchSimulatedRole = useCallback((role: UserRole) => {
    setSimulatedRole(role);
  }, []);

  const addMember = useCallback((data: Omit<OrganizationMember, 'id' | 'organizationId'>): OrganizationMember => {
    const newMember: OrganizationMember = {
      ...data,
      id: `member-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      organizationId: currentOrganization.id,
    };
    const updated = [...members, newMember];
    persistMembers(updated);
    return newMember;
  }, [members, currentOrganization.id, persistMembers]);

  const updateMemberRole = useCallback((memberId: string, role: UserRole) => {
    const updated = members.map(m => m.id === memberId ? { ...m, role } : m);
    persistMembers(updated);
  }, [members, persistMembers]);

  const toggleFinancialVisibility = useCallback((memberId: string) => {
    const updated = members.map(m => m.id === memberId ? { ...m, canViewFinancials: !m.canViewFinancials } : m);
    persistMembers(updated);
  }, [members, persistMembers]);

  const toggleMemberStatus = useCallback((memberId: string) => {
    const updated = members.map(m => m.id === memberId ? { ...m, status: (m.status === 'active' ? 'inactive' : 'active') as 'active' | 'inactive' } : m);
    persistMembers(updated);
  }, [members, persistMembers]);

  const deleteMember = useCallback((memberId: string) => {
    const updated = members.filter(m => m.id !== memberId);
    persistMembers(updated);
  }, [members, persistMembers]);

  const transferOwnership = useCallback((_newOwnerMemberId: string): boolean => {
    return false; // Disabled for now in cloud version until fully refactored
  }, []);

  const loginAsOwner = () => {
    // Deprecated in real cloud version
  };

  const loginWithCredentials = async (email: string, password?: string) => {
    if (!password) return { error: new Error('Password obbligatoria') };
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error };
  };

  const signUpAthlete = async (email: string, password: string) => {
    // SICUREZZA: Whitelist check via RPC (bypassa le RLS in modo sicuro solo per controllo booleano)
    // Impedisce registrazioni non autorizzate.
    const { data: isEmailAllowed, error: rpcError } = await supabase
      .rpc('check_invite_email', { email_to_check: email.trim() });

    if (rpcError || !isEmailAllowed) {
      return { error: new Error('Email non autorizzata. Contatta il tuo coach.') };
    }

    const { error } = await supabase.auth.signUp({
      email,
      password,
    });
    return { error };
  };

  const logout = async () => {
    try {
      localStorage.removeItem(AUTH_USER_CACHE_KEY);
      // Pulisce eventuali cache di dati atleta/sessione lasciando intatte le preferenze visive (tema)
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (key.startsWith('ac_cached_') || key.startsWith('builder_athlete_disclaimer_seen_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch (_) {}
    setIsPasswordRecovery(false);
    setUser(null);
    setSessionUser(null);
    await supabase.auth.signOut();
  };

  const requestPasswordReset = async (email: string) => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { success: false, message: 'Inserisci un indirizzo email valido.' };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: window.location.origin,
    });
    if (error) {
      return { success: false, message: error.message };
    }
    return { 
      success: true, 
      message: 'Email di ripristino inviata con successo! Controlla la tua casella di posta (inclusa la cartella Spam) e clicca sul link sicuro per impostare la nuova password.' 
    };
  };

  const updateUserPassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (!error && isPasswordRecovery) {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    }
    return { error: error ? new Error(error.message) : null };
  };

  const activeCanViewFinancials = hasPermission(
    simulatedRole,
    'viewFinancials',
    user?.role === 'owner' ? true : !!user?.canViewFinancials
  );

  const authScreenState = useMemo(() => {
    // 1. Nessuna sessione attiva
    if (!sessionUser) return 'LOGIN';

    // 2. Se stiamo ancora caricando il profilo utente dal database, rimani in LOADING
    if (loading || !user) return 'LOADING';

    const realRole = user.role;
    const mfaRequired = realRole === 'owner' || realRole === 'admin';

    // 3. Se l'utente non ha un ruolo che richiede MFA obbligatoria (es. coach, atleta, receptionist)
    // Non bloccare mai con LOADING o SETUP_REQUIRED
    if (!mfaRequired) {
      if (mfa.mfaState.hasVerifiedFactors) {
        const isAal1 = mfa.mfaState.currentAAL === 'aal1' || mfa.mfaState.currentAAL === null;
        return isAal1 ? 'CHALLENGE_REQUIRED' : 'ALLOWED';
      }
      return 'ALLOWED';
    }

    // 4. Per owner/admin:
    // Se la sessione è già AAL2 (es. verificata dal token JWT), sblocca all'istante
    if (mfa.mfaState.currentAAL === 'aal2') {
      return 'ALLOWED';
    }

    // Se ha fattori registrati ed è AAL1, chiedi challenge
    if (mfa.mfaState.hasVerifiedFactors) {
      return 'CHALLENGE_REQUIRED';
    }

    // Se stiamo ancora verificando se ha fattori, mantieni LOADING
    if (mfa.mfaState.isLoading) {
      return 'LOADING';
    }

    // Altrimenti richiede setup
    return 'SETUP_REQUIRED';
  }, [user, sessionUser, loading, mfa.mfaState]);


  // Non mostrare l'app finché non controlliamo la sessione (se non c'è già un utente in cache)
  if (loading && !user) {
    return (
      <div className="h-screen w-screen bg-black flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Caricamento...
        </span>
      </div>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        authScreenState,
        mfa,
        canViewFinancials: activeCanViewFinancials,
        currentOrganization,
        members,
        simulatedRole,
        switchSimulatedRole,
        addMember,
        updateMemberRole,
        toggleFinancialVisibility,
        toggleMemberStatus,
        deleteMember,
        transferOwnership,
        loginAsOwner,
        loginWithCredentials,
        signUpAthlete,
        logout,
        requestPasswordReset,
        isPasswordRecovery,
        setIsPasswordRecovery,
        updateUserPassword,
        refreshAuthProfile,
        markDisclaimerAsSeen,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve essere utilizzato all\'interno di un AuthProvider');
  }
  return context;
};
