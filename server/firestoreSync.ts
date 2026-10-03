import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { 
  getFirestore, 
  type Firestore, 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  deleteDoc, 
  writeBatch 
} from 'firebase/firestore';

interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
}

let firestoreInstance: Firestore | null = null;
let firebaseAppInstance: FirebaseApp | null = null;
let isConnected = false;
let lastSyncTimestamp: string | null = null;
let syncError: string | null = null;
let cachedConfig: FirebaseAppletConfig | null = null;

// Circuit-breaker for Firestore free-tier daily write quota
let quotaExceeded = false;
let quotaExceededUntil = 0;

export function isQuotaExceeded(): boolean {
  if (quotaExceeded) {
    if (Date.now() < quotaExceededUntil) {
      return true;
    }
    quotaExceeded = false;
  }
  return false;
}

function handleFirestoreError(err: any, context: string) {
  const msg = err?.message || String(err);
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Quota limit exceeded') || msg.includes('resource-exhausted') || msg.includes('Code: 8')) {
    quotaExceeded = true;
    quotaExceededUntil = Date.now() + 15 * 60 * 1000; // Pause cloud write sync for 15 minutes
    syncError = 'Firestore free daily write quota reached (RESOURCE_EXHAUSTED). Cloud write sync temporarily paused for 15 mins. Local app operations remain 100% active.';
    console.warn(`[FirestoreSync] ${syncError}`);
    return;
  }
  syncError = msg;
  console.error(`[FirestoreSync] Error in ${context}:`, msg);
}

// Read config from firebase-applet-config.json
function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) {
      console.warn('[FirestoreSync] firebase-applet-config.json not found in root.');
      return null;
    }
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed;
  } catch (err: any) {
    console.error('[FirestoreSync] Failed to read firebase-applet-config.json:', err.message);
    return null;
  }
}

// Get or initialize Firestore
export function getFirestoreDb(): Firestore | null {
  if (firestoreInstance) return firestoreInstance;

  const config = loadFirebaseConfig();
  if (!config || !config.apiKey || !config.projectId) {
    console.warn('[FirestoreSync] Missing Firebase configuration parameters.');
    return null;
  }

  cachedConfig = config;

  try {
    if (!getApps().length) {
      firebaseAppInstance = initializeApp({
        apiKey: config.apiKey,
        authDomain: config.authDomain,
        projectId: config.projectId,
        storageBucket: config.storageBucket,
        messagingSenderId: config.messagingSenderId,
        appId: config.appId
      });
    } else {
      firebaseAppInstance = getApp();
    }

    if (config.firestoreDatabaseId && config.firestoreDatabaseId !== '(default)') {
      firestoreInstance = getFirestore(firebaseAppInstance, config.firestoreDatabaseId);
    } else {
      firestoreInstance = getFirestore(firebaseAppInstance);
    }

    isConnected = true;
    console.log(`[FirestoreSync] Connected to Firestore database: ${config.firestoreDatabaseId || '(default)'} (Project: ${config.projectId})`);
    return firestoreInstance;
  } catch (err: any) {
    isConnected = false;
    syncError = err.message;
    console.error('[FirestoreSync] Failed to initialize Firestore client:', err.message);
    return null;
  }
}

// Fetch all documents in a collection as an array
async function fetchCollectionDocs<T = any>(db: Firestore, collectionName: string): Promise<T[]> {
  try {
    const colRef = collection(db, collectionName);
    const snap = await getDocs(colRef);
    const list: T[] = [];
    snap.forEach(docSnap => {
      list.push(docSnap.data() as T);
    });
    return list;
  } catch (err: any) {
    console.error(`[FirestoreSync] Error fetching collection "${collectionName}":`, err.message);
    return [];
  }
}

