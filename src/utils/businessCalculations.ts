import {
  BusinessPayment,
  BusinessExpense,
  BusinessSettings,
  BusinessPaymentMethod,
  BusinessPaymentType,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
} from '../types/business';

export interface MonthlyBusinessSummary {
  monthKey: string; // YYYY-MM
  collectedGross: number;
  posFeesTotal: number;
  netAfterPosFees: number;
  pendingAmount: number;
  refundedAmount: number;
  expensesTotal: number;
  estimatedSubstituteTax: number;
  estimatedInps: number;
  estimatedTaxes: number;
  estimatedNet: number;
  prevMonthCollected: number;
  deltaVsPrevPct: number | null;
  goalProgressPct: number;
  paymentsCount: number;
  posPaymentsCount: number;
  ytdCollected: number;
  ytdPosFees: number;
  ytdExpenses: number;
  ytdNet: number;
  monthlyAverageYtd: number;
}

export interface MonthlyChartPoint {
  monthKey: string;
  label: string;
  incassato: number;
  inAttesa: number;
  spese: number;
  netto: number;
}

export interface BreakdownItem {
  key: string;
  label: string;
  amount: number;
  count: number;
  pct: number;
}

export interface ClientKpiSummary {
  payingClientsMonth: number;
  totalUniqueClients: number;
  avgTicketMonth: number;
  avgLtv: number;
  renewalRevenuePct: number;
  newClientsRevenuePct: number;
  revenuePerActiveAthlete: number;
  topClients: Array<{
    key: string;
    athleteId: string | null;
    clientName: string;
    totalSpent: number;
    paymentsCount: number;
    lastPaymentDate: string;
    firstPaymentDate: string;
    monthsActive: number;
  }>;
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getPreviousMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function formatCurrencyEUR(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatMonthLabel(monthKey: string, short = false): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1, 1);
  return date.toLocaleDateString('it-IT', {
    month: short ? 'short' : 'long',
    year: short ? '2-digit' : 'numeric',
  });
}

export function computePosFee(amount: number, method: BusinessPaymentMethod, settings: BusinessSettings): number {
  if (method !== 'pos') return 0;
  const safeAmount = Math.max(0, amount);
  const feeRate = Math.min(20, Math.max(0, settings.pos_fee_rate)) / 100;
  return Number((safeAmount * feeRate).toFixed(2));
}

export function computeForfettarioBreakdown(grossAmount: number, settings: BusinessSettings): {
  taxableBase: number;
  substituteTax: number;
  inpsContribution: number;
  totalTaxes: number;
} {
  const safeGross = Math.max(0, grossAmount);
  const coeff = Math.min(100, Math.max(0, settings.profitability_coeff)) / 100;
  const taxRate = Math.min(100, Math.max(0, settings.estimated_tax_rate)) / 100;
  const inpsRate = Math.min(100, Math.max(0, settings.inps_rate)) / 100;

  const taxableBase = Number((safeGross * coeff).toFixed(2));
  const substituteTax = Number((taxableBase * taxRate).toFixed(2));
  const inpsContribution = Number((taxableBase * inpsRate).toFixed(2));
  const totalTaxes = Number((substituteTax + inpsContribution).toFixed(2));

  return { taxableBase, substituteTax, inpsContribution, totalTaxes };
}

export function computeEstimatedTaxes(grossAmount: number, settings: BusinessSettings): number {
  return computeForfettarioBreakdown(grossAmount, settings).totalTaxes;
}

