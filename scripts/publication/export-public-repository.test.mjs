import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { listDirectories, readPublicationPolicy, walkFiles } from "./publication-core.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

test("public export contains exactly allowlisted skills and no private skill identifiers", async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "365skill-public-export-"));
  const output = path.join(tempRoot, "repository");
  try {
    execFileSync(process.execPath, [
      path.join(repoRoot, "scripts/publication/export-public-repository.mjs"),
      "--source", repoRoot,
      "--output", output,
    ], { stdio: "pipe" });
    execFileSync(process.execPath, [
      path.join(output, "scripts/publication/validate-public-repository.mjs"),
      "--root", output,
    ], { stdio: "pipe" });

    const policy = await readPublicationPolicy(repoRoot);
    assert.deepEqual(await listDirectories(path.join(output, "skills")), policy.public_skill_ids);
    const privateIds = (await listDirectories(path.join(repoRoot, "skills")))
      .filter((id) => !policy.public_skill_ids.includes(id));
    const exportedText = (await Promise.all(
      (await walkFiles(output)).map(async (file) => (await readFile(file)).toString("utf8")),
    )).join("\n");
    const referencePattern = /(?<![\/A-Za-z0-9_.-])(?:skills|evals)\/([a-z0-9]+(?:-[a-z0-9]+)*)/gu;
    const referencedIds = [...exportedText.matchAll(referencePattern)].map((m) => m[1]);
    for (const privateId of privateIds) assert.equal(referencedIds.includes(privateId), false);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test("validator ignores external skill URLs but rejects unlisted local skill paths", async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "365skill-public-validation-"));
  const output = path.join(tempRoot, "repository");
  try {
    execFileSync(process.execPath, [
      path.join(repoRoot, "scripts/publication/export-public-repository.mjs"),
      "--source", repoRoot,
      "--output", output,
    ], { stdio: "pipe" });
    const probe = path.join(output, "reference-probe.md");
    await writeFile(probe, `https://example.com/${"skills"}/external-reference\n`, "utf8");
    execFileSync(process.execPath, [
      path.join(output, "scripts/publication/validate-public-repository.mjs"),
      "--root", output,
    ], { stdio: "pipe" });

    await writeFile(probe, `Install ${"skills"}/not-allowlisted/SKILL.md\n`, "utf8");
    assert.throws(() => execFileSync(process.execPath, [
      path.join(output, "scripts/publication/validate-public-repository.mjs"),
      "--root", output,
    ], { stdio: "pipe" }));
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test("export copies only tracked files and the validator rejects local run logs", async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "365skill-public-ignored-"));
  const source = path.join(tempRoot, "source");
  const output = path.join(tempRoot, "repository");
  try {
    execFileSync("git", ["clone", "--quiet", "--local", "--no-hardlinks", repoRoot, source], { stdio: "pipe" });
    const [skillId] = (await readPublicationPolicy(source)).public_skill_ids;
    // A per-run token: this test file is itself exported, so a fixed marker would match its own source.
    const token = randomUUID();
    const skillRoot = path.join(source, "skills", skillId);
    await writeFile(path.join(skillRoot, "logbook.md"), `${token}-log\n`, "utf8");
    await mkdir(path.join(skillRoot, "archive"), { recursive: true });
    await writeFile(path.join(skillRoot, "archive", "2026-01-01.md"), `${token}-archive\n`, "utf8");
    await writeFile(path.join(skillRoot, "untracked-notes.md"), `${token}-untracked\n`, "utf8");
    // The clone holds committed HEAD; the scripts under test always run from this checkout.
    // The fixtures really are ignored or untracked, so only the tracked-file rule can keep them out.
    const ignored = execFileSync("git", ["-C", source, "status", "--porcelain", "--ignored", "--", `skills/${skillId}`], { encoding: "utf8" });
    assert.match(ignored, /!! .*logbook\.md/u);
    assert.match(ignored, /\?\? .*untracked-notes\.md/u);

    execFileSync(process.execPath, [
      path.join(repoRoot, "scripts/publication/export-public-repository.mjs"),
      "--source", source,
      "--output", output,
    ], { stdio: "pipe" });
    const exported = (await walkFiles(output)).map((file) => path.relative(output, file));
    assert.equal(exported.some((file) => /logbook\.md$|\/archive\/|untracked-notes\.md$/u.test(file)), false);
    const exportedText = (await Promise.all((await walkFiles(output)).map((file) => readFile(file, "utf8")))).join("\n");
    assert.equal(exportedText.includes(token), false);
    execFileSync(process.execPath, [
      path.join(repoRoot, "scripts/publication/validate-public-repository.mjs"),
      "--root", output,
    ], { stdio: "pipe" });

    for (const leaked of ["logbook.md", path.join("archive", "2026-01-01.md")]) {
      const target = path.join(output, "skills", skillId, leaked);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, "leak\n", "utf8");
      assert.throws(() => execFileSync(process.execPath, [
        path.join(repoRoot, "scripts/publication/validate-public-repository.mjs"),
        "--root", output,
      ], { stdio: "pipe" }), /PUBLIC_REPOSITORY_RUN_LOG_REJECTED/u, leaked);
      await rm(target, { force: true });
    }
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});
