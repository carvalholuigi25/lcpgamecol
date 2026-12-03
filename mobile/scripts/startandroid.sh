#!/usr/bin/env bash
# Start the lcpgamecol Android app on an emulator or a physical device.
#
# Steps: start the FastAPI backend (unless it already runs), boot or find the
# target, map the API ports with `adb reverse`, then `npx expo run:android`.
# With the ports reversed the app reaches the backend at http://localhost:8000
# from both the emulator and a USB phone, so EXPO_PUBLIC_API_URL is set to that.
#
# Usage: bash mobile/scripts/startandroid.sh [emulator|device|auto] [options] [-- expo args]
#   emulator          Use a running emulator, or boot one
#   device            Use a physical device (USB, or wireless debugging already paired)
#   auto (default)    A physical device if one is connected, else the emulator
# Options:
#   --avd NAME        AVD to boot (default: the first from `emulator -list-avds`)
#   --serial SERIAL   adb serial to use (see `adb devices`)
#   --https           Start the backend with certs/localhost.pem; API URL becomes https://
#   --no-backend      Do not start the backend
#   --api-url URL     Override EXPO_PUBLIC_API_URL (e.g. http://192.168.1.20:8000)
#   -h, --help        Show this help
# Anything after `--` goes to `npx expo run:android` (e.g. -- --variant release).
#
# Works in Git Bash (Windows), Linux and macOS.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MOBILE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$MOBILE_DIR/.." && pwd)"

API_PORT=8000
REVERSE_PORTS=(8000 8001 8081)   # API, second API port, Metro bundler
BOOT_TIMEOUT=240                 # seconds to wait for an emulator to boot

MODE="auto"
AVD=""
SERIAL=""
HTTPS=0
START_BACKEND=1
API_URL=""
EXPO_ARGS=()

usage() { sed -n '2,22p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }
die() { echo "ERROR: $*" >&2; exit 1; }
info() { echo "==> $*"; }

while [[ $# -gt 0 ]]; do
    case "$1" in
        emulator|device|auto) MODE="$1" ;;
        --avd) [[ $# -ge 2 ]] || die "--avd needs a name"; AVD="$2"; shift ;;
        --serial) [[ $# -ge 2 ]] || die "--serial needs a value"; SERIAL="$2"; shift ;;
        --https) HTTPS=1 ;;
        --no-backend) START_BACKEND=0 ;;
        --api-url) [[ $# -ge 2 ]] || die "--api-url needs a URL"; API_URL="$2"; shift ;;
        -h|--help) usage; exit 0 ;;
        --) shift; EXPO_ARGS=("$@"); break ;;
        *) die "unknown argument: $1 (see --help)" ;;
    esac
    shift
done

# --- Android SDK -------------------------------------------------------------
EXE=""
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) EXE=".exe" ;; esac

find_sdk() {
    local candidates=(
        "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}"
        "/c/andstudio"
        "${LOCALAPPDATA:+$(cygpath -u "$LOCALAPPDATA" 2>/dev/null || echo "$LOCALAPPDATA")/Android/Sdk}"
        "$HOME/Android/Sdk" "$HOME/Library/Android/sdk"
    )
    local dir
    for dir in "${candidates[@]}"; do
        [[ -n "$dir" ]] || continue
        dir="$(cygpath -u "$dir" 2>/dev/null || echo "$dir")"
        if [[ -x "$dir/platform-tools/adb$EXE" ]]; then echo "$dir"; return 0; fi
    done
    return 1
}

SDK="$(find_sdk)" || die "Android SDK not found. Set ANDROID_HOME to the SDK folder."
ADB="$SDK/platform-tools/adb$EXE"
EMULATOR="$SDK/emulator/emulator$EXE"
info "Android SDK: $SDK"

"$ADB" start-server >/dev/null 2>&1 || die "adb could not start"

# Serials of attached devices in the "device" state (not offline/unauthorized).
online_serials() { "$ADB" devices | tr -d '\r' | awk 'NR > 1 && $2 == "device" { print $1 }'; }
online_emulators() { online_serials | grep '^emulator-' || true; }
online_physical() { online_serials | grep -v '^emulator-' || true; }

# --- Backend -----------------------------------------------------------------
BACKEND_PID=""

port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

kill_tree() {
    local pid="$1" child
    if [[ -r "/proc/$pid/winpid" ]]; then
        # Git Bash: python.exe is a native process; /T also stops uvicorn's reload worker
        taskkill //F //T //PID "$(cat "/proc/$pid/winpid")" >/dev/null 2>&1 || true
    fi
    for child in $(pgrep -P "$pid" 2>/dev/null || true); do kill_tree "$child"; done
    kill "$pid" 2>/dev/null || true
}

