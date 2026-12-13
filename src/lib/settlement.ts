import { Currency, Expense, GroupMember, Settlement } from '@/types';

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
}

/**
 * Calcula saldos netos por moneda y las transferencias mínimas (greedy).
 * Los saldos se calculan en centavos enteros para evitar errores de coma flotante.
 * Los pagos o splits de miembros que ya no existen NO se descartan: se
 * contabilizan igual y se muestran como "Miembro eliminado".
 */
export function calculateBalancesAndSettlements(
  members: GroupMember[],
  expenses: Expense[]
): GroupAccounts {
  const balancesByCurrency = {} as Record<Currency, Record<string, number>>;
  const totalsByCurrency = {} as Record<Currency, number>;
  const totalCents: Record<Currency, number> = { UYU: 0, USD: 0, ARS: 0, EUR: 0 };
  const memberMap = new Map(members.map((m) => [m.id, m]));

  CURRENCIES.forEach((curr) => {
    balancesByCurrency[curr] = {};
    members.forEach((m) => (balancesByCurrency[curr][m.id] = 0));
    totalsByCurrency[curr] = 0;
  });

  const ensure = (curr: Currency, memberId: string) => {
    if (balancesByCurrency[curr][memberId] === undefined) balancesByCurrency[curr][memberId] = 0;
  };

  // Trabajamos en centavos enteros.
  const cents = (n: number) => Math.round(Number(n) * 100);
  const netCents: Record<Currency, Record<string, number>> = {
    UYU: {},
    USD: {},
    ARS: {},
    EUR: {},
  };

  expenses.forEach((exp) => {
    const curr = exp.currency;
    totalCents[curr] += cents(exp.amount);
    netCents[curr][exp.paid_by_member_id] =
      (netCents[curr][exp.paid_by_member_id] || 0) + cents(exp.amount);

    exp.expense_splits?.forEach((split) => {
      netCents[curr][split.member_id] =
        (netCents[curr][split.member_id] || 0) - cents(split.amount_owed);
    });
  });

  CURRENCIES.forEach((curr) => {
    totalsByCurrency[curr] = totalCents[curr] / 100;
    Object.entries(netCents[curr]).forEach(([memberId, c]) => {
      ensure(curr, memberId);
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

      const from = memberMap.get(debtor.id) ?? { ...REMOVED_MEMBER, id: debtor.id, group_id: '' };
      const to = memberMap.get(creditor.id) ?? { ...REMOVED_MEMBER, id: creditor.id, group_id: '' };

      if (moved > 0) {
        settlements.push({ from, to, amount: moved / 100, currency: curr });
      }

      debtor.cents -= moved;
      creditor.cents -= moved;
      if (debtor.cents === 0) i++;
      if (creditor.cents === 0) j++;
    }
  });

  return { balancesByCurrency, settlements, totalsByCurrency };
}
