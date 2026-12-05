#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

WANXIANG_GRAM_URL="${WANXIANG_GRAM_URL:-https://github.com/amzxyz/rime-wanxiang-data/releases/download/LTS/wanxiang-lts-zh-hans.gram}"
WANXIANG_GRAM_SHA256="${WANXIANG_GRAM_SHA256:-e9ddd501b7d536bc5ea1346f8f900ae49a719a05be349e0a17cb27e717143ca5}"
WANXIANG_GRAM_ALLOW_FLOATING="${WANXIANG_GRAM_ALLOW_FLOATING:-0}"
DEST_DIR="$REPO_DIR/vendor/wanxiang"
DEST_FILE="$DEST_DIR/wanxiang-lts-zh-hans.gram"
FLOATING_MARKER="$DEST_DIR/.floating_sha256"

mkdir -p "$DEST_DIR"
rm -f "$FLOATING_MARKER"

compute_sha256() {
  shasum -a 256 "$DEST_FILE" | awk '{print $1}'
}

verify_checksum() {
  local actual
  actual="$(compute_sha256)"
  [[ "$actual" == "$WANXIANG_GRAM_SHA256" ]]
}

if [[ -f "$DEST_FILE" ]] && verify_checksum; then
  echo "Verified cached wanxiang-lts-zh-hans.gram ($WANXIANG_GRAM_SHA256)"
  exit 0
fi

echo "Downloading wanxiang-lts-zh-hans.gram (CC BY 4.0)..."
curl -fL --retry 3 -o "$DEST_FILE.tmp" "$WANXIANG_GRAM_URL"
mv "$DEST_FILE.tmp" "$DEST_FILE"

ACTUAL_SHA="$(compute_sha256)"
if [[ "$ACTUAL_SHA" != "$WANXIANG_GRAM_SHA256" ]]; then
  if [[ "$WANXIANG_GRAM_ALLOW_FLOATING" == "1" ]]; then
    echo "NOTICE: Upstream floating LTS wanxiang-lts-zh-hans.gram updated (pinned=$WANXIANG_GRAM_SHA256, actual=$ACTUAL_SHA)"
    printf '%s\n' "$ACTUAL_SHA" > "$FLOATING_MARKER"
    exit 0
  fi
  echo "ERROR: SHA-256 mismatch for $DEST_FILE (expected $WANXIANG_GRAM_SHA256, actual $ACTUAL_SHA)" >&2
  echo "Hint: upstream amzxyz/rime-wanxiang-data updates its floating LTS asset in place; pass WANXIANG_GRAM_ALLOW_FLOATING=1 to build against the latest LTS release." >&2
  rm -f "$DEST_FILE"
  exit 1
fi

echo "Downloaded & verified wanxiang-lts-zh-hans.gram ($WANXIANG_GRAM_SHA256)"
