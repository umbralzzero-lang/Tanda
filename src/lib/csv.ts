import { Expense, GroupMember } from '@/types';
import { categoryLabel } from '@/lib/categories';

/** Escapa un campo para CSV: entre comillas si tiene coma, comilla o salto de línea. */
export function csvField(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Una fila por gasto, con una columna por miembro con lo que le toca pagar.
 * Los montos usan punto decimal para que las planillas los lean bien.
 */
export function buildExpensesCsv(expenses: Expense[], members: GroupMember[]): string {
  const memberName = new Map(members.map((m) => [m.id, m.display_name]));
  const header = [
    'Fecha',
    'Descripción',
    'Categoría',
    'Moneda',
    'Monto',
    'Pagó',
    'División',
    ...members.map((m) => `Debe: ${m.display_name}`),
  ];

  const rows = expenses.map((e) => {
    const owed = new Map((e.expense_splits ?? []).map((s) => [s.member_id, s.amount_owed]));
    const payer = e.paid_from_fund
      ? 'Fondo común'
      : memberName.get(e.paid_by_member_id ?? '') ?? 'Miembro eliminado';
    return [
      e.expense_date,
      e.title,
      categoryLabel(e.category),
      e.currency,
      Number(e.amount).toFixed(2),
      payer,
      e.split_type,
      ...members.map((m) => (owed.has(m.id) ? Number(owed.get(m.id)).toFixed(2) : '')),
    ];
  });

  return [header, ...rows].map((r) => r.map(csvField).join(',')).join('\r\n') + '\r\n';
}
