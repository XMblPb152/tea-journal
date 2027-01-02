#!/usr/bin/env bash
# Only static assets tracked in Git; no browser state, private photos or QA files.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
rev=$(git rev-parse --verify "${1:-HEAD}^{commit}")
out=$(realpath -m "${2:-../tea-releases}")
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git archive "$rev" -- index.html app.js styles.css topbar-fix.css journal-storage.js \
  sw.js tea-offline.js offline-reset.html app.webmanifest icon-192.png icon-512.png \
  journal-backup.js journal-restore.js journal-model.js tea-ids.js backup-menu.js catalog-guide.js avatar.webp \
  illustrations tea-core.js tea-sound.js singing-bowl.mp3 tea-clay180.js tea-book.js tea-photos.js fflate.js LICENSE-fflate.txt data/reference.json data/purchases.json data/reviews.json data/tea-brewing.json data/tea-brewing-180ml.json \
  data/tea-histories.json data/tea-covers.json data/sostoyanie-winter-2027.txt | tar -x -C "$tmp"
name="tea-journal-${rev:0:12}.zip"
(
  cd "$tmp"
  find . -type f ! -name SHA256SUMS -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > SHA256SUMS
  sha256sum --quiet -c SHA256SUMS
  zip -X -q -r "$out/$name" .
)
(cd "$out"; sha256sum "$name" | tee "$name.sha256")
