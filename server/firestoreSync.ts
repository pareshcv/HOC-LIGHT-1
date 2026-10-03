// Firestore integration removed by user request (running standalone without cloud database integration)

export function isQuotaExceeded(): boolean {
  return false;
}

export function getFirestoreDb(): any {
  return null;
}

export async function syncDocToFirestore(collectionName: string, docId: string, data: any): Promise<boolean> {
  return true;
}

export async function deleteDocFromFirestore(collectionName: string, docId: string): Promise<boolean> {
  return true;
}

export async function batchSyncCollection(collectionName: string, items: any[], idKey = 'id'): Promise<number> {
  return items.length;
}

export async function pullDatabaseFromFirestore(): Promise<any | null> {
  return null;
}

export async function pushDatabaseToFirestore(fullDb: any): Promise<boolean> {
  return true;
}

export function scheduleFirestoreSync(db: any, delayMs = 1500) {
  // No-op
}

export async function getFirestoreSyncStatus(): Promise<{
  connected: boolean;
  databaseId: string;
  projectId: string;
  lastSyncTimestamp: string | null;
  error: string | null;
  counts?: Record<string, number>;
}> {
  return {
    connected: false,
    databaseId: 'standalone-local',
    projectId: 'standalone-local',
    lastSyncTimestamp: null,
    error: 'Firestore integration disabled by user request'
  };
}
