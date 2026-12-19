#!/bin/bash

set -euo pipefail

if [[ $# -eq 0 ]]; then
    BASE=HEAD
elif [[ $# -eq 1 && "$1" == "--upstream" ]]; then
    # Exclude fork commits, including source changes, from the Daily version.
    if ! BASE=$(git merge-base --all HEAD refs/remotes/upstream/dev) ||
       [[ -z "$BASE" || "$BASE" == *$'\n'* ]]; then
        echo "Error: Cannot determine a unique common upstream commit" >&2
        exit 1
    fi
else
    echo "Usage: $0 [--upstream]" >&2
    exit 1
fi

TAURI_PATTERNS=(
    "src-tauri/"
    "crates/"
    "Cargo.toml"
    "Cargo.lock"
    "tauri.conf.json"
    ":(glob)tauri.*.conf.json"
    "package.json"
    "pnpm-lock.yaml"
    "src/"
)

LATEST_COMMIT=$(git log --format="%H" -n 1 "$BASE" -- "${TAURI_PATTERNS[@]}")

if [[ -z "$LATEST_COMMIT" ]]; then
    echo "Error: No commits found for Tauri-related files" >&2
    exit 1
fi

echo "$LATEST_COMMIT"
