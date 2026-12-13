export const CATEGORIES = [
  { value: 'general', label: 'General' },
  { value: 'comida', label: 'Comida' },
  { value: 'transporte', label: 'Transporte' },
  { value: 'alojamiento', label: 'Alojamiento' },
  { value: 'servicios', label: 'Servicios' },
  { value: 'entretenimiento', label: 'Entretenimiento' },
  { value: 'compras', label: 'Compras' },
  { value: 'salud', label: 'Salud' },
] as const;

export function categoryLabel(value: string | null | undefined): string {
  return CATEGORIES.find((c) => c.value === value)?.label ?? 'General';
}
