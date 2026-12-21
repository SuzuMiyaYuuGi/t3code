import { describe, expect, it } from "vite-plus/test";

import { isRemoteLoopbackUrl, loopbackUrlPort } from "./remoteLoopbackLink";

describe("loopbackUrlPort", () => {
  it("reads the port of loopback and wildcard hosts", () => {
    expect(loopbackUrlPort("http://localhost:4173/")).toBe(4173);
    expect(loopbackUrlPort("http://127.0.0.1:4173/a?b#c")).toBe(4173);
    expect(loopbackUrlPort("http://127.1.2.3:8000")).toBe(8000);
    expect(loopbackUrlPort("http://[::1]:3000/")).toBe(3000);
    expect(loopbackUrlPort("http://0.0.0.0:5173/")).toBe(5173);
    expect(loopbackUrlPort("http://LOCALHOST./")).toBe(80);
    expect(loopbackUrlPort("https://localhost/")).toBe(443);
  });

  it("ignores other hosts, schemes, and text", () => {
    expect(loopbackUrlPort("http://100.70.103.91:4173/")).toBeNull();
    expect(loopbackUrlPort("http://miniyuugi:4173/")).toBeNull();
    expect(loopbackUrlPort("http://localhost.example.com/")).toBeNull();
    expect(loopbackUrlPort("ftp://localhost:21/")).toBeNull();
    expect(loopbackUrlPort("vscode://file/localhost")).toBeNull();
    expect(loopbackUrlPort("localhost:4173")).toBeNull();
    expect(loopbackUrlPort("not a url")).toBeNull();
  });
});

describe("isRemoteLoopbackUrl", () => {
  it("is true only for loopback URLs of another machine", () => {
    expect(isRemoteLoopbackUrl("http://localhost:4173/", "local")).toBe(false);
    expect(isRemoteLoopbackUrl("https://example.com/", "forwardable")).toBe(false);
    for (const reach of ["forwardable", "unforwardable", "browser"] as const) {
      expect(isRemoteLoopbackUrl("http://127.0.0.1:4173/", reach)).toBe(true);
    }
  });
});
