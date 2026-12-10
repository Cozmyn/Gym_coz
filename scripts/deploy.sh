#!/usr/bin/env bash
# Apply checked-out code to a cPanel Node.js application. Called by update.sh.
set -euo pipefail
fail(){ printf 'DEPLOY STOPPED: %s\n' "$*" >&2; exit 1; }
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
manual=0
case "${1:-}" in
  '') ;;
  --manual-restart) manual=1 ;;
  *) fail "Unknown option: $1" ;;
esac
[[ "$#" -le 1 ]] || fail "Too many options."
export NODE_ENV=production
node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)' || fail "Node.js 22+ is required."
[[ -f package-lock.json ]] || fail "Missing dependency lockfile."
# config.js loads the private project .env; environment variables take precedence.
origin="$(node --input-type=module -e 'import {config} from "./src/config.js"; const c=config(); for(const k of ["DB_NAME","DB_USER","DB_PASSWORD"])if(!process.env[k])throw Error("Missing "+k); console.log(c.origin)')" || fail "Set production APP_ORIGIN and the same database configuration used by cPanel."
mkdir -p -- tmp
mode="${GYM_NPM_MODE:-auto}"
case "$mode" in
  auto) if [[ -L node_modules ]]; then mode=selector; else mode=ci; fi ;;
  ci|selector) ;;
  *) fail "GYM_NPM_MODE must be auto, ci or selector." ;;
esac
[[ "$mode" != ci || ! -L node_modules ]] || fail "Do not replace CloudLinux's node_modules symlink. Use GYM_NPM_MODE=selector."
fingerprint="$(git hash-object package-lock.json):$(node --version):$mode"
if [[ -f tmp/gym-deps ]] && [[ "$(cat tmp/gym-deps)" == "$fingerprint" ]] && npm ls --omit=dev --depth=0 >/dev/null 2>&1; then
  printf 'Dependencies already match the lockfile.\n'
else
  printf 'Installing dependencies (%s).\n' "$mode"
  if [[ "$mode" == selector ]]; then
    # CloudLinux Selector environments may require npm install without arguments.
    npm install
  else
    npm ci --omit=dev
  fi
  git diff --quiet -- package.json package-lock.json || fail "npm modified a tracked dependency file. Review it before continuing."
  printf '%s\n' "$fingerprint" > tmp/gym-deps
fi
node --check app.js
node --check server.js
# The current migration is repeatable and does not drop existing user data.
# Back up the DB before every deployment, especially when migration code changes.
npm run db:init
if [[ "$manual" == 1 ]]; then
  printf '\nCode and schema are ready. Restart or Redeploy in your hosting panel, then open %s/health.\n' "$origin"
  printf 'Health check has NOT been performed. Revision: %s\n' "$(git rev-parse HEAD)"
  exit 0
fi
touch -- tmp/restart.txt
printf 'Passenger restart requested. Checking %s/health ...\n' "$origin"
GYM_HEALTH_ORIGIN="$origin" node --input-type=module <<'JS'
const url=new URL("/health",process.env.GYM_HEALTH_ORIGIN);
for(let attempt=0;attempt<8;attempt++){
  try{
    const response=await fetch(url,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(4000)});
    if(response.ok&&(await response.json()).ok===true){console.log("Health check: OK");process.exit(0)}
  }catch{}
  if(attempt<7)await new Promise(resolve=>setTimeout(resolve,2000));
}
console.error("Health check failed. Source files are updated; verify the Passenger restart, database and HTTPS in cPanel. No automatic rollback was attempted.");
process.exit(1);
JS
printf 'Deployment completed: %s\n' "$(git rev-parse HEAD)"
