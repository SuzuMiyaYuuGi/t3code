/** A saved machine scope is valid only while at least two environments exist. */
export function resolveSidebarEnvironmentScope(
  scope: string | null,
  environmentIds: readonly string[],
): string | null {
  if (scope === null || environmentIds.length < 2) return null;
  return environmentIds.includes(scope) ? scope : null;
}
