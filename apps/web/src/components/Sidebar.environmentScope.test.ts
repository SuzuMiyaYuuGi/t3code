import { describe, expect, it } from "vite-plus/test";

import {
  pickScopedAddProjectEnvironmentId,
  pickScopedDefaultProject,
  resolveSidebarEnvironmentScope,
  resolveSidebarScopedProjectKeys,
} from "./Sidebar.logic";

const projectRefs = [
  { environmentId: "pc", projectId: "a" },
  { environmentId: "pc", projectId: "b" },
  { environmentId: "nixos", projectId: "c" },
];

describe("resolveSidebarEnvironmentScope", () => {
  it("keeps a machine that is still saved", () => {
    expect(resolveSidebarEnvironmentScope("nixos", ["pc", "nixos"])).toBe("nixos");
  });

  it("falls back to all machines once the machine is removed", () => {
    expect(resolveSidebarEnvironmentScope("office", ["pc", "nixos"])).toBeNull();
  });

  it("shows all machines while only one machine is saved", () => {
    expect(resolveSidebarEnvironmentScope("pc", ["pc"])).toBeNull();
  });
});

describe("resolveSidebarScopedProjectKeys", () => {
  it("leaves the list unscoped with no machine and no project scope", () => {
    expect(
      resolveSidebarScopedProjectKeys({ environmentId: null, projectRefs, projectScopeRefs: null }),
    ).toBeNull();
  });

  it("keeps the project scope unchanged with no machine scope", () => {
    const keys = resolveSidebarScopedProjectKeys({
      environmentId: null,
      projectRefs,
      projectScopeRefs: [projectRefs[0]!, projectRefs[2]!],
    });
    expect([...(keys ?? [])]).toEqual(["pc:a", "nixos:c"]);
  });

  it("limits the list to the chosen machine's projects", () => {
    const keys = resolveSidebarScopedProjectKeys({
      environmentId: "pc",
      projectRefs,
      projectScopeRefs: null,
    });
    expect([...(keys ?? [])]).toEqual(["pc:a", "pc:b"]);
  });

  it("intersects a cross-machine project group with the chosen machine", () => {
    const keys = resolveSidebarScopedProjectKeys({
      environmentId: "nixos",
      projectRefs,
      projectScopeRefs: [projectRefs[0]!, projectRefs[2]!],
    });
    expect([...(keys ?? [])]).toEqual(["nixos:c"]);
  });
});

describe("pickScopedDefaultProject", () => {
  const ordered = [
    { environmentId: "pc", id: "a" },
    { environmentId: "nixos", id: "c" },
  ];

  it("takes the first project overall with no machine scope", () => {
    expect(pickScopedDefaultProject(ordered, null)?.id).toBe("a");
  });

  it("takes the first project on the chosen machine", () => {
    expect(pickScopedDefaultProject(ordered, "nixos")?.id).toBe("c");
  });

  it("never falls back to another machine", () => {
    expect(pickScopedDefaultProject(ordered, "office")).toBeNull();
  });
});

describe("pickScopedAddProjectEnvironmentId", () => {
  const options = [
    { environmentId: "pc", isConnected: true },
    { environmentId: "nixos", isConnected: true },
    { environmentId: "office", isConnected: false },
  ];

  it("defaults to the first connected machine with no scope", () => {
    expect(pickScopedAddProjectEnvironmentId(options, null)).toBe("pc");
  });

  it("defaults to the chosen machine when it is connected", () => {
    expect(pickScopedAddProjectEnvironmentId(options, "nixos")).toBe("nixos");
  });

  it("falls back to the first connected machine when the chosen one is offline", () => {
    expect(pickScopedAddProjectEnvironmentId(options, "office")).toBe("pc");
  });
});
