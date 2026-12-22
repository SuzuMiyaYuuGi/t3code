import type { ThreadGroup } from "@t3tools/contracts";

export type GroupNode = ThreadGroup & { readonly parentId?: string };
export type GroupChoice = ThreadGroup & { readonly groupPath?: string };

/** Keep catalog metadata off thread commands, even for an empty group's first member. */
export function threadGroupValue({ id, name, color, icon, orderKey }: ThreadGroup): ThreadGroup {
  return { id, name, color, icon, orderKey };
}

export function groupTree<T extends GroupNode>(groups: readonly T[]) {
  const children = new Map<string | undefined, T[]>();
  const ids = new Set(groups.map((group) => group.id));
  for (const group of groups) {
    const parent = group.parentId && ids.has(group.parentId) ? group.parentId : undefined;
    const list = children.get(parent) ?? [];
    list.push(group);
    children.set(parent, list);
  }
  const result: Array<{
    group: T;
    ancestors: readonly string[];
    path: string;
    first: boolean;
    last: boolean;
  }> = [];
  const seen = new Set<string>();
  // An incomplete or cyclic catalog from a peer must still leave all its threads accessible.
  const visit = (roots: readonly T[]) => {
    const stack = roots
      .map((group, i) => ({
        group,
        ancestors: [] as readonly string[],
        path: group.name,
        first: i === 0,
        last: i === roots.length - 1,
      }))
      .reverse();
    while (stack.length) {
      const entry = stack.pop()!;
      if (seen.has(entry.group.id)) continue;
      seen.add(entry.group.id);
      result.push(entry);
      const nested = children.get(entry.group.id) ?? [];
      for (let i = nested.length - 1; i >= 0; i--) {
        const group = nested[i]!;
        stack.push({
          group,
          ancestors: [...entry.ancestors, entry.group.id],
          path: `${entry.path} › ${group.name}`,
          first: i === 0,
          last: i === nested.length - 1,
        });
      }
    }
  };
  visit(children.get(undefined) ?? []);
  if (seen.size < ids.size) visit(groups.filter((group) => !seen.has(group.id)));
  return result;
}
