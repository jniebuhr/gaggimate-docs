#!/usr/bin/env bash
# Builds the interactive touchscreen simulator (GaggiMate firmware compiled to WebAssembly by Pavel
# Feldman's websim) and copies the runtime the docs need into public/simulator/.
#
#   scripts/build-simulator.sh [--tag vX.Y.Z]
#
# Pins come from simulator/source.json (--tag overrides the firmware tag). Work dir: $SIM_WORK
# (default .simulator-build/). Needs git, node 22+, python 3 with protobuf + grpcio-tools, cmake,
# ninja and emsdk (at $EMSDK or ~/emsdk). See simulator/README.md.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

TAG=""
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG="${2:?--tag needs a value}"; shift 2 ;;
    --tag=*) TAG="${1#--tag=}"; shift ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

WORK="${SIM_WORK:-$ROOT/.simulator-build}"
OUT="$ROOT/public/simulator"
FW="$WORK/firmware"

# LF checkouts everywhere: patches and shell scripts break on CRLF (Git for Windows defaults to autocrlf).
GIT=(git -c core.autocrlf=false -c advice.detachedHead=false)

log() { echo "==> $*"; }
die() { echo "ERROR: $*" >&2; exit 1; }

# Paths handed to native Windows programs (node, python) must not be MSYS paths.
native() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else echo "$1"; fi; }

# Reads a value from simulator/source.json, e.g. `pin firmware.tag`.
pin() {
  node -e 'const v = process.argv[2].split(".").reduce((o, k) => (o == null ? o : o[k]), JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))); if (v == null) process.exit(1); console.log(v);' \
    "$(native "$ROOT/simulator/source.json")" "$1"
}

FW_REPO="$(pin firmware.repo)"
FW_TAG="${TAG:-$(pin firmware.tag)}"
WS_REPO="$(pin websim.repo)"
WS_COMMIT="$(pin websim.commit)"
WS_BASE="$(pin websim.base)" # upstream commit the websim fork branched from
EMSDK_VERSION="$(pin emsdk)"

# ---- toolchain -----------------------------------------------------------------------------------

mkdir -p "$WORK/bin"
export PATH="$WORK/bin:$PATH"

# websim's build.sh calls python3 (nanopb's generator needs protobuf + grpcio-tools). On Windows,
# python3 is often the Store stub or another install, so shim python3 to the first one that works.
PY=""
rm -f "$WORK/bin/python3"
for candidate in python3 python; do
  if "$candidate" -c 'import sys, google.protobuf, grpc_tools; assert sys.version_info >= (3, 8)' >/dev/null 2>&1; then
    PY="$candidate"
    break
  fi
done
[ -n "$PY" ] || die "no python 3 with protobuf and grpcio-tools found (pip install protobuf grpcio-tools)"
if [ "$PY" != python3 ]; then
  printf '#!/usr/bin/env bash\nexec "%s" "$@"\n' "$(command -v "$PY")" > "$WORK/bin/python3"
  chmod +x "$WORK/bin/python3"
  hash -r
fi

# cmake/ninja installed with `pip install --user` land in the user scripts dir, often not on PATH.
if ! command -v cmake >/dev/null 2>&1 || ! command -v ninja >/dev/null 2>&1; then
  for scheme in nt_user posix_user; do
    dir="$(python3 -c "import sysconfig; print(sysconfig.get_path('scripts', '$scheme'))" 2>/dev/null | tr -d '\r' || true)"
    [ -n "$dir" ] && [ -d "$dir" ] && export PATH="$PATH:$(cd "$dir" && pwd)"
  done
fi
command -v cmake >/dev/null 2>&1 || die "cmake not found (pip install cmake)"
command -v ninja >/dev/null 2>&1 || die "ninja not found (pip install ninja)"

if ! command -v emcc >/dev/null 2>&1; then
  # shellcheck disable=SC1091
  source "${EMSDK:-$HOME/emsdk}/emsdk_env.sh" >/dev/null 2>&1 || die "emsdk not found at ${EMSDK:-$HOME/emsdk}"
