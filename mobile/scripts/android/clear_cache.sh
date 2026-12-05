#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MOBILE_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo "Clearing Android build cache and stopping services..."

if command -v adb >/dev/null 2>&1; then
    adb kill-server >/dev/null 2>&1 || true
elif command -v adb.exe >/dev/null 2>&1; then
    adb.exe kill-server >/dev/null 2>&1 || true
fi

if [[ -x "$MOBILE_DIR/android/gradlew" ]]; then
    (cd "$MOBILE_DIR/android" && ./gradlew --stop >/dev/null 2>&1) || true
elif [[ -f "$MOBILE_DIR/android/gradlew.bat" ]]; then
    (cd "$MOBILE_DIR/android" && cmd.exe /d /c gradlew.bat --stop >/dev/null 2>&1) || true
fi

remove_dir() {
    local dir="$1"
    [[ -n "$dir" ]] || return
    if [[ -d "$dir" ]]; then
        rm -rf -- "$dir"
    fi
}

echo "Clearing Android build directories..."
remove_dir "$MOBILE_DIR/android/.gradle"
remove_dir "$MOBILE_DIR/android/.cxx"
remove_dir "$MOBILE_DIR/android/app/build"
remove_dir "$HOME/.gradle/caches"
remove_dir "$HOME/.gradle/daemon"
remove_dir "$HOME/.cxx"

TEMP_DIRS=()
to_unix_path() {
    local dir="$1"
    if command -v cygpath >/dev/null 2>&1; then
        cygpath -u "$dir" 2>/dev/null || echo "$dir"
    else
        echo "$dir"
    fi
}

[[ -n "${TMPDIR:-}" ]] && TEMP_DIRS+=("$TMPDIR")
[[ -n "${TEMP:-}" ]] && TEMP_DIRS+=("$(to_unix_path "$TEMP")")
[[ -n "${TMP:-}" ]] && TEMP_DIRS+=("$(to_unix_path "$TMP")")

case "$(uname -s)" in
    MINGW*|MSYS*|CYGWIN*)
        if command -v cygpath >/dev/null 2>&1; then
            [[ -n "${LOCALAPPDATA:-}" ]] && TEMP_DIRS+=("$(cygpath -u "$LOCALAPPDATA" 2>/dev/null)/Temp")
        fi
        ;;
    *)
        [[ -d /tmp ]] && TEMP_DIRS+=("/tmp")
        ;;
esac

for temp_dir in "${TEMP_DIRS[@]}"; do
    [[ -d "$temp_dir" ]] || continue
    while IFS= read -r -d '' expo_dir; do
        remove_dir "$expo_dir"
    done < <(find "$temp_dir" -mindepth 1 -maxdepth 1 -type d -name 'expo-*' -print0 2>/dev/null)
done

echo "Android build caches cleared."
cd "$MOBILE_DIR"
