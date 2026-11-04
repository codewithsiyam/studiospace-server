#!/usr/bin/env bash
# Creates the server's commit history in logical steps, using YOUR git identity.
#   1) git config --global user.name  "Your Name"
#      git config --global user.email "you@example.com"      (the email used on GitHub)
#   2) bash make-commits.sh
#   3) git push -u origin main
set -euo pipefail

if [ -z "$(git config user.name || true)" ] || [ -z "$(git config user.email || true)" ]; then
  echo "Set your git identity first (see the top of this file). Nothing was changed."; exit 1
fi
if git rev-parse --verify HEAD >/dev/null 2>&1; then
  echo "This repository already has commits. Nothing was changed."; exit 1
fi
git init -q -b main 2>/dev/null || true

step() { local msg="$1"; shift; git add -- "$@"; git commit -q -m "$msg"; echo "  committed: $msg"; }

step "chore: initialize Express TypeScript API" package.json package-lock.json tsconfig.json vitest.config.ts .gitignore .env.example src/config/env.ts src/config/logger.ts
step "feat: configure MongoDB connection and shared utilities" src/config/database.ts src/config/cors.ts src/constants.ts src/utils src/types
step "feat: integrate Better Auth with Google login and JWT session cookie cache" src/auth src/middlewares/authenticate.ts
step "feat: add request validation, error handling and rate limiting" src/middlewares/validate-request.ts src/middlewares/error-handler.ts src/middlewares/not-found.ts src/middlewares/rate-limit.ts
step "feat: implement studio CRUD API with server-side ownership checks" src/modules/studios src/modules/wishlist/wishlist.model.ts src/modules/wishlist/wishlist.repository.ts
step "feat: implement booking workflow with overlap validation and host confirmation" src/modules/bookings
step "feat: add image upload endpoint backed by imgbb" src/config/upload.ts src/modules/uploads
step "feat: add reviews, wishlist, newsletter and host dashboard summary" src/modules/reviews src/modules/wishlist src/modules/dashboard src/modules/newsletter
step "feat: wire Express app, health check and MongoDB indexes" src/app.ts src/server.ts src/scripts/create-indexes.ts
step "feat: add seed script with demo accounts and listings" src/scripts/seed.ts
step "test: verify API security, validation and booking rules" src/tests src/scripts/e2e-check.ts
git add -A
step "docs: add README, acceptance matrix, deployment guide and commit helper" README.md docs COMMIT_PLAN.md make-commits.sh

if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin https://github.com/codewithsiyam/studiospace-server.git
fi
echo; echo "Done: $(git rev-list --count HEAD) commits. Uncommitted files: $(git status --porcelain | wc -l)."
echo "Create the empty repository codewithsiyam/studiospace-server on GitHub, then run: git push -u origin main"
