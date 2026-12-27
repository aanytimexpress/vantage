#!/bin/sh
# Run before every production deploy: ./scripts/before-deploy.sh <sha that is live now on bappi.online>
# The site is worked on from more than one chat, each with its own branch. On 27 Dec 2026 a deploy from file-review
# took ALPHA 12 off the site for an hour, because it had gone live from another branch. So: what is live must be part
# of what is about to go live, and so must every branch touched in the last days.
git fetch -q origin
bad=0
if ! git merge-base --is-ancestor "$1" HEAD; then echo "STOP: the live version $1 is not in this branch. Merge it first."; bad=1; fi
for b in $(git for-each-ref --sort=-committerdate --format='%(refname:short)' refs/remotes/origin | grep -v -e HEAD -e origin/main -e origin/backup); do
  n=$(git log --no-merges --oneline --since='10 days ago' "HEAD..$b" | wc -l)
  [ "$n" -gt 0 ] && echo "Look at $b: $n commits that are not in this branch"
done
[ $bad = 0 ] && echo "OK: the live version is in this branch."
exit $bad
