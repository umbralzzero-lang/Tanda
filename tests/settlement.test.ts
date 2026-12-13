import { describe, expect, it } from 'vitest';
import { calculateBalancesAndSettlements } from '../src/lib/settlement';
import { Expense, GroupMember } from '../src/types';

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
  paidBy: string,
  amount: number,
  splits: [string, number][],
  currency: Expense['currency'] = 'UYU'
): Expense => ({
  id,
  group_id: 'g',
  title: id,
  amount,
  currency,
  paid_by_member_id: paidBy,
  paid_from_fund: false,
  split_type: 'exact',
  category: 'general',
  expense_date: '2026-01-01',
  created_at: '2026-01-01',
  expense_splits: splits.map(([member_id, amount_owed]) => ({ member_id, amount_owed })),
});

describe('calculateBalancesAndSettlements', () => {
  const members = [m('a', 'Ana'), m('b', 'Beto'), m('c', 'Caro')];

  it('sin gastos no hay saldos ni transferencias', () => {
    const r = calculateBalancesAndSettlements(members, []);
    expect(r.settlements).toEqual([]);
    expect(r.totalsByCurrency.UYU).toBe(0);
  });

  it('un gasto dividido en partes iguales genera transferencias al pagador', () => {
    const r = calculateBalancesAndSettlements(members, [
      exp('e1', 'a', 300, [['a', 100], ['b', 100], ['c', 100]]),
    ]);
    expect(r.totalsByCurrency.UYU).toBe(300);
    expect(r.settlements).toHaveLength(2);
    expect(r.settlements.every((s) => s.to.id === 'a' && s.amount === 100)).toBe(true);
  });

  it('usa centavos enteros: 0.1 + 0.2 da exacto', () => {
    const r = calculateBalancesAndSettlements(members, [
      exp('e1', 'a', 0.3, [['a', 0.1], ['b', 0.2]]),
    ]);
    expect(r.totalsByCurrency.UYU).toBe(0.3);
    expect(r.settlements).toHaveLength(1);
    expect(r.settlements[0].amount).toBe(0.2);
  });

  it('no descarta pagos de miembros que ya no están en el grupo', () => {
    const r = calculateBalancesAndSettlements(members, [
      exp('e1', 'fantasma', 200, [['a', 100], ['b', 100]]),
    ]);
    expect(r.settlements).toHaveLength(2);
    expect(r.settlements.every((s) => s.from.id === 'fantasma' || s.to.id === 'fantasma')).toBe(true);
    expect(r.totalsByCurrency.UYU).toBe(200);
  });

  it('separa las monedas: no compensa deudas en distintas monedas', () => {
    const r = calculateBalancesAndSettlements(members, [
      exp('e1', 'a', 100, [['b', 100]], 'UYU'),
      exp('e2', 'b', 100, [['a', 100]], 'USD'),
    ]);
    expect(r.settlements.map((s) => s.currency).sort()).toEqual(['USD', 'UYU']);
  });
});

describe('fondo común', () => {
  const trio = [m('a', 'Ana'), m('b', 'Beto'), m('c', 'Caro')];
  const aporte = (member_id: string, amount: number) => ({
    id: member_id + amount,
    group_id: 'g',
    member_id,
    amount,
    currency: 'UYU' as const,
    contributed_at: '2026-01-01',
  });
  const fondo = (amount: number, splits: [string, number][]): Expense => ({
    ...exp('f1', 'x', amount, splits),
    paid_by_member_id: null,
    paid_from_fund: true,
  });

  it('reparte el gasto del fondo según aportes: Ana 100, Beto 100, Caro 50', () => {
    const r = calculateBalancesAndSettlements(
      trio,
      [fondo(150, [['a', 50], ['b', 50], ['c', 50]])],
      [aporte('a', 100), aporte('b', 100), aporte('c', 50)]
    );
    expect(r.balancesByCurrency.UYU).toEqual({ a: 10, b: 10, c: -20 });
    expect(r.settlements).toHaveLength(2);
    expect(r.settlements.every((s) => s.from.id === 'c')).toBe(true);
    expect(r.settlements.reduce((acc, s) => acc + s.amount, 0)).toBe(20);
  });

  it('muestra el estado del fondo: aportado, gastado y disponible', () => {
    const r = calculateBalancesAndSettlements(
      trio,
      [fondo(150, [['a', 50], ['b', 50], ['c', 50]])],
      [aporte('a', 100), aporte('b', 100), aporte('c', 50)]
    );
    expect(r.fundByCurrency.UYU).toEqual({ contributed: 250, spent: 150, available: 100 });
  });

  it('un gasto del fondo sin aportes no genera deudas ni saldos', () => {
    const r = calculateBalancesAndSettlements(trio, [fondo(150, [['a', 75], ['b', 75]])], []);
    expect(r.settlements).toEqual([]);
  });

  it('los saldos del fondo siempre suman cero', () => {
    const r = calculateBalancesAndSettlements(
      trio,
      [
        fondo(100, [['a', 40], ['b', 30], ['c', 30]]),
        exp('n1', 'a', 90, [['a', 30], ['b', 30], ['c', 30]]),
      ],
      [aporte('a', 70), aporte('b', 130), aporte('c', 33)]
    );
    const total = Object.values(r.balancesByCurrency.UYU).reduce((acc, v) => acc + v, 0);
    expect(Math.abs(total)).toBeLessThan(0.005);
  });
});
