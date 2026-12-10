#!/usr/bin/env bash
# Real Git fast-forward tests with isolated fake npm, never a production database.
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
sandbox="$(mktemp -d)"
trap 'rm -rf -- "$sandbox"' EXIT
source="$sandbox/source"
work="$sandbox/work"
mkdir -p "$source/scripts" "$source/src" "$source/db" "$sandbox/bin"
cp "$repo/scripts/update.sh" "$repo/scripts/deploy.sh" "$source/scripts/"
cp "$repo/src/config.js" "$source/src/config.js"
cp "$repo/package.json" "$repo/package-lock.json" "$repo/.gitignore" "$source/"
printf 'console.log("fixture");\n' > "$source/app.js"
cp "$source/app.js" "$source/server.js"
printf 'initial\n' > "$source/db/schema.sql"
git init -q -b main "$source"
git -C "$source" config user.email deploy-test@example.invalid
git -C "$source" config user.name "Deployment test"
git -C "$source" add .
git -C "$source" commit -qm initial
git clone -q --bare "$source" "$sandbox/remote.git"
git -C "$source" remote add origin "$sandbox/remote.git"
git clone -q "$sandbox/remote.git" "$work"
git -C "$work" config user.email deploy-test@example.invalid
git -C "$work" config user.name "Deployment test"
# Ensure no inherited CI/test or production database credentials reach the fixture.
unset DB_NAME DB_USER DB_PASSWORD DB_HOST DB_PORT DB_SOCKET DB_SSL_CA DB_ALLOW_LOCAL_KEY_RETRIEVAL SIGNUP_TOKEN APP_ORIGIN
cat > "$work/.env" <<'ENV'
NODE_ENV=production
APP_ORIGIN=https://gym.example.invalid
DB_NAME=fixture
DB_USER=fixture
DB_PASSWORD=fixture-only-password
ENV
cp "$work/.env" "$sandbox/env-original"
mkdir -p "$work/backups"
printf 'keep me\n' > "$work/backups/keep.txt"
export DEPLOY_LOG="$sandbox/npm.log"
cat > "$sandbox/bin/npm" <<'NPM'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "$DEPLOY_LOG"
case "$*" in
  "ci --omit=dev"|"install") mkdir -p node_modules ;;
  "ls --omit=dev --depth=0") test -d node_modules ;;
  "run db:init") ;;
  *) exit 2 ;;
esac
NPM
chmod +x "$sandbox/bin/npm"
export PATH="$sandbox/bin:$PATH"
export GYM_NPM_MODE=auto
run(){ bash "$work/scripts/update.sh" --manual-restart "$@"; }
publish(){ git -C "$source" add .;git -C "$source" commit -qm "$1";git -C "$source" push -q origin main; }
printf '// new source\n' >> "$source/app.js"
publish "ordinary update"
run
test "$(git -C "$work" rev-parse HEAD)" = "$(git -C "$source" rev-parse HEAD)"
cmp "$work/.env" "$sandbox/env-original"
test "$(cat "$work/backups/keep.txt")" = 'keep me'
test ! -e "$work/tmp/restart.txt"
test ! -d "$work/.git/gym-update.lock"
grep -qx 'ci --omit=dev' "$DEPLOY_LOG"
run
test "$(grep -c '^ci --omit=dev$' "$DEPLOY_LOG")" = 1
# Dirty tracked files must prevent any update.
printf '// local change\n' >> "$work/app.js"
if run; then echo 'Expected dirty tree rejection' >&2; exit 1; fi
git -C "$work" restore app.js
# A schema change requires explicit backup confirmation before source files change.
printf 'migration\n' >> "$source/db/schema.sql"
publish "schema change"
old="$(git -C "$work" rev-parse HEAD)"
if run </dev/null; then echo 'Expected backup confirmation rejection' >&2; exit 1; fi
test "$(git -C "$work" rev-parse HEAD)" = "$old"
run --backup-confirmed
test "$(git -C "$work" rev-parse HEAD)" = "$(git -C "$source" rev-parse HEAD)"
test ! -d "$work/.git/gym-update.lock"
# Verify CloudLinux symlink mode uses ordinary npm install, not npm ci.
rm -rf "$work/node_modules"
mkdir -p "$sandbox/selector-modules"
ln -s "$sandbox/selector-modules" "$work/node_modules"
run
test -L "$work/node_modules"
grep -qx 'install' "$DEPLOY_LOG"
# Incoming protected configuration must not overwrite private .env.
printf 'BAD\n' > "$source/.env"
git -C "$source" add -f .env
publish "protected config rejection fixture"
if run; then echo 'Expected protected path rejection' >&2; exit 1; fi
cmp "$work/.env" "$sandbox/env-original"
# Divergence must never be resolved by force.
printf '// local commit\n' >> "$work/app.js"
git -C "$work" add app.js
git -C "$work" commit -qm local
if run; then echo 'Expected divergence rejection' >&2; exit 1; fi
test ! -d "$work/.git/gym-update.lock"
echo 'Deployment Git safety checks passed (fast-forward, protected data, dependency reuse, selector mode, backup prompt, dirty/divergent refusal).'
