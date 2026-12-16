#!/usr/bin/env bash
set -euo pipefail
for f in index.html login.html app.html assets/js/config.js assets/js/auth.js assets/js/app.js supabase/migrations/20261211000100_boutiqmanager_core.sql; do test -s "$f" || { echo "Missing: $f"; exit 1; }; done
node --check api/health.js
node --check api/chariow/store.js
node --check api/shopify/start.js
node --check api/shopify/callback.js
node --check api/ebooks/export.js
node --check api/admin/health.js
echo 'Smoke checks passed (file presence + server JS syntax).'
