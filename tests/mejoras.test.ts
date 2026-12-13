import { describe, expect, it } from 'vitest';
import {
  calculateBalancesAndSettlements,
  calculatePairwiseDebts,
  spendingBreakdown,
} from '../src/lib/settlement';
import { splitByShares } from '../src/lib/split';
import { filterExpenses, isFiltering, EMPTY_FILTERS } from '../src/lib/filters';
import { buildExpensesCsv, csvField } from '../src/lib/csv';
import { Expense, FundContribution, GroupMember, Payment } from '../src/types';

const m = (id: string, name: string): GroupMember => ({
  id,
  group_id: 'g',
  user_id: null,
  display_name: name,
  email: null,
  is_guest: true,
});

const exp = (
  id: string,
  paidBy: string | null,
  amount: number,
  splits: [string, number][],
  extra: Partial<Expense> = {}
): Expense => ({
  id,
  group_id: 'g',
  title: id,
  amount,
  currency: 'UYU',
  paid_by_member_id: paidBy,
  paid_from_fund: false,
  split_type: 'exact',
  category: 'general',
  expense_date: '2026-01-01',
  created_at: '2026-01-01',
  expense_splits: splits.map(([member_id, amount_owed]) => ({ member_id, amount_owed })),
  ...extra,
});

const pay = (from: string, to: string, amount: number): Payment => ({
  id: `${from}-${to}`,
  group_id: 'g',
  from_member_id: from,
  to_member_id: to,
  amount,
  currency: 'UYU',
  note: null,
  paid_at: '2026-01-02',
  created_at: '2026-01-02',
});

describe('partes por cantidad', () => {
  it('reparte según partes y cierra el total en centavos', () => {
    const r = splitByShares(100, [
      { member_id: 'a', shares: 2 },
      { member_id: 'b', shares: 1 },
    ]);
    expect(r.map((x) => x.amount_owed)).toEqual([66.67, 33.33]);
    expect(r.reduce((s, x) => s + x.amount_owed, 0)).toBeCloseTo(100, 2);
  });
});

describe('pagos registrados', () => {
  const members = [m('a', 'Ana'), m('b', 'Beto')];
  const expenses = [exp('e1', 'a', 200, [['a', 100], ['b', 100]])];

  it('un pago de Beto a Ana salda la deuda', () => {
    const r = calculateBalancesAndSettlements(members, expenses, [], [pay('b', 'a', 100)]);
    expect(r.settlements).toEqual([]);
    expect(r.balancesByCurrency.UYU).toEqual({ a: 0, b: 0 });
  });

  it('un pago parcial deja el saldo pendiente', () => {
    const r = calculateBalancesAndSettlements(members, expenses, [], [pay('b', 'a', 40)]);
    expect(r.settlements).toHaveLength(1);
    expect(r.settlements[0].amount).toBe(60);
    expect(r.settlements[0].from.id).toBe('b');
  });
});

