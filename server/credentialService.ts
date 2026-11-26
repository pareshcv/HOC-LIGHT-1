import crypto from 'crypto';

/**
 * HOC-LIGHT-1 Canonical Credential & Authentication Service
 * 
 * - Versioned salted hashing (scrypt$v1$salt$hash)
 * - Authenticated AES-256-GCM encryption for authorized admin password reveal
 * - Single source of truth for canonical identity resolution & synchronization
 * - Atomic credential versioning and stale credential prevention
 */

// 32-byte key derived for AES-256-GCM authenticated encryption
const MASTER_KEY_SECRET = String(process.env.CREDENTIAL_ENCRYPTION_KEY || '').trim();
const ENCRYPTION_KEY = MASTER_KEY_SECRET ? crypto.createHash('sha256').update(MASTER_KEY_SECRET).digest() : null;

/**
 * Generate a cryptographically secure, versioned, salted scrypt hash.
 * Format: scrypt$v1$<saltHex>$<derivedKeyHex>
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$v1$${salt}$${derivedKey}`;
}

/**
 * Verify a plain text password against a stored password hash.
 * Supports current scrypt$v1$... and legacy sha256 for backward-compatible migration only.
 * NEVER accepts plaintexts, defaults (admin123, rep123, member123), or raw hashes.
 */
export function verifyPassword(password: string, storedHash: string | undefined | null): boolean {
  if (!password || !storedHash || typeof storedHash !== 'string') return false;
  const cleanStored = storedHash.trim();
  if (!cleanStored) return false;

  // 1. Current versioned scrypt check
  if (cleanStored.startsWith('scrypt$v1$')) {
    const parts = cleanStored.split('$');
    if (parts.length !== 4) return false;
    const salt = parts[2];
    const expectedHex = parts[3];
    try {
      const expectedBuffer = Buffer.from(expectedHex, 'hex');
      const actualBuffer = crypto.scryptSync(password, salt, expectedBuffer.length);
      return expectedBuffer.length === actualBuffer.length && crypto.timingSafeEqual(expectedBuffer, actualBuffer);
    } catch {
      return false;
    }
  }

  // 2. Legacy hash verification (for zero-downtime credential upgrading)
  try {
    const legacySalted = crypto.createHash('sha256').update(password + '_hoc_secure_salt_2026').digest('hex');
    const b1 = Buffer.from(legacySalted, 'hex');
    const b2 = Buffer.from(cleanStored.padEnd(64, '0').slice(0, 64), 'hex');
    if (b1.length === b2.length && crypto.timingSafeEqual(b1, b2) && legacySalted === cleanStored) {
      return true;
    }
  } catch {
    // Ignore invalid hex
  }

  // Check raw sha256 (64 hex characters)
  if (cleanStored.length === 64 && /^[0-9a-f]{64}$/i.test(cleanStored)) {
    const rawSha256 = crypto.createHash('sha256').update(password).digest('hex');
    if (rawSha256.toLowerCase() === cleanStored.toLowerCase()) {
      return true;
    }
  }

  return false;
}

/** Check if stored hash needs upgrading to scrypt$v1$ */
export function needsRehash(storedHash: string | undefined | null): boolean {
  return typeof storedHash !== 'string' || !storedHash.startsWith('scrypt$v1$');
}

/**
 * Encrypt a password using AES-256-GCM for authorized admin password reveal.
 * Format: aes256gcm$<ivHex>$<tagHex>$<ciphertextHex>
 */
export function encryptPasswordForReveal(password: string): string {
  if (!ENCRYPTION_KEY) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `aes256gcm$${iv.toString('hex')}$${tag.toString('hex')}$${encrypted.toString('hex')}`;
}

/**
 * Decrypt a password using AES-256-GCM. Returns null if corrupted or unrecoverable.
 */
