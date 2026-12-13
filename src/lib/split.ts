/**
 * Reparte un monto en centavos enteros para que la suma sea EXACTAMENTE el total.
 * El resto de centavos se reparte de a uno a los primeros participantes.
 */
export function distributeCents(total: number, weights: number[]): number[] {
  const totalCents = Math.round(total * 100);
  const sumWeights = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0 || sumWeights <= 0) return weights.map(() => 0);

  const raw = weights.map((w) => (totalCents * w) / sumWeights);
  const floored = raw.map((r) => Math.floor(r));
  let remainder = totalCents - floored.reduce((a, b) => a + b, 0);

  // Asigna el resto a los que tienen la mayor parte fraccionaria.
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac);

  for (let k = 0; remainder > 0; k = (k + 1) % order.length) {
    floored[order[k].i] += 1;
    remainder -= 1;
  }

  return floored.map((c) => c / 100);
}

export function splitEqually(total: number, memberIds: string[]): { member_id: string; amount_owed: number }[] {
  const shares = distributeCents(total, memberIds.map(() => 1));
  return memberIds.map((id, i) => ({ member_id: id, amount_owed: shares[i] }));
}

export function splitByPercentage(
  total: number,
  entries: { member_id: string; percentage: number }[]
): { member_id: string; amount_owed: number; percentage: number }[] {
  const shares = distributeCents(total, entries.map((e) => e.percentage));
  return entries.map((e, i) => ({
    member_id: e.member_id,
    amount_owed: shares[i],
    percentage: e.percentage,
  }));
}

/** Reparte por partes: si Ana tiene 2 partes y Beto 1, Ana paga el doble. */
export function splitByShares(
  total: number,
  entries: { member_id: string; shares: number }[]
): { member_id: string; amount_owed: number; shares: number }[] {
  const amounts = distributeCents(total, entries.map((e) => e.shares));
  return entries.map((e, i) => ({
    member_id: e.member_id,
    amount_owed: amounts[i],
    shares: e.shares,
  }));
}
