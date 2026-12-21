import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ThreadGroup } from "@t3tools/contracts";
import { AsyncResult, Atom } from "effect/reactivity";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { serverEnvironment, environmentServerConfigsAtom } from "./server";

export interface CatalogGroup extends ThreadGroup {
  readonly environmentId: EnvironmentId;
}

export const catalogMachinesAtom = Atom.make((get) =>
  Array.from(get(environmentServerConfigsAtom)).flatMap(([id, config]) =>
    config.environment.capabilities.threadGroupCatalog === true &&
    config.settings.threadGroupsEnabled
      ? [id]
      : [],
  ),
);

export const catalogGroupsAtom = Atom.make((get): readonly CatalogGroup[] =>
  get(catalogMachinesAtom).flatMap((environmentId) => {
    const result = get(serverEnvironment.threadGroupsLive({ environmentId, input: {} }));
    return (AsyncResult.getOrElse(result, () => null)?.groups ?? []).map((group) => ({
      ...group,
      environmentId,
    }));
  }),
);
export function useCatalogGroups() {
  return useAtomValue(catalogGroupsAtom);
}

export function hasGroupCatalog(environmentId: EnvironmentId) {
  return appAtomRegistry.get(catalogMachinesAtom).includes(environmentId);
}