cleanup() {
    if [[ -n "$BACKEND_PID" ]]; then
        info "Stopping the backend"
        kill_tree "$BACKEND_PID"
    fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

start_backend() {
    if port_open "$API_PORT"; then
        info "Backend already listening on port $API_PORT"
        return
    fi
    local args=(python -m uvicorn main:app --reload --env-file config.env)
    if [[ $HTTPS -eq 1 ]]; then
        [[ -f "$PROJECT_ROOT/certs/localhost.pem" && -f "$PROJECT_ROOT/certs/localhost-key.pem" ]] \
            || die "certs/localhost.pem missing: run 'npm run cert' (or certlinux) in the project root"
        args+=(--ssl-certfile certs/localhost.pem --ssl-keyfile certs/localhost-key.pem)
    fi
    local log="$PROJECT_ROOT/backend-android.log"
    info "Starting the backend (log: $log)"
    (cd "$PROJECT_ROOT" && exec bash scripts/activate.sh "${args[@]}") >"$log" 2>&1 &
    BACKEND_PID=$!
    local i
    for ((i = 0; i < 60; i++)); do
        port_open "$API_PORT" && { info "Backend is up on port $API_PORT"; return; }
        kill -0 "$BACKEND_PID" 2>/dev/null || { tail -n 20 "$log" >&2; die "the backend exited"; }
        sleep 1
    done
    tail -n 20 "$log" >&2
    die "the backend did not open port $API_PORT within 60s"
}

# --- Targets -----------------------------------------------------------------
wait_for_boot() {
    local serial="$1" waited=0
    info "Waiting for $serial to finish booting"
    while [[ "$("$ADB" -s "$serial" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" != "1" ]]; do
        (( waited >= BOOT_TIMEOUT )) && die "$serial did not boot within ${BOOT_TIMEOUT}s"
        sleep 2; waited=$((waited + 2))
    done
}

# AVD names; newer emulators may print "INFO | ..." lines, which are dropped.
list_avds() { "$EMULATOR" -list-avds 2>/dev/null | tr -d '\r' | grep -v -e '^INFO' -e '^$' || true; }

all_emulator_serials() { "$ADB" devices | tr -d '\r' | awk 'NR > 1 && $1 ~ /^emulator-/ { print $1 }'; }

avd_of() { "$ADB" -s "$1" emu avd name 2>/dev/null | tr -d '\r' | head -n 1; }

use_emulator() {
    [[ -x "$EMULATOR" ]] || die "emulator not found at $EMULATOR (install it with the SDK Manager)"
    if [[ -z "$AVD" ]]; then
        local running; running="$(online_emulators | head -n 1)"
        if [[ -n "$running" ]]; then
            SERIAL="$running"
            info "Using running emulator $SERIAL ($(avd_of "$SERIAL"))"
            wait_for_boot "$SERIAL"
            return
        fi
        AVD="$(list_avds | head -n 1)"
        [[ -n "$AVD" ]] || die "no AVD found. Create one in Android Studio > Device Manager."
    else
        list_avds | grep -qx "$AVD" || die "AVD '$AVD' not found. Available: $(list_avds | paste -sd ' ' -)"
        local s
        for s in $(online_emulators); do
            if [[ "$(avd_of "$s")" == "$AVD" ]]; then
                SERIAL="$s"; info "Using running emulator $SERIAL ($AVD)"; wait_for_boot "$SERIAL"; return
            fi
        done
    fi

    local before; before="$(all_emulator_serials)"
    info "Booting AVD '$AVD'"
    nohup "$EMULATOR" -avd "$AVD" -netdelay none -netspeed full >/dev/null 2>&1 &
    local waited=0 s
    while [[ -z "$SERIAL" ]]; do
        (( waited >= BOOT_TIMEOUT )) && die "emulator '$AVD' did not appear in adb within ${BOOT_TIMEOUT}s"
        sleep 2; waited=$((waited + 2))
        for s in $(all_emulator_serials); do
            grep -qx "$s" <<<"$before" || { SERIAL="$s"; break; }
        done
    done
    "$ADB" -s "$SERIAL" wait-for-device
    wait_for_boot "$SERIAL"
    info "Emulator $SERIAL ($AVD) is ready"
}

use_device() {
    local devices; devices="$(online_physical)"
    if [[ -z "$devices" ]]; then
        if "$ADB" devices | tr -d '\r' | awk 'NR > 1 && $2 == "unauthorized"' | grep -q .; then
            die "the phone is unauthorized: unlock it and accept the 'Allow USB debugging' prompt"
        fi
        die "no physical device found. Enable Developer options > USB debugging, plug in the phone and check 'adb devices'."
    fi
    SERIAL="$(head -n 1 <<<"$devices")"
    if [[ $(wc -l <<<"$devices") -gt 1 ]]; then
        info "Several devices connected ($(paste -sd ' ' - <<<"$devices")); using $SERIAL. Pick another with --serial."
    fi
    info "Using device $SERIAL ($("$ADB" -s "$SERIAL" shell getprop ro.product.model 2>/dev/null | tr -d '\r'))"
}

# --- Main --------------------------------------------------------------------
if [[ -n "$SERIAL" ]]; then
    online_serials | grep -qx "$SERIAL" || die "device '$SERIAL' is not connected (see 'adb devices')"
    if [[ "$SERIAL" == emulator-* ]]; then wait_for_boot "$SERIAL"; fi
else
    if [[ "$MODE" == "auto" ]]; then
        if [[ -n "$(online_physical)" ]]; then MODE="device"; else MODE="emulator"; fi
        info "Mode: $MODE"
    fi
    if [[ "$MODE" == "emulator" ]]; then use_emulator; else use_device; fi
fi

if [[ $START_BACKEND -eq 1 ]]; then start_backend; fi

info "Mapping ports on $SERIAL: ${REVERSE_PORTS[*]}"
for port in "${REVERSE_PORTS[@]}"; do
    "$ADB" -s "$SERIAL" reverse "tcp:$port" "tcp:$port" >/dev/null
done

if [[ -z "$API_URL" ]]; then
    if [[ $HTTPS -eq 1 ]]; then API_URL="https://localhost:$API_PORT"; else API_URL="http://localhost:$API_PORT"; fi
fi
export EXPO_PUBLIC_API_URL="$API_URL"
info "EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL"

cd "$MOBILE_DIR"
[[ -d node_modules ]] || { info "Installing mobile dependencies"; npm install; }

info "npx expo run:android --device $SERIAL ${EXPO_ARGS[*]:-}"
# ${arr[@]+...} keeps an empty array safe under `set -u` on bash 3.2 (macOS)
npx expo run:android --device "$SERIAL" ${EXPO_ARGS[@]+"${EXPO_ARGS[@]}"}
