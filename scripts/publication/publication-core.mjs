import { execFileSync } from "node:child_process";
import { copyFile, lstat, mkdir, readFile, readdir } from "node:fs/promises";
import path from "node:path";

const SKILL_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

export async function readPublicationPolicy(root) {
  const file = path.join(root, "catalog", "publication-policy.json");
  const policy = JSON.parse(await readFile(file, "utf8"));
  if (policy.schema_version !== 1 || policy.default_visibility !== "private") {
    throw new Error("PUBLICATION_POLICY_INVALID");
  }
  if (!Array.isArray(policy.public_skill_ids) || !Array.isArray(policy.shared_paths)) {
    throw new Error("PUBLICATION_POLICY_INVALID");
  }
  const ids = policy.public_skill_ids;
  if (new Set(ids).size !== ids.length || ids.some((id) => !SKILL_ID.test(id))) {
    throw new Error("PUBLICATION_SKILL_ALLOWLIST_INVALID");
  }
  return { ...policy, public_skill_ids: [...ids].sort() };
}

export async function listDirectories(root) {
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
}

// Only files git tracks are exported. Ignored or untracked working-tree files (local run logs
// such as skills/*/logbook.md and skills/*/archive/) never leave the private repository, even
// when the export runs in a working checkout instead of a clean CI clone.
export function trackedFiles(sourceRoot, relativePath) {
  let output;
  try {
    output = execFileSync("git", ["-C", sourceRoot, "ls-files", "-z", "--", relativePath], { encoding: "utf8" });
  } catch {
    throw new Error("PUBLICATION_SOURCE_NOT_GIT");
  }
  return output.split("\0").filter(Boolean).sort();
}

export async function copyPath(sourceRoot, outputRoot, relativePath) {
  if (path.isAbsolute(relativePath) || relativePath.split(path.sep).includes("..")) {
    throw new Error("PUBLICATION_SHARED_PATH_INVALID");
  }
  const files = trackedFiles(sourceRoot, relativePath);
  if (!files.length) throw new Error("PUBLICATION_SHARED_PATH_UNTRACKED");
  for (const file of files) {
    const source = path.join(sourceRoot, file);
    let stat;
    try { stat = await lstat(source); } catch { throw new Error("PUBLICATION_TRACKED_FILE_MISSING"); }
    if (stat.isSymbolicLink()) throw new Error("PUBLICATION_SYMLINK_REJECTED");
    if (!stat.isFile()) throw new Error("PUBLICATION_TRACKED_PATH_NOT_FILE");
    const destination = path.join(outputRoot, file);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(source, destination, 1 /* COPYFILE_EXCL */);
  }
}

// Local five-step run logs and their archives hold project internals; a public tree never has them.
export function isRunLogPath(relativePath) {
  const parts = relativePath.split(/[\\/]/u);
  return parts[0] === "skills" && (parts.at(-1) === "logbook.md" || parts.slice(2, -1).includes("archive"));
}

export function catalogSkillIds(source) {
  return [...source.matchAll(/^  - id: ([a-z0-9]+(?:-[a-z0-9]+)*)$/gmu)]
    .map((match) => match[1])
    .sort();
}

export function assertSameIds(actual, expected, errorCode) {
  if (JSON.stringify([...actual].sort()) !== JSON.stringify([...expected].sort())) {
    throw new Error(errorCode);
  }
}

export async function walkFiles(root) {
  const files = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.name === ".git") continue;
    const absolute = path.join(root, entry.name);
    if (entry.isSymbolicLink()) throw new Error("PUBLICATION_SYMLINK_REJECTED");
    if (entry.isDirectory()) files.push(...await walkFiles(absolute));
    if (entry.isFile()) files.push(absolute);
  }
  return files;
}
