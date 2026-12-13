# Tanda

Gastos compartidos para viajes, asados y salidas: cargá quién pagó, cómo se divide y la app calcula cómo saldar las cuentas.

## Stack

- Next.js 14 (App Router) + React 18 + TypeScript
- Tailwind CSS
- Supabase (auth, base de datos, realtime)

## Puesta en marcha

1. `cp .env.example .env.local` y completá la URL y la anon key de Supabase. Usá un proyecto de **prueba** en desarrollo.
2. Aplicá las migraciones de `supabase/migrations/` en el proyecto (SQL editor o `supabase db push`).
3. Habilitá realtime para las tablas `expenses` y `group_members` (Database → Replication).
4. `npm install`
5. `npm run dev`

## Scripts

- `npm run dev`: servidor de desarrollo
- `npm run build`: build de producción
- `npm test`: tests de saldos y divisiones (Vitest)

## Estructura

- `src/lib/settlement.ts`: saldos netos y transferencias mínimas, en centavos enteros
- `src/lib/split.ts`: divisiones iguales, por porcentaje y exactas, con redondeo que cierra los centavos
- `src/hooks/`: carga de grupos y de detalles, con sincronización en tiempo real
- `src/components/`: interfaz dividida por sección
- `supabase/migrations/`: funciones SQL (la carga de gastos es atómica)

## Notas

- Las monedas se saldan por separado; no hay conversión entre UYU, USD, ARS y EUR.
