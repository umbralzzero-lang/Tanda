import { describe, expect, it } from 'vitest';
import { distributeCents, splitByPercentage, splitEqually } from '../src/lib/split';

const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100);

describe('distributeCents', () => {
  it('reparte exactamente el total aunque no sea divisible', () => {
    const parts = distributeCents(100, [1, 1, 1]);
    expect(sum(parts)).toBe(10000);
    expect(parts.sort()).toEqual([33.33, 33.33, 33.34]);
  });

  it('respeta pesos desiguales sin perder centavos', () => {
    const parts = distributeCents(10, [1, 2, 3]);
    expect(sum(parts)).toBe(1000);
  });

  it('devuelve ceros si no hay pesos', () => {
    expect(distributeCents(10, [])).toEqual([]);
    expect(distributeCents(10, [0, 0])).toEqual([0, 0]);
  });
});

describe('splitEqually', () => {
  it('la suma de las partes es igual al total', () => {
    const res = splitEqually(1000.01, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(sum(res.map((r) => r.amount_owed))).toBe(100001);
  });
});

describe('splitByPercentage', () => {
  it('cierra los centavos con porcentajes que no dan exacto', () => {
    const res = splitByPercentage(99.99, [
      { member_id: 'a', percentage: 33.33 },
      { member_id: 'b', percentage: 33.33 },
      { member_id: 'c', percentage: 33.34 },
    ]);
    expect(sum(res.map((r) => r.amount_owed))).toBe(9999);
  });
});
