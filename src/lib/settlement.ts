import { Currency, Expense, GroupMember, Settlement } from '@/types';

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  UYU: '$',
  USD: 'US$',
  ARS: 'ARS$',
  EUR: '€',
};

export function formatMoney(amount: number, currency: Currency): string {
  return `${CURRENCY_SYMBOLS[currency]} ${amount.toLocaleString('es-UY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateBalancesAndSettlements(
  members: GroupMember[],
  expenses: Expense[]
): {
  balancesByCurrency: Record<Currency, Record<string, number>>;
  settlements: Settlement[];
  totalsByCurrency: Record<Currency, number>;
} {
  const currencies: Currency[] = ['UYU', 'USD', 'ARS', 'EUR'];
  const balancesByCurrency: Record<Currency, Record<string, number>> = {
    UYU: {},
    USD: {},
    ARS: {},
    EUR: {},
  };
  const totalsByCurrency: Record<Currency, number> = {
    UYU: 0,
    USD: 0,
    ARS: 0,
    EUR: 0,
  };

  currencies.forEach((curr) => {
    members.forEach((m) => {
      balancesByCurrency[curr][m.id] = 0;
    });
  });

  expenses.forEach((exp) => {
    const curr = exp.currency;
    totalsByCurrency[curr] = (totalsByCurrency[curr] || 0) + Number(exp.amount);

    if (balancesByCurrency[curr][exp.paid_by_member_id] !== undefined) {
      balancesByCurrency[curr][exp.paid_by_member_id] += Number(exp.amount);
    }

    exp.expense_splits?.forEach((split) => {
      if (balancesByCurrency[curr][split.member_id] !== undefined) {
        balancesByCurrency[curr][split.member_id] -= Number(split.amount_owed);
      }
    });
  });

  const settlements: Settlement[] = [];
  const memberMap = new Map(members.map((m) => [m.id, m]));

  currencies.forEach((curr) => {
    const debtors: { id: string; amount: number }[] = [];
    const creditors: { id: string; amount: number }[] = [];

    Object.entries(balancesByCurrency[curr]).forEach(([memberId, net]) => {
      const rounded = Math.round(net * 100) / 100;
      if (rounded < -0.01) debtors.push({ id: memberId, amount: Math.abs(rounded) });
      if (rounded > 0.01) creditors.push({ id: memberId, amount: rounded });
    });

    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    let i = 0;
    let j = 0;

    while (i < debtors.length && j < creditors.length) {
      const debtor = debtors[i];
      const creditor = creditors[j];
      const settledAmount = Math.min(debtor.amount, creditor.amount);

      const fromMember = memberMap.get(debtor.id);
      const toMember = memberMap.get(creditor.id);

      if (fromMember && toMember && settledAmount > 0.01) {
        settlements.push({
          from: fromMember,
          to: toMember,
          amount: Math.round(settledAmount * 100) / 100,
          currency: curr,
        });
      }

      debtor.amount -= settledAmount;
      creditor.amount -= settledAmount;

      if (debtor.amount < 0.01) i++;
      if (creditor.amount < 0.01) j++;
    }
  });

  return { balancesByCurrency, settlements, totalsByCurrency };
}
