// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// Only statements the default export runs itself count: a call inside a nested
// function may never execute.
function awaitsVerifySession(source: string) {
  const file = ts.createSourceFile(
    "page.tsx",
    source,
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.TSX,
  );
  const page = file.statements.find(
    (statement): statement is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(statement) &&
      !!(
        ts.getCombinedModifierFlags(statement) & ts.ModifierFlags.ExportDefault
      ),
  );

  const visit = (node: ts.Node): boolean => {
    if (ts.isFunctionLike(node)) return false;
    if (
      ts.isAwaitExpression(node) &&
      ts.isCallExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === "verifySession"
    ) {
      return true;
    }
    return ts.forEachChild(node, visit) ?? false;
  };

  return page?.body?.statements.some(visit) ?? false;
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
  ])("rejects %s", (_, body) => {
    expect(awaitsVerifySession(page(body))).toBe(false);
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
