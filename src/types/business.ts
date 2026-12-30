export type BusinessPaymentMethod =
  | 'bonifico'
  | 'contanti'
  | 'stripe'
  | 'paypal'
  | 'satispay'
  | 'pos'
  | 'altro';

export type BusinessPaymentType =
  | 'nuovo'
  | 'rinnovo'
  | 'rata'
  | 'singolo'
  | 'altro';

export type BusinessPaymentStatus =
  | 'incassato'
  | 'in_attesa'
  | 'rimborsato';

export type BusinessExpenseCategory =
  | 'software'
  | 'ads'
  | 'affitto'
  | 'commercialista'
  | 'formazione'
  | 'attrezzatura'
  | 'altro';

export interface BusinessPayment {
  id: string;
  coach_id: string;
  athlete_id: string | null;
  client_name: string;
  amount: number;
  payment_date: string; // YYYY-MM-DD
  method: BusinessPaymentMethod;
  payment_type: BusinessPaymentType;
  package_name: string | null;
  status: BusinessPaymentStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface BusinessPaymentInput {
  athlete_id?: string | null;
  client_name: string;
  amount: number;
  payment_date: string;
  method: BusinessPaymentMethod;
  payment_type: BusinessPaymentType;
  package_name?: string | null;
  status: BusinessPaymentStatus;
  notes?: string | null;
}

export interface BusinessExpense {
  id: string;
  coach_id: string;
  description: string;
  category: BusinessExpenseCategory;
  amount: number;
  expense_date: string; // YYYY-MM-DD
  is_recurring: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface BusinessExpenseInput {
  description: string;
  category: BusinessExpenseCategory;
  amount: number;
  expense_date: string;
  is_recurring: boolean;
  notes?: string | null;
}

export interface BusinessSettings {
  coach_id?: string;
  estimated_tax_rate: number;
  profitability_coeff: number;
  inps_rate: number;
  pos_fee_rate: number;
  monthly_goal: number;
  updated_at?: string;
}

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  estimated_tax_rate: 15,
  profitability_coeff: 78,
  inps_rate: 26.07,
  pos_fee_rate: 1.89,
  monthly_goal: 5000,
};

export const PAYMENT_METHOD_LABELS: Record<BusinessPaymentMethod, string> = {
  bonifico: 'Bonifico',
  contanti: 'Contanti',
  stripe: 'Stripe',
  paypal: 'PayPal',
  satispay: 'Satispay',
  pos: 'POS / Carta',
  altro: 'Altro',
};

export const PAYMENT_TYPE_LABELS: Record<BusinessPaymentType, string> = {
  nuovo: 'Nuovo Cliente',
  rinnovo: 'Rinnovo',
  rata: 'Rata',
  singolo: 'Singolo',
  altro: 'Altro',
};

export const PAYMENT_STATUS_LABELS: Record<BusinessPaymentStatus, string> = {
  incassato: 'Incassato',
  in_attesa: 'In attesa',
  rimborsato: 'Rimborsato',
};

export const EXPENSE_CATEGORY_LABELS: Record<BusinessExpenseCategory, string> = {
  software: 'Software & App',
  ads: 'Pubblicità & Ads',
  affitto: 'Affitto / Palestra',
  commercialista: 'Commercialista',
  formazione: 'Formazione',
  attrezzatura: 'Attrezzatura',
  altro: 'Altro',
};
