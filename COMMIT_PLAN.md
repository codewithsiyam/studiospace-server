# Commit sequence (server)

`make-commits.sh` runs exactly this sequence (this file is generated from it, so the two always agree).
It needs your git identity (`git config user.name` / `user.email`). The history is a logical grouping of the finished code by layer, not a record of when each file was written; every commit gets the real date on which it is created.
Intermediate commits may not build on their own because files import each other; the final one does.

```bash
git init -b main
git add package.json package-lock.json tsconfig.json vitest.config.ts .gitignore .env.example src/config/env.ts src/config/logger.ts
git commit -m "chore: initialize Express TypeScript API"

git add src/config/database.ts src/config/cors.ts src/constants.ts src/utils src/types
git commit -m "feat: configure MongoDB connection and shared utilities"

git add src/auth src/middlewares/authenticate.ts
git commit -m "feat: integrate Better Auth with Google login and JWT session cookie cache"

git add src/middlewares/validate-request.ts src/middlewares/error-handler.ts src/middlewares/not-found.ts src/middlewares/rate-limit.ts
git commit -m "feat: add request validation, error handling and rate limiting"

git add src/modules/studios src/modules/wishlist/wishlist.model.ts src/modules/wishlist/wishlist.repository.ts
git commit -m "feat: implement studio CRUD API with server-side ownership checks"

git add src/modules/bookings
git commit -m "feat: implement booking workflow with overlap validation and host confirmation"

git add src/config/upload.ts src/modules/uploads
git commit -m "feat: add image upload endpoint backed by imgbb"

git add src/modules/reviews src/modules/wishlist src/modules/dashboard src/modules/newsletter
git commit -m "feat: add reviews, wishlist, newsletter and host dashboard summary"

git add src/app.ts src/server.ts src/scripts/create-indexes.ts
git commit -m "feat: wire Express app, health check and MongoDB indexes"

git add src/scripts/seed.ts
git commit -m "feat: add seed script with demo accounts and listings"

git add src/tests src/scripts/e2e-check.ts
git commit -m "test: verify API security, validation and booking rules"

git add -A   # everything not yet committed goes into the last commit
git add README.md docs COMMIT_PLAN.md make-commits.sh
git commit -m "docs: add README, acceptance matrix, deployment guide and commit helper"

git remote add origin https://github.com/codewithsiyam/studiospace-server.git
git push -u origin main
```

That is 12 commits. Only report commits that actually exist in your repository.
