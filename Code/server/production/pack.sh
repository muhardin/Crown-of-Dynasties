#!/bin/bash
# On the Mac: builds the game rules and makes crown-server.tgz, the file to copy to the server.
set -euo pipefail
cd "$(dirname "$0")"
(cd .. && npm run build >/dev/null)
mkdir -p modules
cp ../data/modules/index.js modules/
COPYFILE_DISABLE=1 tar --no-xattrs -czf crown-server.tgz docker-compose.yml Caddyfile setup.sh restore.sh README.md modules
ls -lh crown-server.tgz