fi
if ! emcc --version | head -1 | grep -q " $EMSDK_VERSION "; then
  # A different Emscripten changes the output; fine for local experiments, not for a published build.
  [ -z "${CI:-}" ] || die "emcc is not $EMSDK_VERSION: $(emcc --version | head -1)"
  echo "WARNING: emcc is not $EMSDK_VERSION: $(emcc --version | head -1)" >&2
fi

# ---- sources ---------------------------------------------------------------------------------------

log "Firmware $FW_REPO@$FW_TAG"
rm -rf "$FW"
"${GIT[@]}" clone -q -c core.autocrlf=false --depth 1 -b "$FW_TAG" "https://github.com/$FW_REPO.git" "$FW"
FW_COMMIT="$(git -C "$FW" rev-parse HEAD)"

log "websim $WS_REPO@$WS_COMMIT"
WS="$WORK/websim-src"
if [ "$(git -C "$WS" rev-parse HEAD 2>/dev/null || true)" != "$WS_COMMIT" ] ||
  ! git -C "$WS" cat-file -e "$WS_BASE^{commit}" 2>/dev/null; then
  rm -rf "$WS"
  git init -q "$WS"
  git -C "$WS" config core.autocrlf false
  git -C "$WS" fetch -q --depth 1 "https://github.com/$WS_REPO.git" "$WS_BASE" "$WS_COMMIT"
  "${GIT[@]}" -C "$WS" checkout -q "$WS_COMMIT"
fi
# websim/ is new in the fork: copy it. sim/ (the desktop simulator) also lives upstream and moves on
# with the firmware, so apply only the fork's own sim/ changes (base..commit) instead of copying it.
cp -R "$WS/websim" "$FW/"
git -C "$WS" diff --binary "$WS_BASE" "$WS_COMMIT" -- sim | git -C "$FW" apply --whitespace=nowarn ||
  die "websim's sim/ changes do not apply to $FW_TAG"

