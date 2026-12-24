import type { RuleTester } from "oxlint/plugins-dev";

type Rule = Parameters<RuleTester["run"]>[1];

const SELECTOR =
  'CallExpression[callee.property.name="set"][callee.object.callee.property.name="update"][callee.object.arguments.0.name="bookingRequest"] > ObjectExpression.arguments > Property[key.name="status"]';

/**
 * ADR-0026: booking status is owned by the lifecycle module. Writing `status`
 * in a bookingRequest `.set({...})` anywhere else bypasses the transition
 * table, its preconditions and the transactional emails.
 */
export const noDirectStatusWrite: Rule = {
  meta: {
    type: "problem",
    messages: {
      directWrite:
        "Don't write bookingRequest.status directly — go through applyTransition() in src/lib/booking/lifecycle.ts (ADR-0026).",
    },
  },
  create(context) {
    return {
      [SELECTOR](node) {
        context.report({ node, messageId: "directWrite" });
      },
    };
  },
};

const plugin = {
  meta: { name: "booking" },
  rules: { "no-direct-status-write": noDirectStatusWrite },
};

export default plugin;
