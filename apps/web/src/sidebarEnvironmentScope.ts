/** A saved machine scope is valid only while at least two environments exist. */
export function resolveSidebarEnvironmentScope(
  scope: string | null,
  environmentIds: readonly string[],
): string | null {
  if (scope === null || environmentIds.length < 2) return null;
  return environmentIds.includes(scope) ? scope : null;
}

export function resolveSidebarScopedProjectKeys(input: {
  readonly environmentId: string | null;
  readonly projectRefs: readonly { readonly environmentId: string; readonly projectId: string }[];
  readonly projectScopeRefs:
    | readonly { readonly environmentId: string; readonly projectId: string }[]
    | null;
}): ReadonlySet<string> | null {
  const { environmentId, projectRefs, projectScopeRefs } = input;
  if (environmentId === null && projectScopeRefs === null) return null;
  return new Set(
    (projectScopeRefs ?? projectRefs)
      .filter((ref) => environmentId === null || ref.environmentId === environmentId)
      .map((ref) => `${ref.environmentId}:${ref.projectId}`),
  );
}

export function pickScopedDefaultProject<T extends { readonly environmentId: string }>(
  orderedProjects: readonly T[],
  environmentId: string | null,
): T | null {
  return (
    orderedProjects.find(
      (project) => environmentId === null || project.environmentId === environmentId,
    ) ?? null
  );
}

export function pickScopedAddProjectEnvironmentId<
  T extends { readonly environmentId: string; readonly isConnected: boolean },
>(options: readonly T[], environmentId: string | null): T["environmentId"] | null {
  const connected = options.filter((option) => option.isConnected);
  if (environmentId !== null) {
    return (
      connected.find((option) => option.environmentId === environmentId)?.environmentId ?? null
    );
  }
  return (
    (connected.find((option) => option.environmentId === environmentId) ?? connected[0])
      ?.environmentId ?? null
  );
}