describe('deudas sin simplificar', () => {
  const members = [m('a', 'Ana'), m('b', 'Beto'), m('c', 'Caro')];

  it('no cruza deudas: muestra cada par y los netos coinciden con la versión simplificada', () => {
    const expenses = [
      exp('e1', 'a', 300, [['a', 100], ['b', 100], ['c', 100]]),
      exp('e2', 'b', 300, [['a', 100], ['b', 100], ['c', 100]]),
    ];
    const simplified = calculateBalancesAndSettlements(members, expenses);
    const pairs = calculatePairwiseDebts(members, expenses);

    // Sin simplificar hay deudas en ambas direcciones que se compensan.
    expect(pairs.length).toBeGreaterThanOrEqual(simplified.settlements.length);

    // Netos por persona de los pares = saldos simplificados.
    const net: Record<string, number> = { a: 0, b: 0, c: 0 };
    pairs.forEach((p) => {
      net[p.to.id] += p.amount;
      net[p.from.id] -= p.amount;
    });
    expect(net.a).toBeCloseTo(simplified.balancesByCurrency.UYU.a, 2);
    expect(net.b).toBeCloseTo(simplified.balancesByCurrency.UYU.b, 2);
    expect(net.c).toBeCloseTo(simplified.balancesByCurrency.UYU.c, 2);
  });

  it('con pagos, los netos siguen coincidiendo', () => {
    const expenses = [exp('e1', 'a', 300, [['a', 100], ['b', 100], ['c', 100]])];
    const payments = [pay('b', 'a', 30)];
    const simplified = calculateBalancesAndSettlements(members, expenses, [], payments);
    const pairs = calculatePairwiseDebts(members, expenses, [], payments);
    const net: Record<string, number> = { a: 0, b: 0, c: 0 };
    pairs.forEach((p) => {
      net[p.to.id] += p.amount;
      net[p.from.id] -= p.amount;
    });
    expect(net.a).toBeCloseTo(simplified.balancesByCurrency.UYU.a, 2);
    expect(net.b).toBeCloseTo(simplified.balancesByCurrency.UYU.b, 2);
    expect(net.c).toBeCloseTo(simplified.balancesByCurrency.UYU.c, 2);
  });

  it('gastos del fondo: los netos coinciden también sin simplificar', () => {
    const contributions: FundContribution[] = [
      { id: 'f1', group_id: 'g', member_id: 'a', amount: 200, currency: 'UYU', contributed_at: '' },
      { id: 'f2', group_id: 'g', member_id: 'b', amount: 100, currency: 'UYU', contributed_at: '' },
    ];
    const expenses = [
      exp('e1', null, 120, [['a', 40], ['b', 40], ['c', 40]], { paid_from_fund: true }),
    ];
    const simplified = calculateBalancesAndSettlements(members, expenses, contributions);
    const pairs = calculatePairwiseDebts(members, expenses, contributions);
    const net: Record<string, number> = { a: 0, b: 0, c: 0 };
    pairs.forEach((p) => {
      net[p.to.id] += p.amount;
      net[p.from.id] -= p.amount;
    });
    // Tolerancia de 1 centavo: el fondo se reparte por gasto en la vista de pares
    // y en total en la simplificada, así que el redondeo puede diferir en centavos.
    expect(net.a).toBeCloseTo(simplified.balancesByCurrency.UYU.a, 1);
    expect(net.b).toBeCloseTo(simplified.balancesByCurrency.UYU.b, 1);
    expect(net.c).toBeCloseTo(simplified.balancesByCurrency.UYU.c, 1);
  });
});

describe('estadísticas por categoría y persona', () => {
  it('suma por categoría y participación por persona', () => {
    const members = [m('a', 'Ana'), m('b', 'Beto')];
    const expenses = [
      exp('e1', 'a', 100, [['a', 50], ['b', 50]], { category: 'comida' }),
      exp('e2', 'b', 60, [['a', 20], ['b', 40]], { category: 'transporte' }),
    ];
    const s = spendingBreakdown(expenses, members);
    expect(s.byCategory.UYU).toEqual({ comida: 100, transporte: 60 });
    expect(s.perMember.UYU).toEqual([
      { name: 'Beto', amount: 90 },
      { name: 'Ana', amount: 70 },
    ]);
  });
});

describe('filtros de gastos', () => {
  const expenses = [
    exp('Asado', 'a', 100, [['a', 50], ['b', 50]], { category: 'comida', expense_date: '2026-03-10' }),
    exp('Nafta', 'b', 60, [['b', 60]], { category: 'transporte', expense_date: '2026-05-02' }),
  ];

  it('filtra por texto sin distinguir mayúsculas', () => {
    expect(filterExpenses(expenses, { ...EMPTY_FILTERS, text: 'asa' }).map((e) => e.id)).toEqual(['Asado']);
  });

  it('filtra por categoría y por persona', () => {
    expect(filterExpenses(expenses, { ...EMPTY_FILTERS, category: 'transporte' }).map((e) => e.id)).toEqual(['Nafta']);
    expect(filterExpenses(expenses, { ...EMPTY_FILTERS, memberId: 'a' }).map((e) => e.id)).toEqual(['Asado']);
  });

  it('filtra por rango de fechas', () => {
    const r = filterExpenses(expenses, { ...EMPTY_FILTERS, from: '2026-04-01' });
    expect(r.map((e) => e.id)).toEqual(['Nafta']);
    expect(isFiltering({ ...EMPTY_FILTERS, from: '2026-04-01' })).toBe(true);
    expect(isFiltering(EMPTY_FILTERS)).toBe(false);
  });
});

describe('exportar CSV', () => {
  it('escapa comas y comillas', () => {
    expect(csvField('Carne, pan "premium"')).toBe('"Carne, pan ""premium"""');
    expect(csvField(12)).toBe('12');
  });

  it('una fila por gasto con una columna por miembro', () => {
    const members = [m('a', 'Ana'), m('b', 'Beto')];
    const csv = buildExpensesCsv(
      [exp('Asado, grande', 'a', 100, [['a', 50], ['b', 50]], { category: 'comida' })],
      members
    );
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('Fecha,Descripción,Categoría,Moneda,Monto,Pagó,División,Debe: Ana,Debe: Beto');
    expect(lines[1]).toBe('2026-01-01,"Asado, grande",Comida,UYU,100.00,Ana,exact,50.00,50.00');
  });
});
