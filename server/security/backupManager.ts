import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface DatabaseBackupEntry {
  id: string;
  fileName: string;
  reason: string;
  createdBy: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  recordCounts: {
    bookings: number;
    customers: number;
    payments: number;
    expenses: number;
    users: number;
  };
  verifiedAt?: string;
  integrityStatus: 'verified' | 'unverified' | 'corrupted';
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const PRIMARY_DB_FILE = path.join(DATA_DIR, 'nitro_station_db.json');
const LEGACY_DB_FILE = path.join(DATA_DIR, 'database.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const MANIFEST_FILE = path.join(BACKUPS_DIR, 'manifest.json');
const MAX_BACKUPS_RETAINED = 30;
const MIN_PROTECTED_BACKUPS = 3;

function resolveDbFile(): string {
  if (fs.existsSync(PRIMARY_DB_FILE)) return PRIMARY_DB_FILE;
  if (fs.existsSync(LEGACY_DB_FILE)) return LEGACY_DB_FILE;
  return PRIMARY_DB_FILE;
}

function enforceOwnerOnlyPerms(targetPath: string, isDir = false): void {
  try {
    fs.chmodSync(targetPath, isDir ? 0o700 : 0o600);
  } catch {
    // Non-fatal on platforms/filesystems without POSIX chmod support
  }
}

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true, mode: 0o700 });
  }
  enforceOwnerOnlyPerms(BACKUPS_DIR, true);
}

