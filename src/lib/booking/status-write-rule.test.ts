// @vitest-environment node
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { RuleTester } from "oxlint/plugins-dev";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { noDirectStatusWrite } from "../../../lint/booking-plugin.mjs";

const STATUS_WRITE = `db.update(bookingRequest).set({ status: "confirmed" }).where(eq(bookingRequest.id, id));`;

RuleTester.describe = describe;
RuleTester.it = it;

new RuleTester().run("no-direct-status-write", noDirectStatusWrite, {
  valid: [
    {
      name: "allows other bookingRequest columns",
      code: `db.update(bookingRequest).set({ ownerNotes: "x" }).where(eq(bookingRequest.id, id));`,
    },
    {
      name: "ignores status writes on other tables",
      code: `db.update(page).set({ status: "draft" }).where(eq(page.id, id));`,
    },
  ],
  invalid: [
    {
      name: "flags a status write",
      code: STATUS_WRITE,
      errors: [{ message: /applyTransition/ }],
    },
    {
      name: "flags a status write next to other columns",
      code: `db.update(bookingRequest).set({ ownerNotes: "x", status: "confirmed" });`,
      errors: 1,
    },
  ],
});

// The rule only holds if oxlint.config.mts loads the plugin and scopes it to
// the right files, so run the real config. Its globs resolve against its own
// directory, hence a copy next to the fixtures.
describe("oxlint.config.mts scopes no-direct-status-write (ADR-0026)", () => {
  const FIXTURES = [
    "src/app/admin/rogue.ts",
    "src/app/admin/rogue.tsx",
    "scripts/rogue.mts",
    "src/lib/booking/lifecycle.ts",
    "e2e/seed.ts",
  ];
  let root: string;
  let flagged: string[];

  beforeAll(async () => {
    const repo = process.cwd();
    root = await mkdtemp(join(tmpdir(), "status-write-rule-"));
    await cp(join(repo, "oxlint.config.mts"), join(root, "oxlint.config.mts"));
    await cp(join(repo, "lint"), join(root, "lint"), { recursive: true });
    await cp(join(repo, "tsconfig.json"), join(root, "tsconfig.json"));
    await symlink(join(repo, "node_modules"), join(root, "node_modules"));
    for (const file of FIXTURES) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await writeFile(join(root, file), STATUS_WRITE);
    }

    // Exits 1 because of the violations; a crash leaves stdout unparsable.
    const stdout = await new Promise<string>((resolve) => {
      execFile(
        join(repo, "node_modules/.bin/oxlint"),
        ["--format=json", ...FIXTURES],
        { cwd: root },
        (_error, out) => resolve(out),
      );
    });
    const { diagnostics } = JSON.parse(stdout) as {
      diagnostics: { code: string; filename: string }[];
    };
    flagged = diagnostics
      .filter((d) => d.code === "booking(no-direct-status-write)")
      .map((d) => d.filename);
  }, 30_000);

  afterAll(() => rm(root, { recursive: true, force: true }));

  it("covers src and scripts, except the lifecycle module", () => {
    expect(flagged.toSorted()).toEqual([
      "scripts/rogue.mts",
      "src/app/admin/rogue.ts",
      "src/app/admin/rogue.tsx",
    ]);
  });
});