// Sanitize data payload before saving to Firestore to strictly enforce the 1MB document size limit
// Sanitize data payload before saving to Firestore to strictly enforce the 1MB document size limit
function sanitizeDataForFirestore(data: any): any {
  if (!data) return data;
  const uploadsDir = path.join(process.cwd(), 'data', 'uploads');

  function traverseAndClean(obj: any, depth = 0): any {
    if (depth > 8 || !obj) return obj;
    if (Array.isArray(obj)) {
      return obj.map(item => traverseAndClean(item, depth + 1));
    }
    if (typeof obj === 'object') {
      const result: Record<string, any> = {};
      for (const [key, val] of Object.entries(obj)) {
        if (typeof val === 'string') {
          // 1. Offload ANY large data URI (> 5KB) to disk file
          if (val.startsWith('data:') && val.includes(';base64,') && val.length > 5000) {
            try {
              if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
              const commaIdx = val.indexOf(',');
              const metaPart = val.substring(0, commaIdx);
              const base64Data = val.substring(commaIdx + 1).trim();
              
              let ext = 'bin';
              if (metaPart.includes('image/png')) ext = 'png';
              else if (metaPart.includes('image/webp')) ext = 'webp';
              else if (metaPart.includes('image/svg')) ext = 'svg';
              else if (metaPart.includes('image/jpeg') || metaPart.includes('image/jpg')) ext = 'jpg';
              else if (metaPart.includes('application/pdf')) ext = 'pdf';
              else if (metaPart.includes('image/gif')) ext = 'gif';

              const buf = Buffer.from(base64Data, 'base64');
              const fileName = `fs_${key}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;
              fs.writeFileSync(path.join(uploadsDir, fileName), buf);
              result[key] = `/uploads/${fileName}`;
              console.log(`[FirestoreSync] Offloaded large data URL field "${key}" to /uploads/${fileName} (${buf.length} bytes)`);
              continue;
            } catch (e: any) {
              console.warn('[FirestoreSync] Failed auto-saving data URI field to disk:', e?.message);
            }
          }

          // 2. Offload raw base64 string without data prefix if oversized (> 50KB)
          if (val.length > 50000 && /^[A-Za-z0-9+/=]+$/.test(val.slice(0, 100))) {
            try {
              if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
              const buf = Buffer.from(val, 'base64');
              const fileName = `fs_raw_${key}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.bin`;
              fs.writeFileSync(path.join(uploadsDir, fileName), buf);
              result[key] = `/uploads/${fileName}`;
              console.log(`[FirestoreSync] Offloaded large raw base64 field "${key}" to /uploads/${fileName} (${buf.length} bytes)`);
              continue;
            } catch (e: any) {
              console.warn('[FirestoreSync] Failed offloading raw base64 string:', e?.message);
            }
          }

          // 3. Truncate any oversized string > 100KB to protect Firestore 1MB document limit
          if (val.length > 100000) {
            console.warn(`[FirestoreSync] Truncating oversized string field "${key}" (${val.length} bytes) to protect Firestore document size limit.`);
            result[key] = val.substring(0, 5000);
            continue;
          }

          result[key] = val;
        } else {
          result[key] = traverseAndClean(val, depth + 1);
        }
      }
      return result;
    }
    return obj;
  }

  let cleaned = traverseAndClean(JSON.parse(JSON.stringify(data)));

  // 4. Final safety guard: Check total document size against Firestore 1MB limit (1,048,576 bytes)
  try {
    const size = Buffer.byteLength(JSON.stringify(cleaned), 'utf8');
    if (size > 900000) {
      console.warn(`[FirestoreSync] Document payload is ${size} bytes (close to 1MB limit). Pruning non-critical fields...`);
      // If object, remove long string fields or large arrays to stay safely below 900KB
      if (typeof cleaned === 'object' && cleaned !== null && !Array.isArray(cleaned)) {
        for (const [k, v] of Object.entries(cleaned)) {
          if (typeof v === 'string' && v.length > 10000) {
            cleaned[k] = v.substring(0, 2000);
          } else if (Array.isArray(v) && v.length > 100) {
            cleaned[k] = v.slice(0, 50);
          }
        }
      }
    }
  } catch (e) {
    // ignore
  }

  return cleaned;
}

// Save single document to collection
export async function syncDocToFirestore(collectionName: string, docId: string, data: any): Promise<boolean> {
  const db = getFirestoreDb();
  if (!db) return false;

  try {
    const docRef = doc(db, collectionName, String(docId));
    // Remove undefined values and offload oversized base64 to disk
    const cleaned = sanitizeDataForFirestore(data);
    await setDoc(docRef, cleaned, { merge: true });
    lastSyncTimestamp = new Date().toISOString();
    return true;
  } catch (err: any) {
    console.error(`[FirestoreSync] Error writing to ${collectionName}/${docId}:`, err.message);
    syncError = err.message;
    return false;
  }
}

// Delete single document from collection
export async function deleteDocFromFirestore(collectionName: string, docId: string): Promise<boolean> {
  const db = getFirestoreDb();
  if (!db) return false;

  try {
    const docRef = doc(db, collectionName, String(docId));
    await deleteDoc(docRef);
    lastSyncTimestamp = new Date().toISOString();
    return true;
  } catch (err: any) {
    console.error(`[FirestoreSync] Error deleting ${collectionName}/${docId}:`, err.message);
    return false;
  }
}

// Batch sync array of items into collection
export async function batchSyncCollection(collectionName: string, items: any[], idKey = 'id'): Promise<number> {
  const db = getFirestoreDb();
  if (!db || !items || !items.length) return 0;

  try {
    // Firestore batch limit is 500 operations
    const CHUNK_SIZE = 400;
    let written = 0;

    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const chunk = items.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);

      for (const item of chunk) {
        const id = item[idKey] || item.memberId || item.code || `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const docRef = doc(db, collectionName, String(id));
        const cleaned = sanitizeDataForFirestore(item);
        batch.set(docRef, cleaned, { merge: true });
      }

      try {
        await batch.commit();
        written += chunk.length;
      } catch (batchErr: any) {
        console.warn(`[FirestoreSync] Batch commit error on "${collectionName}", retrying items individually:`, batchErr.message);
        // Fallback to item-by-item write
        for (const item of chunk) {
          const id = item[idKey] || item.memberId || item.code || `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          try {
            const docRef = doc(db, collectionName, String(id));
            const cleaned = sanitizeDataForFirestore(item);
            await setDoc(docRef, cleaned, { merge: true });
            written++;
          } catch (singleErr: any) {
            console.error(`[FirestoreSync] Error saving item ${id} to ${collectionName}:`, singleErr.message);
          }
        }
      }
    }

    lastSyncTimestamp = new Date().toISOString();
    return written;
  } catch (err: any) {
    console.error(`[FirestoreSync] Batch sync error on "${collectionName}":`, err.message);
    syncError = err.message;
    return 0;
  }
}

// Pull all data from Firestore into unified database object
export async function pullDatabaseFromFirestore(): Promise<any | null> {
  const db = getFirestoreDb();
  if (!db) return null;

  try {
    console.log('[FirestoreSync] Pulling latest database records from Firestore...');
    
    // Check settings first
    const settingsDoc = await getDoc(doc(db, 'settings', 'global'));
    const remoteSettings = settingsDoc.exists() ? settingsDoc.data() : null;

    // Check products
    const remoteProducts = await fetchCollectionDocs(db, 'products');

    // If products collection is completely empty, return null so we can seed initial data
    if (!remoteProducts.length && !remoteSettings) {
      console.log('[FirestoreSync] Cloud database is empty. Ready for initial seeding.');
      return null;
    }

    // Fetch other collections
    const [
      remoteCategories,
      remoteCustomers,
      remoteMembers,
      remoteSalesReps,
      remoteEnquiries,
      remoteOrders,
      remoteQuotations,
      remoteNotifications
    ] = await Promise.all([
      fetchCollectionDocs(db, 'categories'),
      fetchCollectionDocs(db, 'customers'),
      fetchCollectionDocs(db, 'members'),
      fetchCollectionDocs(db, 'salesReps'),
      fetchCollectionDocs(db, 'enquiries'),
      fetchCollectionDocs(db, 'orders'),
      fetchCollectionDocs(db, 'quotations'),
      fetchCollectionDocs(db, 'notifications')
    ]);

    // Check system admin doc
    const adminDoc = await getDoc(doc(db, 'system', 'admin'));
    const remoteAdmin = adminDoc.exists() ? adminDoc.data() : null;

    lastSyncTimestamp = new Date().toISOString();
    syncError = null;

    console.log(`[FirestoreSync] Successfully fetched from cloud: ${remoteProducts.length} products, ${remoteCategories.length} categories, ${remoteOrders.length} orders.`);

    return {
      products: remoteProducts,
      categories: remoteCategories,
      settings: remoteSettings,
      customers: remoteCustomers,
      members: remoteMembers,
      salesReps: remoteSalesReps,
      enquiries: remoteEnquiries,
      orders: remoteOrders,
      quotations: remoteQuotations,
      notifications: remoteNotifications,
      admin: remoteAdmin
    };
  } catch (err: any) {
    console.error('[FirestoreSync] Error pulling database from Firestore:', err.message);
    syncError = err.message;
    return null;
  }
}

// Seed or Push full database to Firestore
export async function pushDatabaseToFirestore(fullDb: any): Promise<boolean> {
  const db = getFirestoreDb();
  if (!db || !fullDb) return false;

  try {
    console.log('[FirestoreSync] Pushing database to Firestore cloud...');

    // 1. Settings
    if (fullDb.settings) {
      await syncDocToFirestore('settings', 'global', fullDb.settings);
    }

    // 2. Admin Credentials & System info
    if (fullDb.admin) {
      await syncDocToFirestore('system', 'admin', fullDb.admin);
    }

    // 3. Products
    if (Array.isArray(fullDb.products) && fullDb.products.length > 0) {
      await batchSyncCollection('products', fullDb.products, 'id');
    }

    // 4. Categories
    if (Array.isArray(fullDb.categories) && fullDb.categories.length > 0) {
      await batchSyncCollection('categories', fullDb.categories, 'id');
    }

    // 5. Customers
    if (Array.isArray(fullDb.customers) && fullDb.customers.length > 0) {
      await batchSyncCollection('customers', fullDb.customers, 'id');
    }

    // 6. Members
    if (Array.isArray(fullDb.members) && fullDb.members.length > 0) {
      await batchSyncCollection('members', fullDb.members, 'id');
    }

    // 7. Sales Representatives
    if (Array.isArray(fullDb.salesReps) && fullDb.salesReps.length > 0) {
      await batchSyncCollection('salesReps', fullDb.salesReps, 'id');
    }

    // 8. Orders
    if (Array.isArray(fullDb.orders) && fullDb.orders.length > 0) {
      await batchSyncCollection('orders', fullDb.orders, 'id');
    }

    // 9. Enquiries
    if (Array.isArray(fullDb.enquiries) && fullDb.enquiries.length > 0) {
      await batchSyncCollection('enquiries', fullDb.enquiries, 'id');
    }

    // 10. Quotations
    if (Array.isArray(fullDb.quotations) && fullDb.quotations.length > 0) {
      await batchSyncCollection('quotations', fullDb.quotations, 'id');
    }

    // 11. Notifications
    if (Array.isArray(fullDb.notifications) && fullDb.notifications.length > 0) {
      await batchSyncCollection('notifications', fullDb.notifications, 'id');
    }

    lastSyncTimestamp = new Date().toISOString();
    syncError = null;
    console.log('[FirestoreSync] Cloud push completed successfully.');
    return true;
  } catch (err: any) {
    console.error('[FirestoreSync] Error pushing database to Firestore:', err.message);
    syncError = err.message;
    return false;
  }
}

// Background asynchronous queue to debounce frequent saves
let syncTimeout: NodeJS.Timeout | null = null;
let pendingDbToSync: any = null;

export function scheduleFirestoreSync(db: any, delayMs = 1500) {
  pendingDbToSync = db;
  if (syncTimeout) {
    clearTimeout(syncTimeout);
  }
  syncTimeout = setTimeout(async () => {
    if (pendingDbToSync) {
      const dataToPush = pendingDbToSync;
      pendingDbToSync = null;
      syncTimeout = null;
      await pushDatabaseToFirestore(dataToPush);
    }
  }, delayMs);
}

// Get diagnostic status for admin panel & health check
export async function getFirestoreSyncStatus(): Promise<{
  connected: boolean;
  databaseId: string;
  projectId: string;
  lastSyncTimestamp: string | null;
  error: string | null;
  counts?: Record<string, number>;
}> {
  const db = getFirestoreDb();
  const config = cachedConfig || loadFirebaseConfig();

  if (!db || !config) {
    return {
      connected: false,
      databaseId: config?.firestoreDatabaseId || 'not configured',
      projectId: config?.projectId || 'not configured',
      lastSyncTimestamp,
      error: syncError || 'Firestore client not initialized'
    };
  }

  try {
    const productsSnap = await getDocs(collection(db, 'products'));
    const categoriesSnap = await getDocs(collection(db, 'categories'));
    const ordersSnap = await getDocs(collection(db, 'orders'));

    return {
      connected: true,
      databaseId: config.firestoreDatabaseId,
      projectId: config.projectId,
      lastSyncTimestamp: lastSyncTimestamp || new Date().toISOString(),
      error: null,
      counts: {
        products: productsSnap.size,
        categories: categoriesSnap.size,
        orders: ordersSnap.size
      }
    };
  } catch (err: any) {
    return {
      connected: false,
      databaseId: config.firestoreDatabaseId,
      projectId: config.projectId,
      lastSyncTimestamp,
      error: err.message
    };
  }
}
