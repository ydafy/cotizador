#!/usr/bin/env sh
# Builds the first local CodeGraph index (.codegraph/, gitignored) of a
# worktree from the Git hooks. The CodeGraph server of the agent sessions
# (`codegraph serve --mcp`) keeps an existing index current with its file
# watcher and catches up on changes when it starts, but it does not build an
# index. So the hooks run `codegraph init` only when the worktree has none, and
# otherwise do nothing, which also keeps them from competing with the server
# for the index lock. It runs in the background so Git never waits, and does
# nothing when codegraph is not installed, as in CI.
command -v codegraph >/dev/null 2>&1 || exit 0
root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0

[ -f "$root/.codegraph/codegraph.db" ] && exit 0

(codegraph init -y "$root" </dev/null >/dev/null 2>&1 &)
exit 0
