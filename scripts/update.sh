#!/usr/bin/env bash
# Pull only the approved main branch; then run the deployment script from that revision.
set -euo pipefail
fail(){ printf 'UPDATE STOPPED: %s\n' "$*" >&2; exit 1; }
main(){
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
  local backup_ok=0 manual=0 arg target current gitdir
  # EXIT trap runs after main returns; keep the lock path in script scope.
  lockdir=''
  for arg in "$@"; do
    case "$arg" in
      --backup-confirmed) backup_ok=1 ;;
      --manual-restart) manual=1 ;;
      *) fail "Unknown option: $arg" ;;
    esac
  done
  command -v git >/dev/null || fail "Git is not available in this terminal."
  command -v node >/dev/null || fail "Activate the cPanel Node.js environment first."
  command -v npm >/dev/null || fail "npm is not available."
  node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)' || fail "Node.js 22+ is required."
  [[ "$(git symbolic-ref --quiet --short HEAD)" == main ]] || fail "Switch to the main branch first."
  [[ -z "$(git status --porcelain --untracked-files=no)" ]] || fail "Tracked files have local changes. Review git status; nothing was overwritten."
  gitdir="$(git rev-parse --absolute-git-dir)"
  lockdir="$gitdir/gym-update.lock"
  mkdir -- "$lockdir" 2>/dev/null || fail "Another update is running, or a stale lock exists: $lockdir"
  trap 'rmdir -- "$lockdir" 2>/dev/null || true' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM HUP
  current="$(git rev-parse HEAD)"
  printf 'Current revision: %s\n' "$current"
  git fetch --no-tags origin refs/heads/main
  target="$(git rev-parse FETCH_HEAD)"
  git merge-base --is-ancestor "$current" "$target" || fail "Local main is ahead of or diverged from origin/main. Review manually; no forced reset."
  [[ -z "$(git ls-tree -r --name-only "$target" -- .env node_modules backups tmp)" ]] || fail "Incoming commit tracks a protected local configuration or data path."
  if ! git diff --quiet "$current" "$target" -- db/ src/database.js src/init.js; then
    printf '\nDatabase migration files changed. Finish active workouts, back up SQL and JSON before continuing.\n'
    if [[ "$backup_ok" != 1 ]]; then
      [[ -t 0 ]] || fail "After making a backup, rerun with --backup-confirmed."
      local answer
      read -r -p "Type BACKUP to confirm that the backup is complete: " answer
      [[ "$answer" == BACKUP ]] || fail "No backup confirmation. Source files are unchanged."
    fi
  fi
  git merge --ff-only "$target"
  printf 'Selected revision: %s\n' "$(git rev-parse HEAD)"
  # Read the deployment instructions from the newly checked-out revision.
  if [[ "$manual" == 1 ]]; then
    bash scripts/deploy.sh --manual-restart
  else
    bash scripts/deploy.sh
  fi
}
main "$@"
