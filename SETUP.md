# Setup and Testing Guide

## Quick Start

### 1. Install Dependencies
```bash
cd functions
npm install
```

### 2. Build the Project
```bash
npm run build
```

### 3. Run Unit Tests (No Emulator Required)
The scoring tests can run without the Firestore emulator:
```bash
npm test -- score.sparse.test.ts score.dense.test.ts score.timezone.test.ts score.weirdTimestamps.test.ts
```

### 4. Run Integration Tests (Requires Emulator)
For the ingest tests, you need the Firestore emulator running:

**Terminal 1 - Start Emulator:**
```bash
firebase emulators:start --only firestore
```

**Terminal 2 - Run Tests:**
```bash
cd functions
npm test -- ingest.retry.test.ts ingest.outOfOrder.test.ts ingest.partialUpdate.test.ts
```

## Git Commits

The project should be committed in 5 stages:

```bash
# Commit 1: Initial setup
git add .gitignore firebase.json functions/package.json functions/tsconfig.json functions/jest.config.js functions/test/setup.ts
git commit -m "chore: initialize firebase functions and test setup"

# Commit 2: Models and types
git add functions/src/models/ functions/src/utils/
git commit -m "feat: firestore models and types"

# Commit 3: Ingest implementation
git add functions/src/ingest/
git commit -m "feat: idempotent ingest with out-of-order safe aggregation"

# Commit 4: Scoring implementation
git add functions/src/consistency/ functions/src/index.ts
git commit -m "feat: consistency score and efficient queries"

# Commit 5: Tests and documentation
git add functions/test/ SETUP.md
git commit -m "test: ingest and scoring edge cases"
```

## Troubleshooting

### Firestore Emulator Connection Issues
If tests timeout, ensure:
1. Firestore emulator is running on port 8080
2. Environment variable is set: `FIRESTORE_EMULATOR_HOST=localhost:8080`
3. No other process is using port 8080

### TypeScript Compilation Errors
Run `npm run build` to see detailed errors.

### Test Failures
- Unit tests (scoring): Should pass without emulator
- Integration tests (ingest): Require emulator running

