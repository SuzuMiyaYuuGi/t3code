// Suzumiya Files (file.suzumiya.dev) serves the `Shared` drive on miniyuugi, so an upload is a
// plain copy into that drive: `/mnt/yuugi-shared` there, the `\\miniyuugi\Shared` Samba share elsewhere.
export const SUZUMIYA_OUTPUT_FOLDER = "T3 Output";

export function suzumiyaFilesRoot(
  env: Readonly<Record<string, string | undefined>>,
  platform: string,
): string {
  const configured = env.T3_SUZUMIYA_FILES_ROOT?.trim();
  if (configured) return configured;
  return platform === "win32" ? "\\\\miniyuugi\\Shared" : "/mnt/yuugi-shared";
}

/** The share is NTFS, so names follow Windows rules whichever host writes them. */
export function shareSafeName(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/[. ]+$/, "")
    .trim();
  return /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(cleaned) || cleaned === ""
    ? fallback
    : cleaned;
}

/** `report.pdf`, then `report (1).pdf`, `report (2).pdf`... as Suzumiya Files names copies. */
export function numberedName(name: string, n: number): string {
  if (n === 0) return name;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)} (${n})${name.slice(dot)}` : `${name} (${n})`;
}