log "Patches"
shopt -s nullglob
for p in "$ROOT"/simulator/patches/*.patch; do
  echo "    $(basename "$p")"
  git -C "$FW" apply --whitespace=nowarn "$p" || die "patch $(basename "$p") does not apply to $FW_TAG"
done
shopt -u nullglob
# Commit the overlay + patches and move the tag onto that commit, so the firmware's version string
# (git describe in wasm/build.sh) reads the plain release tag instead of "$FW_TAG-dirty". Local only.
git -C "$FW" add -A
git -C "$FW" -c user.name="simulator build" -c user.email="simulator-build@localhost"   commit -q -m "websim overlay and simulator/patches for $FW_TAG"
git -C "$FW" tag -f "$FW_TAG" >/dev/null

log "Third-party sources"
TP="$FW/websim/wasm/third_party"
mkdir -p "$TP" "$WORK/third_party"
for name in lvgl ArduinoJson nanopb PSM; do
  repo="$(pin "thirdParty.$name.repo")"
  ref="$(pin "thirdParty.$name.ref" || true)"
  commit="$(pin "thirdParty.$name.commit" || true)"
  cache="$WORK/third_party/$name-${ref:-$commit}"
  if ! git -C "$cache" rev-parse -q --verify HEAD >/dev/null 2>&1; then
    rm -rf "$cache"
    if [ -n "$ref" ]; then
      "${GIT[@]}" clone -q -c core.autocrlf=false --depth 1 -b "$ref" "https://github.com/$repo.git" "$cache"
    else
      git init -q "$cache"
      git -C "$cache" config core.autocrlf false
      git -C "$cache" fetch -q --depth 1 "https://github.com/$repo.git" "$commit"
      "${GIT[@]}" -C "$cache" checkout -q FETCH_HEAD
    fi
  fi
  cp -R "$cache" "$TP/$name"
done

# ---- build + test ----------------------------------------------------------------------------------

cd "$FW/websim"
log "npm ci"
npm ci --no-audit --no-fund --loglevel=error
# Same as `npm run build` (wasm/build.sh && tsc), spelled out so it also runs where npm uses cmd.exe.
log "Build (wasm)"
bash wasm/build.sh
log "Build (TypeScript)"
npm run --silent build:ts
log "websim tests"
# Same as `npm test` (the TypeScript is built above), with a per-test timeout so a hung simulation
# fails instead of stalling CI.
node --test --test-timeout=300000 test/*.test.mjs
cd "$ROOT"

# ---- copy the runtime -----------------------------------------------------------------------------

log "Copy runtime to public/simulator"
rm -rf "$OUT"
mkdir -p "$OUT"
node - "$(native "$FW/websim/dist")" "$(native "$OUT")" "$FW_TAG" "$FW_COMMIT" "https://github.com/$WS_REPO" "$WS_COMMIT" "$EMSDK_VERSION" <<'JS'
// Copies Simulation.js and everything it imports (relative imports only, walked transitively), the
// two firmware modules and the seed profiles; then writes manifest.json with sha256 per file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const [dist, out, firmwareTag, firmwareCommit, websimRepo, websimCommit, emsdk] = process.argv.slice(2);

const files = new Set();
const pending = ['src/host/Simulation.js'];
while (pending.length) {
  const rel = pending.pop();
  if (files.has(rel)) continue;
  files.add(rel);
  const code = fs.readFileSync(path.join(dist, rel), 'utf8');
  for (const m of code.matchAll(/(?:^|[;\s])(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm)) {
    const spec = m[1] ?? m[2] ?? m[3];
    if (!spec.startsWith('.')) throw new Error(`${rel} imports bare module "${spec}"; the docs runtime must not need it`);
    pending.push(path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec)));
  }
}
for (const name of ['display', 'controller']) for (const ext of ['mjs', 'wasm']) files.add(`wasm/${name}.${ext}`);
files.add('wasm/seed-profiles.json');

const hashes = {};
for (const rel of [...files].sort()) {
  const src = path.join(dist, rel);
  const dst = path.join(out, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  hashes[rel] = crypto.createHash('sha256').update(fs.readFileSync(dst)).digest('hex');
}
const manifest = {
  firmwareTag, firmwareCommit, websimRepo, websimCommit, emsdk,
  builtAt: new Date().toISOString(),
  files: hashes,
};
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`    ${Object.keys(hashes).length} files: ${Object.keys(hashes).join(', ')}`);
JS

cat > "$OUT/LICENSE-NOTICE.md" <<EOF
# Simulator runtime: license and attribution

The files in this folder are generated by \`scripts/build-simulator.sh\`; do not edit them by hand.

- **GaggiMate firmware** ([jniebuhr/gaggimate](https://github.com/jniebuhr/gaggimate), tag
  \`$FW_TAG\`, commit \`$FW_COMMIT\`), compiled to WebAssembly.
- **GaggiMate web simulator (websim)** by Pavel Feldman
  ([$WS_REPO](https://github.com/$WS_REPO/tree/$WS_COMMIT/websim), commit \`$WS_COMMIT\`):
  the WebAssembly platform layer and the TypeScript machine model in \`src/\`.

Both are licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
Changes: the patches in \`simulator/patches/\` of the docs repository (see \`simulator/README.md\`).
Used in the GaggiMate documentation with permission, see
[jniebuhr/gaggimate#995](https://github.com/jniebuhr/gaggimate/issues/995).

## Third-party components

Compiled into the WebAssembly modules:

EOF
# One line per pinned library in simulator/source.json, plus the Emscripten runtime.
node -e '
const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
for (const [name, p] of Object.entries(s.thirdParty)) {
  const ref = p.ref || p.commit;
  const url = "https://github.com/" + p.repo;
  console.log("- **" + name + "** ([" + p.repo + "](" + url + "), `" + ref + "`): [" + p.license + "](" + url + "/blob/" + ref + "/" + p.licenseFile + ")");
}
const em = "https://github.com/emscripten-core/emscripten/blob/" + s.emsdk;
console.log("- **Emscripten** " + s.emsdk + " runtime: [MIT / University of Illinois NCSA](" + em + "/LICENSE)");
console.log("- **musl** C library (as shipped with Emscripten): [MIT](" + em + "/system/lib/libc/musl/COPYRIGHT)");
' "$(native "$ROOT/simulator/source.json")" >> "$OUT/LICENSE-NOTICE.md"

log "Done: $(du -sh "$OUT" | cut -f1) in public/simulator ($FW_TAG, $FW_COMMIT)"