export function calculateMonthlySummary(
  payments: BusinessPayment[],
  expenses: BusinessExpense[],
  settings: BusinessSettings,
  monthKey: string
): MonthlyBusinessSummary {
  const prevMonthKey = getPreviousMonthKey(monthKey);
  const targetYear = monthKey.slice(0, 4);

  let collectedGross = 0;
  let posFeesTotal = 0;
  let posPaymentsCount = 0;
  let pendingAmount = 0;
  let refundedAmount = 0;
  let paymentsCount = 0;
  let prevMonthCollected = 0;
  let ytdCollected = 0;
  let ytdPosFees = 0;

  for (const p of payments) {
    const mk = getMonthKey(p.payment_date);
    if (mk === monthKey) {
      if (p.status === 'incassato') {
        collectedGross += p.amount;
        paymentsCount += 1;
        if (p.method === 'pos') {
          posFeesTotal += computePosFee(p.amount, p.method, settings);
          posPaymentsCount += 1;
        }
      } else if (p.status === 'in_attesa') {
        pendingAmount += p.amount;
      } else if (p.status === 'rimborsato') {
        refundedAmount += p.amount;
      }
    }
    if (mk === prevMonthKey && p.status === 'incassato') {
      prevMonthCollected += p.amount;
    }
    if (p.payment_date.startsWith(targetYear) && p.status === 'incassato') {
      ytdCollected += p.amount;
      if (p.method === 'pos') {
        ytdPosFees += computePosFee(p.amount, p.method, settings);
      }
    }
  }

  let expensesTotal = 0;
  let ytdExpenses = 0;

  for (const e of expenses) {
    const mk = getMonthKey(e.expense_date);
    if (mk === monthKey) {
      expensesTotal += e.amount;
    }
    if (e.expense_date.startsWith(targetYear)) {
      ytdExpenses += e.amount;
    }
  }

  const taxBreakdown = computeForfettarioBreakdown(collectedGross, settings);
  const estimatedSubstituteTax = taxBreakdown.substituteTax;
  const estimatedInps = taxBreakdown.inpsContribution;
  const estimatedTaxes = taxBreakdown.totalTaxes;

  const netAfterPosFees = Number((collectedGross - posFeesTotal).toFixed(2));
  const estimatedNet = Number((collectedGross - posFeesTotal - expensesTotal - estimatedTaxes).toFixed(2));

  const ytdTaxes = computeEstimatedTaxes(ytdCollected, settings);
  const ytdNet = Number((ytdCollected - ytdPosFees - ytdExpenses - ytdTaxes).toFixed(2));

  const deltaVsPrevPct =
    prevMonthCollected > 0
      ? Math.round(((collectedGross - prevMonthCollected) / prevMonthCollected) * 100)
      : collectedGross > 0
      ? null
      : 0;

  const goalProgressPct =
    settings.monthly_goal > 0
      ? Math.min(100, Math.round((collectedGross / settings.monthly_goal) * 100))
      : 0;

  const monthsElapsed = Math.max(1, Number(monthKey.slice(5, 7)));
  const monthlyAverageYtd = Number((ytdCollected / monthsElapsed).toFixed(2));

  return {
    monthKey,
    collectedGross: Number(collectedGross.toFixed(2)),
    posFeesTotal: Number(posFeesTotal.toFixed(2)),
    netAfterPosFees,
    pendingAmount: Number(pendingAmount.toFixed(2)),
    refundedAmount: Number(refundedAmount.toFixed(2)),
    expensesTotal: Number(expensesTotal.toFixed(2)),
    estimatedSubstituteTax,
    estimatedInps,
    estimatedTaxes,
    estimatedNet,
    prevMonthCollected: Number(prevMonthCollected.toFixed(2)),
    deltaVsPrevPct,
    goalProgressPct,
    paymentsCount,
    posPaymentsCount,
    ytdCollected: Number(ytdCollected.toFixed(2)),
    ytdPosFees: Number(ytdPosFees.toFixed(2)),
    ytdExpenses: Number(ytdExpenses.toFixed(2)),
    ytdNet,
    monthlyAverageYtd,
  };
}

