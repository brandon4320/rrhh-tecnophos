// ============================================================
// Acceso a las tablas agro_*. No están en types/database.ts (mismo criterio que
// pest_*, arcor_* y comercial_*): el cliente se castea y los tipos viven en reglas.ts.
// Se castea el cliente que se recibe, así la RLS sigue siendo la de la sesión.
// ============================================================

/* eslint-disable @typescript-eslint/no-explicit-any */
export function adb(cliente: unknown): any {
  return cliente
}
/* eslint-enable @typescript-eslint/no-explicit-any */
