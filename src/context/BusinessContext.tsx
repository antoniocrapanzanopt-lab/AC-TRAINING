import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

const isCoachRole = (role?: string): boolean =>
  role === 'owner' || role === 'admin' || role === 'coach';
import {
  BusinessPayment,
  BusinessPaymentInput,
  BusinessExpense,
  BusinessExpenseInput,
  BusinessSettings,
  DEFAULT_BUSINESS_SETTINGS,
} from '../types/business';

interface BusinessResult {
  success: boolean;
  error?: string;
}

interface BusinessContextType {
  payments: BusinessPayment[];
  expenses: BusinessExpense[];
  settings: BusinessSettings;
  isLoading: boolean;
  migrationMissing: boolean;
  error: string | null;
  refreshBusinessData: () => Promise<void>;
  addPayment: (input: BusinessPaymentInput) => Promise<BusinessResult>;
  updatePayment: (id: string, input: Partial<BusinessPaymentInput>) => Promise<BusinessResult>;
  deletePayment: (id: string) => Promise<BusinessResult>;
  addExpense: (input: BusinessExpenseInput) => Promise<BusinessResult>;
  updateExpense: (id: string, input: Partial<BusinessExpenseInput>) => Promise<BusinessResult>;
  deleteExpense: (id: string) => Promise<BusinessResult>;
  saveSettings: (next: Omit<BusinessSettings, 'coach_id' | 'updated_at'>) => Promise<BusinessResult>;
}

const BusinessContext = createContext<BusinessContextType | undefined>(undefined);

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('does not exist')) ||
    Boolean(err.message?.includes('schema cache'))
  );
}

function normalizePayment(row: BusinessPayment): BusinessPayment {
  return {
    ...row,
    amount: Number(row.amount) || 0,
  };
}

function normalizeExpense(row: BusinessExpense): BusinessExpense {
  return {
    ...row,
    amount: Number(row.amount) || 0,
  };
}

function normalizeSettings(row: Partial<BusinessSettings> | null): BusinessSettings {
  if (!row) return DEFAULT_BUSINESS_SETTINGS;
  return {
    coach_id: row.coach_id,
    estimated_tax_rate: Number(row.estimated_tax_rate ?? DEFAULT_BUSINESS_SETTINGS.estimated_tax_rate),
    profitability_coeff: Number(row.profitability_coeff ?? DEFAULT_BUSINESS_SETTINGS.profitability_coeff),
    inps_rate: Number(row.inps_rate ?? DEFAULT_BUSINESS_SETTINGS.inps_rate),
    pos_fee_rate: Number(row.pos_fee_rate ?? DEFAULT_BUSINESS_SETTINGS.pos_fee_rate),
    monthly_goal: Number(row.monthly_goal ?? DEFAULT_BUSINESS_SETTINGS.monthly_goal),
    updated_at: row.updated_at,
  };
}

