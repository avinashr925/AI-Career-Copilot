#!/usr/bin/env bash
set -euo pipefail

# Pre-commit secret scanning hook
echo "🔍 Running pre-commit secret scan..."

# Check if gitleaks is installed locally or in docker
if command -v gitleaks &>/dev/null; then
    gitleaks protect --staged --verbose --config .gitleaks.toml
elif command -v docker &>/dev/null && docker info &>/dev/null; then
    docker run --rm -v "$(pwd):/path" zricethezav/gitleaks:latest protect --staged -v -c /path/.gitleaks.toml --source="/path"
else
    # Fallback git diff pattern scan if neither is available
    echo "⚠️ gitleaks not found, running regex heuristic scan on staged files..."
    staged_files=$(git diff --cached --name-only --diff-filter=ACM)
    for f in $staged_files; do
        if [[ "$f" =~ \.env($|\.) ]]; then
            echo "❌ ERROR: Attempting to commit environment file: $f"
            exit 1
        fi
        if git diff --cached "$f" | grep -E -q '(AIzaSy[0-9A-Za-z_-]{33}|sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{36})'; then
            echo "❌ ERROR: Potential API key or token found staged in $f"
            exit 1
        fi
    done
fi

echo "✅ Pre-commit secret scan passed."
