import { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { SidebarProjectGroupMember, SidebarProjectSnapshot } from "./sidebarProjectGrouping";
import { scopeSidebarProjectGroupsToEnvironment } from "./sidebarProjectGrouping";

const local = EnvironmentId.make("local");
const remote = EnvironmentId.make("remote");

function member(
  id: string,
  environmentId: EnvironmentId,
  options: { archived?: boolean; hasCustomTitle?: boolean; pinned?: boolean } = {},
) {
  return {
    id: ProjectId.make(id),
    environmentId,
    title: id,
    ...(options.hasCustomTitle ? { hasCustomTitle: true } : {}),
    workspaceRoot: `/workspace/${id}`,
    physicalProjectKey: `${environmentId}:/workspace/${id}`,
    environmentLabel: environmentId,
    defaultModelSelection: null,
    scripts: [],
    createdAt: "2026-09-07T00:00:00.000Z",
    updatedAt: "2026-09-07T00:00:00.000Z",
    ...(options.pinned ? { pinnedAt: "2026-09-07T00:00:00.000Z" } : {}),
    ...(options.archived ? { archivedAt: "2026-09-07T00:00:00.000Z" } : {}),
  } satisfies SidebarProjectGroupMember;
}

function group(members: readonly SidebarProjectGroupMember[]): SidebarProjectSnapshot {
  return {
    ...members[0]!,
    projectKey: "shared",
    displayName: "Shared project",
    groupedProjectCount: members.length,
    environmentPresence: "mixed",
    allRemoteMembersAreDesktopLocal: false,
    allRemoteMembersAreWsl: false,
    memberProjects: members,
    memberProjectRefs: members.map(({ environmentId, id }) => ({ environmentId, projectId: id })),
    remoteEnvironmentLabels: ["Remote"],
    pinned: members.some((member) => member.pinnedAt != null),
    archived: members.every((member) => member.archivedAt != null),
  };
}

describe("scopeSidebarProjectGroupsToEnvironment", () => {
  it("uses the selected machine member as the project representative and recomputes metadata", () => {
    const localMember = member("local-project", local, { pinned: true });
    const remoteMember = member("remote-project", remote);
    const [scoped] = scopeSidebarProjectGroupsToEnvironment(
      [group([localMember, remoteMember])],
      remote,
      local,
    );

    expect(scoped).toMatchObject({
      id: remoteMember.id,
      environmentId: remote,
      workspaceRoot: remoteMember.workspaceRoot,
      groupedProjectCount: 1,
      pinned: false,
      archived: false,
      environmentPresence: "remote-only",
    });
    expect(scoped?.memberProjects).toEqual([remoteMember]);
    expect(scoped?.memberProjectRefs).toEqual([
      { environmentId: remote, projectId: remoteMember.id },
    ]);
  });

  it("drops groups with no member on the selected machine", () => {
    expect(
      scopeSidebarProjectGroupsToEnvironment([group([member("local-project", local)])], remote),
    ).toEqual([]);
  });

  it("does not carry a custom title or pin state from another machine", () => {
    const localMember = member("Local title", local, { hasCustomTitle: true, pinned: true });
    const remoteMember = member("Remote title", remote, { archived: true });
    const [scoped] = scopeSidebarProjectGroupsToEnvironment(
      [group([localMember, remoteMember])],
      remote,
      local,
    );

    expect(scoped).toMatchObject({
      displayName: "Remote title",
      title: "Remote title",
      pinned: false,
      archived: true,
    });
    expect(scoped?.hasCustomTitle).toBeUndefined();
    expect(scoped?.pinnedAt).toBeUndefined();
  });
});
