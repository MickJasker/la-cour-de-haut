// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Expression, Statement } from "oxc-parser";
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

// Only top-level statements of the default export count: a call inside a nested
// function or a conditional branch may never execute.
function awaitsVerifySession(source: string) {
  const { program, errors } = parseSync("page.tsx", source);
  if (errors.length > 0) {
    throw new Error(errors.map((error) => error.message).join("\n"));
  }

  const exported = program.body.find(
    (statement) => statement.type === "ExportDefaultDeclaration",
  );
  if (exported?.declaration.type !== "FunctionDeclaration") return false;

  return (
    exported.declaration.body?.body.some(runsAwaitedVerifySession) ?? false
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