export function buildLast12MonthsSeries(
  payments: BusinessPayment[],
  expenses: BusinessExpense[],
  settings: BusinessSettings,
  referenceMonthKey: string
): MonthlyChartPoint[] {
  const [yStr, mStr] = referenceMonthKey.split('-');
  const endYear = Number(yStr);
  const endMonth = Number(mStr) - 1;

  const points: MonthlyChartPoint[] = [];

  for (let i = 11; i >= 0; i--) {
    const d = new Date(endYear, endMonth - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('it-IT', { month: 'short' }).replace('.', '');

    let incassato = 0;
    let inAttesa = 0;
    let spese = 0;

    for (const p of payments) {
      if (getMonthKey(p.payment_date) === key) {
        if (p.status === 'incassato') incassato += p.amount;
        else if (p.status === 'in_attesa') inAttesa += p.amount;
      }
    }

    for (const e of expenses) {
      if (getMonthKey(e.expense_date) === key) {
        spese += e.amount;
      }
    }

    const tasse = computeEstimatedTaxes(incassato, settings);
    const netto = Math.max(0, Number((incassato - spese - tasse).toFixed(2)));

    points.push({
      monthKey: key,
      label: label.charAt(0).toUpperCase() + label.slice(1),
      incassato: Number(incassato.toFixed(2)),
      inAttesa: Number(inAttesa.toFixed(2)),
      spese: Number(spese.toFixed(2)),
      netto,
    });
  }

  return points;
}

export function calculateMethodBreakdown(
  payments: BusinessPayment[],
  monthKey?: string
): BreakdownItem[] {
  const map = new Map<BusinessPaymentMethod, { amount: number; count: number }>();
  let total = 0;

  for (const p of payments) {
    if (p.status !== 'incassato') continue;
    if (monthKey && getMonthKey(p.payment_date) !== monthKey) continue;
    const prev = map.get(p.method) || { amount: 0, count: 0 };
    map.set(p.method, { amount: prev.amount + p.amount, count: prev.count + 1 });
    total += p.amount;
  }

  return Array.from(map.entries())
    .map(([key, v]) => ({
      key,
      label: PAYMENT_METHOD_LABELS[key],
      amount: Number(v.amount.toFixed(2)),
      count: v.count,
      pct: total > 0 ? Math.round((v.amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function calculateTypeBreakdown(
  payments: BusinessPayment[],
  monthKey?: string
): BreakdownItem[] {
  const map = new Map<BusinessPaymentType, { amount: number; count: number }>();
  let total = 0;

  for (const p of payments) {
    if (p.status !== 'incassato') continue;
    if (monthKey && getMonthKey(p.payment_date) !== monthKey) continue;
    const prev = map.get(p.payment_type) || { amount: 0, count: 0 };
    map.set(p.payment_type, { amount: prev.amount + p.amount, count: prev.count + 1 });
    total += p.amount;
  }

  return Array.from(map.entries())
    .map(([key, v]) => ({
      key,
      label: PAYMENT_TYPE_LABELS[key],
      amount: Number(v.amount.toFixed(2)),
      count: v.count,
      pct: total > 0 ? Math.round((v.amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function calculateClientKpis(
  payments: BusinessPayment[],
  activeAthletesCount: number,
  monthKey: string
): ClientKpiSummary {
  const clientMap = new Map<
    string,
    {
      key: string;
      athleteId: string | null;
      clientName: string;
      totalSpent: number;
      paymentsCount: number;
      lastPaymentDate: string;
      firstPaymentDate: string;
    }
  >();

  const monthClients = new Set<string>();
  let monthCollected = 0;
  let monthRenewalRevenue = 0;
  let monthNewRevenue = 0;

  for (const p of payments) {
    if (p.status !== 'incassato') continue;
    const clientKey = p.athlete_id || p.client_name.trim().toLowerCase();

    const existing = clientMap.get(clientKey);
    if (existing) {
      existing.totalSpent += p.amount;
      existing.paymentsCount += 1;
      if (p.payment_date > existing.lastPaymentDate) {
        existing.lastPaymentDate = p.payment_date;
      }
      if (p.payment_date < existing.firstPaymentDate) {
        existing.firstPaymentDate = p.payment_date;
      }
    } else {
      clientMap.set(clientKey, {
        key: clientKey,
        athleteId: p.athlete_id,
        clientName: p.client_name,
        totalSpent: p.amount,
        paymentsCount: 1,
        lastPaymentDate: p.payment_date,
        firstPaymentDate: p.payment_date,
      });
    }

    if (getMonthKey(p.payment_date) === monthKey) {
      monthClients.add(clientKey);
      monthCollected += p.amount;
      if (p.payment_type === 'rinnovo') {
        monthRenewalRevenue += p.amount;
      } else if (p.payment_type === 'nuovo') {
        monthNewRevenue += p.amount;
      }
    }
  }

  const allClients = Array.from(clientMap.values()).map((c) => {
    const start = new Date(c.firstPaymentDate);
    const end = new Date(c.lastPaymentDate);
    const diffMonths = Math.max(
      1,
      (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()) + 1
    );
    return {
      ...c,
      totalSpent: Number(c.totalSpent.toFixed(2)),
      monthsActive: diffMonths,
    };
  });

  allClients.sort((a, b) => b.totalSpent - a.totalSpent);

  const totalUniqueClients = allClients.length;
  const totalRevenueAllTime = allClients.reduce((sum, c) => sum + c.totalSpent, 0);
  const payingClientsMonth = monthClients.size;

  return {
    payingClientsMonth,
    totalUniqueClients,
    avgTicketMonth: payingClientsMonth > 0 ? Number((monthCollected / payingClientsMonth).toFixed(2)) : 0,
    avgLtv: totalUniqueClients > 0 ? Number((totalRevenueAllTime / totalUniqueClients).toFixed(2)) : 0,
    renewalRevenuePct: monthCollected > 0 ? Math.round((monthRenewalRevenue / monthCollected) * 100) : 0,
    newClientsRevenuePct: monthCollected > 0 ? Math.round((monthNewRevenue / monthCollected) * 100) : 0,
    revenuePerActiveAthlete:
      activeAthletesCount > 0 ? Number((monthCollected / activeAthletesCount).toFixed(2)) : 0,
    topClients: allClients.slice(0, 15),
  };
}