export function decryptPasswordForReveal(encryptedString: string | undefined | null): string | null {
  if (!ENCRYPTION_KEY || !encryptedString || typeof encryptedString !== 'string') return null;
  const parts = encryptedString.split('$');
  if (parts.length !== 4 || parts[0] !== 'aes256gcm') return null;

  try {
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const ciphertext = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

/** Normalize 10-digit mobile number, rejecting invalid or empty digits */
export function normalizeMobileDigits(mobile: string | undefined | null): string {
  if (!mobile) return '';
  const digits = String(mobile).replace(/[^0-9]/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
}

export interface StablyLinkedRecords {
  adminRecord?: any;
  memberRecord?: any;
  salesRepRecord?: any;
  customerRecord?: any;
}

/**
 * Find all stably linked records for an account across db.members, db.salesReps, db.admin, db.customers.
 * Avoids false merging by strictly verifying identifier uniqueness and 10-digit mobile.
 */
export function resolveLinkedRecords(db: any, target: {
  role?: string;
  id?: string;
  memberId?: string;
  mobile?: string;
  email?: string;
}): StablyLinkedRecords {
  const result: StablyLinkedRecords = {};
  const cleanId = String(target.id || '').trim();
  const cleanMemberId = String(target.memberId || '').trim().toLowerCase();
  const cleanMobile = normalizeMobileDigits(target.mobile);
  const cleanEmail = String(target.email || '').trim().toLowerCase();
  const roleUpper = String(target.role || '').toUpperCase();

  const isMainAdmin = (
    roleUpper === 'MAIN_ADMIN' ||
    cleanId === 'admin' ||
    cleanId === 'member-admin-1' ||
    cleanMemberId === 'admin'
  );

  if (isMainAdmin) {
    if (db.admin) result.adminRecord = db.admin;
    const mainAdminMember = (db.members || []).find((m: any) =>
      m.role === 'MAIN_ADMIN' ||
      m.memberId === 'admin' ||
      m.id === 'admin' ||
      m.id === 'member-admin-1'
    );
    if (mainAdminMember) result.memberRecord = mainAdminMember;
    return result;
  }

  // 1. If target has an explicit structural ID or memberId/employeeId, resolve by stable identifiers first
  if (cleanId || cleanMemberId) {
    // Check members by ID
    let foundMember = (db.members || []).find((m: any) => {
      if (cleanId && (m.id === cleanId || m.id === `member-${cleanId}`)) return true;
      if (cleanMemberId && String(m.memberId || '').trim().toLowerCase() === cleanMemberId) return true;
      return false;
    });

    // Check sales reps by ID
    let foundRep = (db.salesReps || []).find((r: any) => {
      if (cleanId && (r.id === cleanId || r.id === cleanId.replace(/^member-/, ''))) return true;
      if (cleanMemberId && String(r.employeeId || '').trim().toLowerCase() === cleanMemberId) return true;
      return false;
    });

    // Check customers by ID
    let foundCustomer = (db.customers || []).find((c: any) => {
      if (cleanId && c.id === cleanId) return true;
      if (cleanMemberId && String(c.username || '').trim().toLowerCase() === cleanMemberId) return true;
      return false;
    });

    if (foundRep) {
      result.salesRepRecord = foundRep;
      // Stably link member ONLY by ID / employeeId, never by contact details
      if (!foundMember && Array.isArray(db.members)) {
        foundMember = db.members.find((m: any) =>
          m.id === `member-${foundRep.id}` ||
          m.id === foundRep.id ||
          (m.memberId && foundRep.employeeId && String(m.memberId).trim().toLowerCase() === String(foundRep.employeeId).trim().toLowerCase())
        );
      }
    }

    if (foundMember) {
      result.memberRecord = foundMember;
      // Stably link sales rep ONLY by ID / employeeId, never by contact details
      if (!result.salesRepRecord && Array.isArray(db.salesReps)) {
        result.salesRepRecord = db.salesReps.find((r: any) =>
          r.id === foundMember.id ||
          r.id === String(foundMember.id).replace(/^member-/, '') ||
          (r.employeeId && foundMember.memberId && String(r.employeeId).trim().toLowerCase() === String(foundMember.memberId).trim().toLowerCase())
        );
      }
    }

    if (foundCustomer && !result.memberRecord && !result.salesRepRecord) {
      result.customerRecord = foundCustomer;
    }

    if (result.memberRecord || result.salesRepRecord || result.customerRecord) {
      return result;
    }
  }

  // 2. Fallback lookup ONLY when no ID was provided (e.g. login with mobile or email).
  // Strictly resolve a single primary identity without cross-merging unrelated accounts.
  let primaryRecord: any = null;
  let primaryType: 'salesRep' | 'member' | 'customer' | null = null;

  if (cleanMobile.length === 10 || (cleanEmail && cleanEmail.includes('@'))) {
    // Check sales reps
    const repMatch = (db.salesReps || []).find((r: any) => {
      if (cleanMobile.length === 10 && normalizeMobileDigits(r.mobile) === cleanMobile) return true;
      if (cleanEmail && String(r.email || '').trim().toLowerCase() === cleanEmail) return true;
      return false;
    });

    if (repMatch) {
      primaryRecord = repMatch;
      primaryType = 'salesRep';
    } else {
      // Check members
      const memberMatch = (db.members || []).find((m: any) => {
        if (cleanMobile.length === 10 && normalizeMobileDigits(m.mobile) === cleanMobile) return true;
        if (cleanEmail && String(m.email || '').trim().toLowerCase() === cleanEmail) return true;
        return false;
      });

      if (memberMatch) {
        primaryRecord = memberMatch;
        primaryType = 'member';
      } else {
        // Check customers
        const customerMatch = (db.customers || []).find((c: any) => {
          if (cleanMobile.length === 10 && normalizeMobileDigits(c.mobile) === cleanMobile) return true;
          if (cleanEmail && String(c.email || '').trim().toLowerCase() === cleanEmail) return true;
          return false;
        });

        if (customerMatch) {
          primaryRecord = customerMatch;
          primaryType = 'customer';
        }
      }
    }
  }

  if (primaryType === 'salesRep' && primaryRecord) {
    result.salesRepRecord = primaryRecord;
    // Link member strictly by stable ID / employeeId
    result.memberRecord = (db.members || []).find((m: any) =>
      m.id === `member-${primaryRecord.id}` ||
      m.id === primaryRecord.id ||
      (m.memberId && primaryRecord.employeeId && String(m.memberId).trim().toLowerCase() === String(primaryRecord.employeeId).trim().toLowerCase())
    );
  } else if (primaryType === 'member' && primaryRecord) {
    result.memberRecord = primaryRecord;
    // Link sales rep strictly by stable ID / employeeId
    result.salesRepRecord = (db.salesReps || []).find((r: any) =>
      r.id === primaryRecord.id ||
      r.id === String(primaryRecord.id).replace(/^member-/, '') ||
      (r.employeeId && primaryRecord.memberId && String(r.employeeId).trim().toLowerCase() === String(primaryRecord.memberId).trim().toLowerCase())
    );
  } else if (primaryType === 'customer' && primaryRecord) {
    result.customerRecord = primaryRecord;
  }

  return result;
}

/**
 * Atomically update and version password credentials across all linked records.
 * Strips obsolete fields (plainPassword, password) and stores versioned hash & encrypted password.
 */
export function applyCredentialUpdate(db: any, target: {
  role?: string;
  id?: string;
  memberId?: string;
  mobile?: string;
  email?: string;
  newPassword: string;
}): { success: boolean; version: number; updatedAt: string } {
  const roleUpper = String(target.role || '').toUpperCase();
  const isMainAdminTarget = (
    roleUpper === 'MAIN_ADMIN' ||
    target.id === 'admin' ||
    target.id === 'member-admin-1' ||
    target.memberId === 'admin'
  );

  const linked = resolveLinkedRecords(db, target);
  const newHash = hashPassword(target.newPassword);
  const encryptedPassword = encryptPasswordForReveal(target.newPassword);
  const now = new Date().toISOString();

  let records: any[] = [];
  if (isMainAdminTarget) {
    records = [linked.adminRecord, linked.memberRecord].filter(Boolean);
    if (records.length === 0) {
      if (!db.admin) db.admin = {};
      records.push(db.admin);
    }
  } else {
    // STRICT ISOLATION: Exclude adminRecord and any record with MAIN_ADMIN role or admin ID
    records = [linked.memberRecord, linked.salesRepRecord, linked.customerRecord].filter(Boolean);
    records = records.filter(r =>
      r !== db.admin &&
      String(r?.role || '').toUpperCase() !== 'MAIN_ADMIN' &&
      r?.id !== 'admin' &&
      r?.id !== 'member-admin-1' &&
      String(r?.memberId || '').trim().toLowerCase() !== 'admin'
    );
  }

  let maxVersion = 0;
  for (const rec of records) {
    const nextVer = (Number(rec.passwordVersion) || 0) + 1;
    if (nextVer > maxVersion) maxVersion = nextVer;
  }
  const assignedVersion = maxVersion > 0 ? maxVersion : 1;

  for (const rec of records) {
    rec.passwordHash = newHash;
    rec.encryptedPassword = encryptedPassword;
    rec.passwordVersion = assignedVersion;
    rec.passwordUpdatedAt = now;
    // Strip obsolete fields so no plaintext is stored or checked
    delete rec.plainPassword;
    delete rec.password;
  }

  return { success: true, version: assignedVersion, updatedAt: now };
}

/**
 * Find the single authoritative record among linked accounts based on highest passwordVersion and updatedAt.
 */
export function getAuthoritativeRecord(linked: StablyLinkedRecords): any {
  const records = [linked.adminRecord, linked.memberRecord, linked.salesRepRecord, linked.customerRecord].filter(Boolean);
  if (records.length === 0) return null;
  if (records.length === 1) return records[0];

  let best = records[0];
  let bestVersion = Number(best.passwordVersion) || 0;
  let bestTime = best.passwordUpdatedAt ? new Date(best.passwordUpdatedAt).getTime() : 0;

  for (let i = 1; i < records.length; i++) {
    const r = records[i];
    const rVersion = Number(r.passwordVersion) || 0;
    const rTime = r.passwordUpdatedAt ? new Date(r.passwordUpdatedAt).getTime() : 0;
    if (rVersion > bestVersion || (rVersion === bestVersion && rTime > bestTime)) {
      best = r;
      bestVersion = rVersion;
      bestTime = rTime;
    }
  }
  return best;
}

/**
 * Retrieve the current canonical password for authorized reveal.
 * Returns { isAvailable: true, password: ... } only if encrypted password decrypts AND verifies against current hash.
 */
export function getRevealedPassword(db: any, target: {
  role?: string;
  id?: string;
  memberId?: string;
  mobile?: string;
  email?: string;
}): { isAvailable: boolean; password?: string; message: string; version?: number; updatedAt?: string } {
  const linked = resolveLinkedRecords(db, target);
  const candidate = getAuthoritativeRecord(linked) || linked.memberRecord || linked.salesRepRecord || linked.adminRecord || linked.customerRecord;

  if (!candidate) {
    return { isAvailable: false, message: 'Account not found' };
  }

  const encrypted = candidate.encryptedPassword;
  const currentHash = candidate.passwordHash;

  if (!encrypted || !currentHash) {
    return {
      isAvailable: false,
      message: 'Unavailable—reset required',
      version: candidate.passwordVersion,
      updatedAt: candidate.passwordUpdatedAt
    };
  }

  const decrypted = decryptPasswordForReveal(encrypted);
  if (!decrypted) {
    return {
      isAvailable: false,
      message: 'Unavailable—reset required',
      version: candidate.passwordVersion,
      updatedAt: candidate.passwordUpdatedAt
    };
  }

  // Cryptographic integrity check: verify decrypted password matches current authoritative passwordHash
  if (!verifyPassword(decrypted, currentHash)) {
    return {
      isAvailable: false,
      message: 'Unavailable—reset required',
      version: candidate.passwordVersion,
      updatedAt: candidate.passwordUpdatedAt
    };
  }

  return {
    isAvailable: true,
    password: decrypted,
    message: 'Success',
    version: candidate.passwordVersion,
    updatedAt: candidate.passwordUpdatedAt
  };
}

export interface AuthenticatedUser {
  id: string;
  memberId?: string;
  name: string;
  role: string;
  mobile?: string;
  email?: string;
  status?: string;
  [key: string]: any;
}

export interface AuthenticateResult {
  success: boolean;
  error?: string;
  role?: string;
  user?: AuthenticatedUser;
  targetRecord?: any;
  needsRehash?: boolean;
}

export const INVALID_LOGIN_MESSAGE = 'Invalid Login Credentials';

/**
 * Consolidated canonical authentication check.
 * 1. Resolves identity first before touching hashes.
 * 2. Checks ONE authoritative current hash (with scrypt / legacy verification).
 * 3. Never falls back to default passwords, raw hashes, or other records' stale hashes.
 */
export function authenticateCredential(
  db: any,
  identifier: string,
  password: string
): AuthenticateResult {
  const cleanId = String(identifier || '').trim();
  const cleanPass = String(password || '').trim();

  if (!cleanId || !cleanPass) {
    return { success: false, error: INVALID_LOGIN_MESSAGE };
  }

  const cleanDigits = normalizeMobileDigits(cleanId);
  const cleanIdLower = cleanId.toLowerCase();

  // 1. Identity Resolution: Check Main Admin
  const mainAdminMember = (db.members || []).find((m: any) =>
    m.role === 'MAIN_ADMIN' ||
    m.memberId === 'admin' ||
    m.id === 'admin' ||
    m.id === 'member-admin-1'
  );
  const savedAdminMemberId = String(
    mainAdminMember?.memberId || (db.admin as any)?.memberId || (db.admin as any)?.username || 'admin'
  ).trim();

  // Rule 1: Main Admin must log in ONLY using current saved Member ID.
  // Immediately reject hardcoded "admin" (if saved ID is changed), admin mobile, email, internal IDs, and previous aliases.
  const isAdminLoginAttempt = (cleanIdLower === savedAdminMemberId.toLowerCase());

  if (isAdminLoginAttempt) {
    const linked = resolveLinkedRecords(db, { role: 'MAIN_ADMIN' });
    const authRec = getAuthoritativeRecord(linked) || db.admin || mainAdminMember;

    if (!authRec || !authRec.passwordHash || !verifyPassword(cleanPass, authRec.passwordHash)) {
      return { success: false, error: INVALID_LOGIN_MESSAGE };
    }

    if (mainAdminMember?.status === 'inactive' || db.admin?.status === 'inactive') {
      return { success: false, error: 'ACCOUNT_INACTIVE' };
    }

    const rehashNeeded = needsRehash(authRec.passwordHash);
    if (rehashNeeded) {
      applyCredentialUpdate(db, { role: 'MAIN_ADMIN', newPassword: cleanPass });
    }

    const safeAdmin: AuthenticatedUser = {
      id: mainAdminMember?.id || 'admin',
      memberId: savedAdminMemberId,
      name: mainAdminMember?.name || 'Main Administrator',
      role: 'MAIN_ADMIN',
      mobile: mainAdminMember?.mobile || db.admin?.mobile || '',
      email: mainAdminMember?.email || db.admin?.email || '',
      status: 'active'
    };

    return {
      success: true,
      role: 'MAIN_ADMIN',
      user: safeAdmin,
      targetRecord: authRec,
      needsRehash: rehashNeeded
    };
  }

  // Rule 2: All Other Staff Login
  // Staff (non-admin) MUST log in ONLY with their registered 10-digit mobile number!
  // Reject Employee ID, custom Member ID, email, internal database ID, old mobile number, and any alternative login credentials.
  if (cleanDigits.length === 10) {
    let matchedMember = (db.members || []).find((m: any) =>
      m.role !== 'MAIN_ADMIN' &&
      normalizeMobileDigits(m.mobile) === cleanDigits
    );

    let matchedRep = (db.salesReps || []).find((r: any) =>
      normalizeMobileDigits(r.mobile) === cleanDigits
    );

    if (matchedMember || matchedRep) {
      const matchedStaff = matchedMember || matchedRep;

      const linked = resolveLinkedRecords(db, {
        role: matchedStaff.role,
        id: matchedStaff.id,
        memberId: matchedStaff.memberId || matchedStaff.employeeId,
        mobile: matchedStaff.mobile,
        email: matchedStaff.email
      });

      const authRec = getAuthoritativeRecord(linked) || matchedStaff;

      if (!authRec || !authRec.passwordHash || !verifyPassword(cleanPass, authRec.passwordHash)) {
        return { success: false, error: INVALID_LOGIN_MESSAGE };
      }

      const isInactive =
        linked.memberRecord?.status === 'inactive' ||
        linked.salesRepRecord?.status === 'inactive' ||
        matchedStaff.status === 'inactive';

      if (isInactive) {
        return { success: false, error: 'ACCOUNT_INACTIVE' };
      }

      const effectiveRole =
        linked.memberRecord?.role ||
        (linked.salesRepRecord ? 'SALES_REPRESENTATIVE' : 'STAFF');

      const rehashNeeded = needsRehash(authRec.passwordHash);
      if (rehashNeeded) {
        applyCredentialUpdate(db, {
          role: effectiveRole,
          id: matchedStaff.id,
          memberId: cleanDigits,
          mobile: cleanDigits,
          newPassword: cleanPass
        });
      }

      const primaryRecord = linked.memberRecord || linked.salesRepRecord || matchedStaff;
      const { passwordHash: _, plainPassword: __, encryptedPassword: ___, resetOtp: ____, ...safeUser } = primaryRecord;

      safeUser.memberId = cleanDigits;
      safeUser.mobile = cleanDigits;

      if (linked.salesRepRecord && (effectiveRole === 'SALES_REPRESENTATIVE' || effectiveRole === 'SALES_HEAD')) {
        safeUser.id = linked.salesRepRecord.id;
        safeUser.employeeId = cleanDigits;
      }

      return {
        success: true,
        role: effectiveRole,
        user: safeUser,
        targetRecord: authRec,
        needsRehash: rehashNeeded
      };
    }
  }


  // Mounting PCB job-work parties authenticate only with their registered 10-digit mobile number.
  const matchedPcbParty = cleanDigits.length === 10
    ? (db.mountingPcbParties || []).find((party: any) =>
        normalizeMobileDigits(party.phone || party.mobile) === cleanDigits
      )
    : null;
  if (matchedPcbParty) {
    if (!matchedPcbParty.passwordHash || !verifyPassword(cleanPass, matchedPcbParty.passwordHash)) {
      return { success: false, error: INVALID_LOGIN_MESSAGE };
    }
    if (matchedPcbParty.active === false) return { success: false, error: 'ACCOUNT_INACTIVE' };
    const { passwordHash: _hash, encryptedPassword: _encrypted, plainPassword: _plain, ...safeParty } = matchedPcbParty;
    return {
      success: true,
      role: 'PCB_JOB_WORK_PARTY',
      user: { ...safeParty, id: matchedPcbParty.id, memberId: cleanDigits, mobile: cleanDigits, role: 'PCB_JOB_WORK_PARTY', status: 'active' },
      targetRecord: matchedPcbParty,
      needsRehash: needsRehash(matchedPcbParty.passwordHash)
    };
  }

  // Customer Login (Preserved separately):
  // Customers can log in using registered username, email, or 10-digit mobile
  let matchedCustomer = (db.customers || []).find((c: any) => {
    if (c.username && String(c.username).trim().toLowerCase() === cleanIdLower) return true;
    if (c.id && String(c.id).trim().toLowerCase() === cleanIdLower) return true;
    if (c.email && String(c.email).trim().toLowerCase() === cleanIdLower) return true;
    if (cleanDigits.length === 10 && normalizeMobileDigits(c.mobile) === cleanDigits) return true;
    return false;
  });

  if (matchedCustomer) {
    if (!matchedCustomer.passwordHash || !verifyPassword(cleanPass, matchedCustomer.passwordHash)) {
      return { success: false, error: INVALID_LOGIN_MESSAGE };
    }

    if (matchedCustomer.status === 'inactive') {
      return { success: false, error: 'ACCOUNT_INACTIVE' };
    }

    const { passwordHash: _, plainPassword: __, encryptedPassword: ___, resetOtp: ____, ...safeUser } = matchedCustomer;

    return {
      success: true,
      role: 'CUSTOMER',
      user: safeUser,
      targetRecord: matchedCustomer,
      needsRehash: needsRehash(matchedCustomer.passwordHash)
    };
  }

  return { success: false, error: INVALID_LOGIN_MESSAGE };
}