export const BusinessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [payments, setPayments] = useState<BusinessPayment[]>([]);
  const [expenses, setExpenses] = useState<BusinessExpense[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_BUSINESS_SETTINGS);
  const [isLoading, setIsLoading] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canAccess = Boolean(user && isCoachRole(user.role));

  const refreshBusinessData = useCallback(async () => {
    if (!canAccess) {
      setPayments([]);
      setExpenses([]);
      setSettings(DEFAULT_BUSINESS_SETTINGS);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [payRes, expRes, setRes] = await Promise.all([
        supabase
          .from('business_payments')
          .select('*')
          .order('payment_date', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('business_expenses')
          .select('*')
          .order('expense_date', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('business_settings')
          .select('*')
          .maybeSingle(),
      ]);

      if (
        isMissingTableError(payRes.error) ||
        isMissingTableError(expRes.error) ||
        isMissingTableError(setRes.error)
      ) {
        setMigrationMissing(true);
        setPayments([]);
        setExpenses([]);
        setSettings(DEFAULT_BUSINESS_SETTINGS);
        setIsLoading(false);
        return;
      }

      setMigrationMissing(false);

      if (payRes.error) throw payRes.error;
      if (expRes.error) throw expRes.error;
      if (setRes.error) throw setRes.error;

      setPayments(((payRes.data || []) as BusinessPayment[]).map(normalizePayment));
      setExpenses(((expRes.data || []) as BusinessExpense[]).map(normalizeExpense));
      setSettings(normalizeSettings((setRes.data as BusinessSettings | null) ?? null));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Errore nel caricamento dei dati Business';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [canAccess]);

  useEffect(() => {
    if (canAccess) {
      void refreshBusinessData();
    } else {
      setPayments([]);
      setExpenses([]);
      setSettings(DEFAULT_BUSINESS_SETTINGS);
    }
  }, [canAccess, refreshBusinessData]);

  const addPayment = useCallback(async (input: BusinessPaymentInput): Promise<BusinessResult> => {
    if (!canAccess || !user) return { success: false, error: 'Non autorizzato' };
    try {
      const { data, error: insErr } = await supabase
        .from('business_payments')
        .insert({
          coach_id: user.id,
          athlete_id: input.athlete_id || null,
          client_name: input.client_name.trim(),
          amount: Math.max(0, Number(input.amount) || 0),
          payment_date: input.payment_date,
          method: input.method,
          payment_type: input.payment_type,
          package_name: input.package_name?.trim() || null,
          status: input.status,
          notes: input.notes?.trim() || null,
        })
        .select('*')
        .single();

      if (insErr) throw insErr;

      const created = normalizePayment(data as BusinessPayment);
      setPayments((prev) =>
        [created, ...prev].sort((a, b) => b.payment_date.localeCompare(a.payment_date))
      );
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Errore salvataggio incasso' };
    }
  }, [canAccess, user]);

  const updatePayment = useCallback(async (id: string, input: Partial<BusinessPaymentInput>): Promise<BusinessResult> => {
    if (!canAccess) return { success: false, error: 'Non autorizzato' };
    try {
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (input.athlete_id !== undefined) payload.athlete_id = input.athlete_id || null;
      if (input.client_name !== undefined) payload.client_name = input.client_name.trim();
      if (input.amount !== undefined) payload.amount = Math.max(0, Number(input.amount) || 0);
      if (input.payment_date !== undefined) payload.payment_date = input.payment_date;
      if (input.method !== undefined) payload.method = input.method;
      if (input.payment_type !== undefined) payload.payment_type = input.payment_type;
      if (input.package_name !== undefined) payload.package_name = input.package_name?.trim() || null;
      if (input.status !== undefined) payload.status = input.status;
      if (input.notes !== undefined) payload.notes = input.notes?.trim() || null;

      const { data, error: updErr } = await supabase
        .from('business_payments')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (updErr) throw updErr;

      const updated = normalizePayment(data as BusinessPayment);
      setPayments((prev) =>
        prev
          .map((p) => (p.id === id ? updated : p))
          .sort((a, b) => b.payment_date.localeCompare(a.payment_date))
      );
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Errore aggiornamento incasso' };
    }
  }, [canAccess]);

  const deletePayment = useCallback(async (id: string): Promise<BusinessResult> => {
    if (!canAccess) return { success: false, error: 'Non autorizzato' };
    try {
      const { error: delErr } = await supabase
        .from('business_payments')
        .delete()
        .eq('id', id);
      if (delErr) throw delErr;
      setPayments((prev) => prev.filter((p) => p.id !== id));
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Errore eliminazione incasso' };
    }
  }, [canAccess]);

  const addExpense = useCallback(async (input: BusinessExpenseInput): Promise<BusinessResult> => {
    if (!canAccess || !user) return { success: false, error: 'Non autorizzato' };
    try {
      const { data, error: insErr } = await supabase
        .from('business_expenses')
        .insert({
          coach_id: user.id,
          description: input.description.trim(),
          category: input.category,
          amount: Math.max(0, Number(input.amount) || 0),
          expense_date: input.expense_date,
          is_recurring: Boolean(input.is_recurring),
          notes: input.notes?.trim() || null,
        })
        .select('*')
        .single();

      if (insErr) throw insErr;

      const created = normalizeExpense(data as BusinessExpense);
      setExpenses((prev) =>
        [created, ...prev].sort((a, b) => b.expense_date.localeCompare(a.expense_date))
      );
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Errore salvataggio spesa' };
    }
  }, [canAccess, user]);

  const updateExpense = useCallback(async (id: string, input: Partial<BusinessExpenseInput>): Promise<BusinessResult> => {
    if (!canAccess) return { success: false, error: 'Non autorizzato' };
    try {
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (input.description !== undefined) payload.description = input.description.trim();
      if (input.category !== undefined) payload.category = input.category;
      if (input.amount !== undefined) payload.amount = Math.max(0, Number(input.amount) || 0);
      if (input.expense_date !== undefined) payload.expense_date = input.expense_date;
      if (input.is_recurring !== undefined) payload.is_recurring = Boolean(input.is_recurring);
      if (input.notes !== undefined) payload.notes = input.notes?.trim() || null;

      const { data, error: updErr } = await supabase
        .from('business_expenses')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (updErr) throw updErr;

      const updated = normalizeExpense(data as BusinessExpense);
      setExpenses((prev) =>
        prev
          .map((e) => (e.id === id ? updated : e))
          .sort((a, b) => b.expense_date.localeCompare(a.expense_date))
      );
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Errore aggiornamento spesa' };
    }
  }, [canAccess]);

  const deleteExpense = useCallback(async (id: string): Promise<BusinessResult> => {
    if (!canAccess) return { success: false, error: 'Non autorizzato' };
    try {
      const { error: delErr } = await supabase
        .from('business_expenses')
        .delete()
        .eq('id', id);
      if (delErr) throw delErr;
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Errore eliminazione spesa' };
    }
  }, [canAccess]);

  const saveSettings = useCallback(
    async (next: Omit<BusinessSettings, 'coach_id' | 'updated_at'>): Promise<BusinessResult> => {
      if (!canAccess || !user) return { success: false, error: 'Non autorizzato' };
      try {
        const fullPayload = {
          coach_id: user.id,
          estimated_tax_rate: Math.min(100, Math.max(0, Number(next.estimated_tax_rate) || 0)),
          profitability_coeff: Math.min(100, Math.max(1, Number(next.profitability_coeff) || 100)),
          inps_rate: Math.min(100, Math.max(0, Number(next.inps_rate) || 0)),
          pos_fee_rate: Math.min(20, Math.max(0, Number(next.pos_fee_rate) || 0)),
          monthly_goal: Math.max(0, Number(next.monthly_goal) || 0),
          updated_at: new Date().toISOString(),
        };

        const { data, error: upsertErr } = await supabase
          .from('business_settings')
          .upsert(fullPayload, { onConflict: 'coach_id' })
          .select('*')
          .single();

        if (upsertErr) {
          // Fallback nel caso le colonne inps_rate / pos_fee_rate non siano ancora migrate
          if (upsertErr.code === '42703' || upsertErr.code === 'PGRST204') {
            const { data: legacyData, error: legacyErr } = await supabase
              .from('business_settings')
              .upsert(
                {
                  coach_id: fullPayload.coach_id,
                  estimated_tax_rate: fullPayload.estimated_tax_rate,
                  profitability_coeff: fullPayload.profitability_coeff,
                  monthly_goal: fullPayload.monthly_goal,
                  updated_at: fullPayload.updated_at,
                },
                { onConflict: 'coach_id' }
              )
              .select('*')
              .single();
            if (legacyErr) throw legacyErr;
            setSettings(
              normalizeSettings({
                ...(legacyData as Partial<BusinessSettings>),
                inps_rate: fullPayload.inps_rate,
                pos_fee_rate: fullPayload.pos_fee_rate,
              })
            );
            return { success: true };
          }
          throw upsertErr;
        }

        setSettings(normalizeSettings(data as Partial<BusinessSettings>));
        return { success: true };
      } catch (err: unknown) {
        return { success: false, error: err instanceof Error ? err.message : 'Errore salvataggio impostazioni' };
      }
    },
    [canAccess, user]
  );

  return (
    <BusinessContext.Provider
      value={{
        payments,
        expenses,
        settings,
        isLoading,
        migrationMissing,
        error,
        refreshBusinessData,
        addPayment,
        updatePayment,
        deletePayment,
        addExpense,
        updateExpense,
        deleteExpense,
        saveSettings,
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
};

export const useBusiness = (): BusinessContextType => {
  const ctx = useContext(BusinessContext);
  if (!ctx) {
    throw new Error('useBusiness must be used within a BusinessProvider');
  }
  return ctx;
};
