#!/bin/sh
# Installs the newest version on the main branch that passed its tests on GitHub, for a site that runs in Docker.
# If it does not start, the version before it comes back, with the data as it was. Without a new version, nothing happens.
#
#   ./update.sh           now
#   ./update.sh --again   also a version that did not start the last time
#
# Every night at 4, with `crontab -e`:
#   0 4 * * * /path/to/robolearn/update.sh >> /path/to/robolearn/update.log 2>&1

set -eu
cd "$(dirname "$0")"
refused=.git/robolearn-refused # the version that did not start

say() { echo "$(date '+%Y-%m-%d %H:%M')  $*"; }
stop() { say "$*"; exit 1; }
compose() { docker compose --progress quiet "$@"; }

# The whole script is read before it starts, because an update may replace this file.
main() {
  exec 9> .git/robolearn-update.lock
  flock -n 9 || stop "Another update is still running."

  repository=$(git remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')
  git fetch -q origin main || stop "GitHub could not be reached. The next run tries again."
  answer=$(curl -fsS --retry 3 --max-time 30 "https://api.github.com/repos/$repository/actions/workflows/tests.yml/runs?branch=main&event=push&status=success&per_page=1") \
    || stop "GitHub did not say which versions passed their tests. The next run tries again."
  new=$(echo "$answer" | grep -oE '"head_sha": *"[0-9a-f]{40}"' | head -n 1 | grep -oE '[0-9a-f]{40}') || stop "No version has passed its tests yet."
  old=$(git rev-parse HEAD)

  if git merge-base --is-ancestor "$new" "$old"; then return 0; fi # nothing newer has passed
  if ! git merge-base --is-ancestor "$new" origin/main || ! git merge-base --is-ancestor "$old" "$new"; then
    stop "This folder and the main branch on GitHub have gone different ways. Somebody has to look at it."
  fi
  if [ "$(cat "$refused" 2> /dev/null)" = "$new" ] && [ "${1:-}" != "--again" ]; then return 0; fi

  say "New version: $(git log -1 --format='%h %s' "$new")"
  saved=$(compose exec -T site robolearn backup | sed -n 's/^Saved //p') || true
  [ -n "$saved" ] || stop "The site is not running, so its data cannot be saved first. Nothing was changed."
  docker image tag robolearn robolearn:before
  git merge -q --ff-only "$new" || stop "Files in this folder were changed by hand. Nothing was installed."
  if ! compose build -q; then
    git reset -q --keep "$old"
    stop "It could not be built. The site keeps running as before, and the next run tries again."
  fi
  if compose up -d --wait --wait-timeout 180; then
    rm -f "$refused"
    docker image prune -f --filter label=org.opencontainers.image.title=RoboLearn > /dev/null # older versions of this image
    say "It is running."
    return 0
  fi

  say "It did not start. Its last words:"
  compose logs --no-log-prefix --tail 25 site || true
  compose stop site
  git reset -q --keep "$old"
  docker image tag robolearn:before robolearn
  # The new version may have changed the database already. This is the copy from a minute ago.
  # shellcheck disable=SC2016 # $1 is for the shell in the container
  compose run --rm -T site sh -c 'rm -f /data/robolearn.db-wal /data/robolearn.db-shm && cp "$1" /data/robolearn.db' sh "$saved"
  compose up -d --no-build --wait
  echo "$new" > "$refused"
  stop "The version before it is running again: $(git log -1 --format='%h %s')"
}

main "$@"
exit
