#!/usr/bin/env bash
# Makes the current git worktree ready to typecheck and test. Safe to rerun.
set -euo pipefail

root=$(git rev-parse --show-toplevel)
# git always lists the main checkout first.
main=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
cd "$root"

if [[ ! -e .env.local ]]; then
  if [[ ! -f "$main/.env.local" ]]; then
    echo "setup-worktree: no .env.local in the main checkout ($main). Create it there first." >&2
    exit 1
  fi
  cp "$main/.env.local" .env.local
fi

pnpm install
pnpm exec next typegen
