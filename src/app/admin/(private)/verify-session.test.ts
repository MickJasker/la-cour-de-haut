// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type {
  Declaration,
  ExportDefaultDeclarationKind,
  Expression,
  Statement,
} from "oxc-parser";
import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";

function isAwaitedVerifySession(node: Expression | null | undefined) {
  return (
    node?.type === "AwaitExpression" &&
    node.argument.type === "CallExpression" &&
    node.argument.callee.type === "Identifier" &&
    node.argument.callee.name === "verifySession"
  );
}

function runsAwaitedVerifySession(statement: Statement) {
  if (statement.type === "ExpressionStatement") {
    return isAwaitedVerifySession(statement.expression);
  }
  if (statement.type === "VariableDeclaration") {
    return statement.declarations.some((d) => isAwaitedVerifySession(d.init));
  }
  return false;
}

function parse(source: string, filename: string) {
  const { program, errors } = parseSync(filename, source);
  if (errors.length > 0) {
    throw new Error(errors.map((error) => error.message).join("\n"));
  }
  return program;
}

// Only top-level statements of a function body count: a call inside a nested
// function or a conditional branch may never execute.
function isGuarded(node: Declaration | ExportDefaultDeclarationKind | null) {
  if (
    node?.type !== "FunctionDeclaration" &&
    node?.type !== "FunctionExpression" &&
    node?.type !== "ArrowFunctionExpression"
  ) {
    return false;
  }
  return (
    node.body?.type === "BlockStatement" &&
    node.body.body.some(runsAwaitedVerifySession)
  );
}

// Every runtime export of a module, with whether it is guarded. Shapes that
// can't be looked into (specifiers, wrappers, star re-exports) count as not.
function exportsOf(source: string, filename: string) {
  return parse(source, filename).body.flatMap((statement) => {
    if (statement.type === "ExportDefaultDeclaration") {
      return {
        name: "default",
        guarded: isGuarded(statement.declaration),
      };
    }
    if (statement.type === "ExportAllDeclaration") {
      return statement.exportKind === "type"
        ? []
        : { name: "*", guarded: false };
    }
    if (
      statement.type !== "ExportNamedDeclaration" ||
      statement.exportKind === "type"
    ) {
      return [];
    }

    const { declaration } = statement;
    if (declaration?.type === "VariableDeclaration") {
      return declaration.declarations.map((d) => ({
        name: d.id.type === "Identifier" ? d.id.name : "(destructured)",
        guarded: isGuarded(d.init as Declaration | null),
      }));
    }
    if (declaration) {
      return {
        name:
          declaration.type === "FunctionDeclaration"
            ? String(declaration.id?.name)
            : declaration.type,
        guarded: isGuarded(declaration),
      };
    }
    return statement.specifiers
      .filter((specifier) => specifier.exportKind !== "type")
      .map((specifier) => ({
        name:
          specifier.exported.type === "Literal"
            ? specifier.exported.value
            : specifier.exported.name,
        guarded: false,
      }));
  });
}

function unguardedExports(source: string, filename = "actions.ts") {
  return exportsOf(source, filename)
    .filter((exported) => !exported.guarded)
    .map((exported) => exported.name);
}

function awaitsVerifySession(source: string) {
  return exportsOf(source, "page.tsx").some(
    (exported) => exported.name === "default" && exported.guarded,
  );
}

function isServerActionsModule(source: string, filename: string) {
  return parse(source, filename).body.some(
    (statement) =>
      statement.type === "ExpressionStatement" &&
      statement.directive === "use server",
  );
}

describe("awaitsVerifySession", () => {
  const page = (body: string) => `
    import { verifySession } from "@/lib/auth/session";
    export default async function Page() {
      ${body}
      return <main />;
    }
  `;

  it("accepts an awaited call", () => {
    expect(awaitsVerifySession(page("await verifySession();"))).toBe(true);
    expect(
      awaitsVerifySession(page("const session = await verifySession();")),
    ).toBe(true);
    expect(
      awaitsVerifySession(page("const { user } = await verifySession();")),
    ).toBe(true);
  });

  it.each([
    ["only an import", ""],
    ["a line comment", "// await verifySession();"],
    ["a block comment", "/* await verifySession(); */"],
    ["a call that is not awaited", "verifySession();"],
    [
      "a call in a nested function",
      "const f = async () => await verifySession();",
    ],
    ["a conditional call", "if (cond) await verifySession();"],
    ["a call inside try/catch", "try { await verifySession(); } catch {}"],
  ])("rejects %s", (_, body) => {
    expect(awaitsVerifySession(page(body))).toBe(false);
  });
});

describe("unguardedExports", () => {
  it("accepts named exports that await the call", () => {
    expect(
      unguardedExports(`
        export async function saveAction() {
          await verifySession();
        }
        export const deleteAction = async () => {
          await verifySession();
        };
        export const toggleAction = async function () {
          const session = await verifySession();
        };
      `),
    ).toEqual([]);
  });

  it("names each export that does not", () => {
    expect(
      unguardedExports(`
        export async function saveAction() {}
        export const deleteAction = async (id: string) => run(id);
        export const toggleAction = async function () {
          if (cond) await verifySession();
        };
      `),
    ).toEqual(["saveAction", "deleteAction", "toggleAction"]);
  });

  it.each([
    ["a specifier", "async function a() {}\nexport { a };", "a"],
    ["a re-export", 'export { a } from "./a";', "a"],
    ["a star re-export", 'export * from "./a";', "*"],
    ["a wrapped function", "export const a = wrap(async () => {});", "a"],
    ["a default identifier", "const a = 1;\nexport default a;", "default"],
  ])("flags %s it cannot look into", (_, source, name) => {
    expect(unguardedExports(source)).toEqual([name]);
  });

  it("ignores type-only exports", () => {
    expect(
      unguardedExports(`
        export type State = { ok: boolean };
        export interface Input { id: string }
        export type { Other } from "./other";
        export { type Another } from "./another";
      `),
    ).toEqual([]);
  });
});

describe("private admin pages", () => {
  const root = import.meta.dirname;
  const pages = readdirSync(root, { recursive: true, encoding: "utf8" }).filter(
    (file) => path.basename(file) === "page.tsx",
  );

  it("are discovered", () => {
    expect(pages).not.toEqual([]);
  });

  it("all await verifySession()", () => {
    const unprotected = pages.filter(
      (file) =>
        !awaitsVerifySession(readFileSync(path.join(root, file), "utf8")),
    );

    expect(unprotected, "pages missing `await verifySession()`").toEqual([]);
  });
});

describe("private admin server actions", () => {
  const root = import.meta.dirname;
  const modules = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
    .map((file) => ({
      file,
      source: readFileSync(path.join(root, file), "utf8"),
    }))
    .filter(({ file, source }) => isServerActionsModule(source, file));

  it("are discovered", () => {
    expect(modules).not.toEqual([]);
  });

  it("all await verifySession()", () => {
    const unprotected = modules.flatMap(({ file, source }) =>
      unguardedExports(source, file).map((name) => `${file}: ${name}`),
    );

    expect(unprotected, "actions missing `await verifySession()`").toEqual([]);
  });
});

describe("blob-upload route", () => {
  const source = readFileSync(
    path.join(import.meta.dirname, "../../api/admin/blob-upload/route.ts"),
    "utf8",
  );

  it("awaits verifySession() in every handler", () => {
    expect(exportsOf(source, "route.ts")).toEqual([
      { name: "POST", guarded: true },
    ]);
  });
});
