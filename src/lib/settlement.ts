import { Currency, Expense, FundContribution, GroupMember, Settlement } from '@/types';
import { distributeCents } from '@/lib/split';

export const CURRENCIES: Currency[] = ['UYU', 'USD', 'ARS', 'EUR'];

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  UYU: '$',
  USD: 'US$',
  ARS: 'AR$',
  EUR: '€',
};

export function formatMoney(amount: number, currency: Currency): string {
  return `${CURRENCY_SYMBOLS[currency]} ${amount.toLocaleString('es-UY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const REMOVED_MEMBER: Omit<GroupMember, 'id'> = {
  group_id: '',
  user_id: null,
  display_name: 'Miembro eliminado',
  email: null,
  is_guest: true,
};

export interface GroupAccounts {
  balancesByCurrency: Record<Currency, Record<string, number>>;
  settlements: Settlement[];
  totalsByCurrency: Record<Currency, number>;
  fundByCurrency: Record<Currency, { contributed: number; spent: number; available: number }>;
}

const cents = (n: number) => Math.round(Number(n) * 100);

/**
 * Calcula saldos netos por moneda y las transferencias mínimas (greedy).
 *
 * - Todo se calcula en centavos enteros.
 * - Gastos normales: el pagador recibe el monto; cada participante debe su parte.
 * - Fondo común: los gastos pagados desde el fondo se reparten entre los miembros
 *   en proporción a lo que cada uno aportó. Así, quien aportó más queda como acreedor
 *   y quien aportó menos como deudor, aunque el gasto lo haya pagado el fondo.
 * - Pagos de miembros que ya no están en el grupo no se descartan ("Miembro eliminado").
 */
export function calculateBalancesAndSettlements(
  members: GroupMember[],
  expenses: Expense[],
  contributions: FundContribution[] = []
): GroupAccounts {
  const balancesByCurrency = {} as Record<Currency, Record<string, number>>;
  const totalsByCurrency = {} as Record<Currency, number>;
  const fundByCurrency = {} as GroupAccounts['fundByCurrency'];
  const memberMap = new Map(members.map((m) => [m.id, m]));

  const netCents: Record<Currency, Record<string, number>> = { UYU: {}, USD: {}, ARS: {}, EUR: {} };
  const totalCents: Record<Currency, number> = { UYU: 0, USD: 0, ARS: 0, EUR: 0 };
  const contribCents: Record<Currency, Record<string, number>> = { UYU: {}, USD: {}, ARS: {}, EUR: {} };
  const fundSpentCents: Record<Currency, number> = { UYU: 0, USD: 0, ARS: 0, EUR: 0 };

  contributions.forEach((c) => {
    contribCents[c.currency][c.member_id] = (contribCents[c.currency][c.member_id] || 0) + cents(c.amount);
  });

  expenses.forEach((exp) => {
    const curr = exp.currency;
    totalCents[curr] += cents(exp.amount);

    if (exp.paid_from_fund) {
      fundSpentCents[curr] += cents(exp.amount);
    } else if (exp.paid_by_member_id) {
      netCents[curr][exp.paid_by_member_id] =
        (netCents[curr][exp.paid_by_member_id] || 0) + cents(exp.amount);
    }

    exp.expense_splits?.forEach((split) => {
      netCents[curr][split.member_id] =
        (netCents[curr][split.member_id] || 0) - cents(split.amount_owed);
    });
  });

  CURRENCIES.forEach((curr) => {
    // Gasto del fondo repartido según aportes.
    const contributorIds = Object.keys(contribCents[curr]).filter((id) => contribCents[curr][id] > 0);
    if (fundSpentCents[curr] > 0 && contributorIds.length > 0) {
      const shares = distributeCents(
        fundSpentCents[curr] / 100,
        contributorIds.map((id) => contribCents[curr][id])
      );
      contributorIds.forEach((id, i) => {
        netCents[curr][id] = (netCents[curr][id] || 0) + Math.round(shares[i] * 100);
      });
    }

    const contributed = Object.values(contribCents[curr]).reduce((a, b) => a + b, 0);
    fundByCurrency[curr] = {
      contributed: contributed / 100,
      spent: fundSpentCents[curr] / 100,
      available: (contributed - fundSpentCents[curr]) / 100,
    };

    totalsByCurrency[curr] = totalCents[curr] / 100;

    balancesByCurrency[curr] = {};
    members.forEach((m) => (balancesByCurrency[curr][m.id] = 0));
    Object.entries(netCents[curr]).forEach(([memberId, c]) => {
      balancesByCurrency[curr][memberId] = c / 100;
    });
  });

  const settlements: Settlement[] = [];

  CURRENCIES.forEach((curr) => {
    const debtors: { id: string; cents: number }[] = [];
    const creditors: { id: string; cents: number }[] = [];

    Object.entries(netCents[curr]).forEach(([memberId, c]) => {
      if (c < 0) debtors.push({ id: memberId, cents: -c });
      if (c > 0) creditors.push({ id: memberId, cents: c });
    });

    debtors.sort((a, b) => b.cents - a.cents);
    creditors.sort((a, b) => b.cents - a.cents);

    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
      const debtor = debtors[i];
      const creditor = creditors[j];
      const moved = Math.min(debtor.cents, creditor.cents);

      const from = memberMap.get(debtor.id) ?? { ...REMOVED_MEMBER, id: debtor.id };
      const to = memberMap.get(creditor.id) ?? { ...REMOVED_MEMBER, id: creditor.id };

      if (moved > 0) {
        settlements.push({ from, to, amount: moved / 100, currency: curr });
      }

      debtor.cents -= moved;
      creditor.cents -= moved;
      if (debtor.cents === 0) i++;
      if (creditor.cents === 0) j++;
    }
  });

  return { balancesByCurrency, settlements, totalsByCurrency, fundByCurrency };
}
