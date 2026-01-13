import * as admin from 'firebase-admin';

// Initialize Firebase Admin for testing
if (!admin.apps.length) {
  admin.initializeApp({
    projectId: 'test-project',
  });
}

// Use Firestore emulator
process.env.FIRESTORE_EMULATOR_HOST = 'localhost:8080';
process.env.GCLOUD_PROJECT = 'test-project';

// Clean up after all tests
afterAll(async () => {
  await admin.app().delete();
});