function sha256File(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function readManifest(): DatabaseBackupEntry[] {
  ensureDirs();
  if (!fs.existsSync(MANIFEST_FILE)) return [];
  try {
    const raw = fs.readFileSync(MANIFEST_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeManifest(entries: DatabaseBackupEntry[]): void {
  ensureDirs();
  const tmp = `${MANIFEST_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(entries, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmp, MANIFEST_FILE);
  enforceOwnerOnlyPerms(MANIFEST_FILE);
}

function safeResolveBackupPath(fileName: string): string {
  const base = path.basename(fileName);
  const resolved = path.resolve(BACKUPS_DIR, base);
  if (!resolved.startsWith(BACKUPS_DIR + path.sep)) {
    throw new Error('Invalid backup filename path.');
  }
  return resolved;
}

export const backupManager = {
  createBackup(reason: string, createdBy: string): DatabaseBackupEntry {
    ensureDirs();
    const dbFile = resolveDbFile();
    if (!fs.existsSync(dbFile)) {
      throw new Error('Primary database file not found.');
    }

    const raw = fs.readFileSync(dbFile, 'utf-8');
    const parsed = JSON.parse(raw);
    const id = `bkp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `nitro_db_${stamp}_${id.slice(-6)}.json`;
    const destPath = safeResolveBackupPath(fileName);

    fs.writeFileSync(destPath, raw, { encoding: 'utf-8', mode: 0o600 });
    enforceOwnerOnlyPerms(destPath);
    const stats = fs.statSync(destPath);
    const hash = crypto.createHash('sha256').update(raw, 'utf-8').digest('hex');

    const entry: DatabaseBackupEntry = {
      id,
      fileName,
      reason: reason || 'Scheduled Backup',
      createdBy: createdBy || 'System',
      createdAt: new Date().toISOString(),
      sizeBytes: stats.size,
      sha256: hash,
      recordCounts: {
        bookings: Array.isArray(parsed.bookings) ? parsed.bookings.length : 0,
        customers: Array.isArray(parsed.customers) ? parsed.customers.length : 0,
        payments: Array.isArray(parsed.paymentRecords) ? parsed.paymentRecords.length : 0,
        expenses: Array.isArray(parsed.expenseRecords) ? parsed.expenseRecords.length : 0,
        users: Array.isArray(parsed.users) ? parsed.users.length : 0
      },
      verifiedAt: new Date().toISOString(),
      integrityStatus: 'verified'
    };

    const manifest = readManifest();
    manifest.unshift(entry);

    // Retention policy: keep newest MAX_BACKUPS_RETAINED while never pruning below MIN_PROTECTED_BACKUPS
    if (manifest.length > MAX_BACKUPS_RETAINED) {
      const removed = manifest.splice(MAX_BACKUPS_RETAINED);
      for (const old of removed) {
        try {
          const p = safeResolveBackupPath(old.fileName);
          if (fs.existsSync(p)) fs.unlinkSync(p);
        } catch {
          // ignore cleanup failure
        }
      }
    }

    writeManifest(manifest);
    return entry;
  },

  listBackups(): DatabaseBackupEntry[] {
    const manifest = readManifest();
    return manifest.map((entry) => {
      try {
        const p = safeResolveBackupPath(entry.fileName);
        if (!fs.existsSync(p)) {
          return { ...entry, integrityStatus: 'corrupted' as const };
        }
        return entry;
      } catch {
        return { ...entry, integrityStatus: 'corrupted' as const };
      }
    });
  },

  verifyBackupIntegrity(backupId: string): {
    backup: DatabaseBackupEntry;
    checksumMatch: boolean;
    schemaValid: boolean;
    message: string;
  } {
    const manifest = readManifest();
    const entry = manifest.find((b) => b.id === backupId);
    if (!entry) throw new Error('Backup record not found.');

    const fullPath = safeResolveBackupPath(entry.fileName);
    if (!fs.existsSync(fullPath)) {
      entry.integrityStatus = 'corrupted';
      writeManifest(manifest);
      return {
        backup: entry,
        checksumMatch: false,
        schemaValid: false,
        message: 'Backup file is missing from disk.'
      };
    }

    const actualHash = sha256File(fullPath);
    const checksumMatch =
      actualHash.length === entry.sha256.length &&
      crypto.timingSafeEqual(Buffer.from(actualHash, 'utf8'), Buffer.from(entry.sha256, 'utf8'));

    let schemaValid = false;
    try {
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      schemaValid =
        Boolean(parsed && typeof parsed === 'object') &&
        Array.isArray(parsed.bookings) &&
        Array.isArray(parsed.users) &&
        Boolean(parsed.businessSettings);
    } catch {
      schemaValid = false;
    }

    entry.integrityStatus = checksumMatch && schemaValid ? 'verified' : 'corrupted';
    entry.verifiedAt = new Date().toISOString();
    writeManifest(manifest);

    return {
      backup: entry,
      checksumMatch,
      schemaValid,
      message:
        checksumMatch && schemaValid
          ? 'SHA-256 checksum verified and database schema validated cleanly.'
          : 'Integrity check failed! Checksum or JSON schema mismatch detected.'
    };
  },

  testRestoreDryRun(backupId: string): {
    passed: boolean;
    backupId: string;
    testedAt: string;
    recordCounts: DatabaseBackupEntry['recordCounts'];
    message: string;
  } {
    const verification = this.verifyBackupIntegrity(backupId);
    if (!verification.checksumMatch || !verification.schemaValid) {
      return {
        passed: false,
        backupId,
        testedAt: new Date().toISOString(),
        recordCounts: verification.backup.recordCounts,
        message: verification.message
      };
    }

    const fullPath = safeResolveBackupPath(verification.backup.fileName);
    const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
    const counts = {
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings.length : 0,
      customers: Array.isArray(parsed.customers) ? parsed.customers.length : 0,
      payments: Array.isArray(parsed.paymentRecords) ? parsed.paymentRecords.length : 0,
      expenses: Array.isArray(parsed.expenseRecords) ? parsed.expenseRecords.length : 0,
      users: Array.isArray(parsed.users) ? parsed.users.length : 0
    };

    return {
      passed: true,
      backupId,
      testedAt: new Date().toISOString(),
      recordCounts: counts,
      message: `Dry-run restore passed without affecting live data (${counts.bookings} bookings, ${counts.customers} customers, ${counts.payments} payments, ${counts.expenses} expenses).`
    };
  },

  ensureInitialBackup(): void {
    try {
      const existing = readManifest();
      const today = new Date().toISOString().split('T')[0];
      const hasToday = existing.some((b) => b.createdAt.startsWith(today));
      if (!hasToday && fs.existsSync(resolveDbFile())) {
        this.createBackup('Automated Daily Snapshot', 'System Backup Scheduler');
      }
    } catch {
      // non-fatal on startup
    }
  },

  getProtectedMinimumCount(): number {
    return MIN_PROTECTED_BACKUPS;
  }
};
