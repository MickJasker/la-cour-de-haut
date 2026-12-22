/**
 * The empty modal slot. `default.tsx` only applies on hard loads: on a soft
 * navigation away from an intercepted modal route, a slot without a matching
 * route keeps rendering the open dialog. So every nested page under `[locale]`
 * has a counterpart in this slot that re-exports this component; add one with
 * each new route.
 *
 * Do not replace those with a `[...catchAll]`. Next treats a param that only
 * exists in a slot as unknown whenever it regenerates a page at runtime, which
 * makes the pathname (`usePathname()`, metadata URLs) unavailable there too.
 */
export default function ModalSlotEmpty() {
  return null;
}
