import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

/**
 * Dedicated private store (0600 permissions inside data/) for:
 * - Contact inquiries (minimal fields only)
 * - Data deletion requests (DPDP / privacy compliance tickets)
 * - Email unsubscribe suppression list
 */

export interface ContactInquiryRecord {
  id: string;
  name: string;
  contact: string;
  message: string;
  ageConsentConfirmed: boolean;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface DataDeletionRequestRecord {
  id: string;
  ticketCode: string;
  name: string;
  contact: string;
  reason: string;
  status: 'pending' | 'processing' | 'completed' | 'declined';
  requestedAt: string;
  updatedAt?: string;
}

export interface UnsubscribedEmailRecord {
  email: string;
  unsubscribedAt: string;
  source: 'one_click' | 'link' | 'manual';
}

interface PrivacyStoreSchema {
  contactInquiries: ContactInquiryRecord[];
  dataDeletionRequests: DataDeletionRequestRecord[];
  unsubscribedEmails: UnsubscribedEmailRecord[];
}

const PRIVACY_STORE_PATH = path.resolve(process.cwd(), 'data', 'privacy_compliance.json');

const EMPTY_STORE: PrivacyStoreSchema = {
  contactInquiries: [],
  dataDeletionRequests: [],
  unsubscribedEmails: [],
};

function readStore(): PrivacyStoreSchema {
  try {
    if (!fs.existsSync(PRIVACY_STORE_PATH)) return { ...EMPTY_STORE };
    const parsed = JSON.parse(fs.readFileSync(PRIVACY_STORE_PATH, 'utf8'));
    return {
      contactInquiries: Array.isArray(parsed.contactInquiries) ? parsed.contactInquiries : [],
      dataDeletionRequests: Array.isArray(parsed.dataDeletionRequests)
        ? parsed.dataDeletionRequests
        : [],
      unsubscribedEmails: Array.isArray(parsed.unsubscribedEmails)
        ? parsed.unsubscribedEmails
        : [],
    };
  } catch {
    return { ...EMPTY_STORE };
  }
}

function writeStore(store: PrivacyStoreSchema): void {
  const dir = path.dirname(PRIVACY_STORE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const tmp = `${PRIVACY_STORE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, PRIVACY_STORE_PATH);
  try {
    fs.chmodSync(PRIVACY_STORE_PATH, 0o600);
  } catch {
    // Best-effort
  }
}

export function addContactInquiry(input: {
  name: string;
  contact: string;
  message: string;
  ageConsentConfirmed: boolean;
}): ContactInquiryRecord {
  const store = readStore();
  const record: ContactInquiryRecord = {
    id: `inq_${crypto.randomBytes(8).toString('hex')}`,
    name: input.name.trim().slice(0, 100),
    contact: input.contact.trim().slice(0, 120),
    message: input.message.trim().slice(0, 1500),
    ageConsentConfirmed: Boolean(input.ageConsentConfirmed),
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  store.contactInquiries.unshift(record);
  store.contactInquiries = store.contactInquiries.slice(0, 500);
  writeStore(store);
  return record;
}

export function addDataDeletionRequest(input: {
  name: string;
  contact: string;
  reason: string;
}): DataDeletionRequestRecord {
  const store = readStore();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const record: DataDeletionRequestRecord = {
    id: `del_${crypto.randomBytes(8).toString('hex')}`,
    ticketCode: `DEL-${datePart}-${suffix}`,
    name: input.name.trim().slice(0, 100),
    contact: input.contact.trim().slice(0, 120),
    reason: input.reason.trim().slice(0, 1000),
    status: 'pending',
    requestedAt: new Date().toISOString(),
  };
  store.dataDeletionRequests.unshift(record);
  store.dataDeletionRequests = store.dataDeletionRequests.slice(0, 500);
  writeStore(store);
  return record;
}

export function recordEmailUnsubscribe(
  email: string,
  source: UnsubscribedEmailRecord['source'] = 'link'
): UnsubscribedEmailRecord {
  const normalized = String(email || '').trim().toLowerCase();
  const store = readStore();
  const existing = store.unsubscribedEmails.find((r) => r.email === normalized);
  if (existing) return existing;
  const record: UnsubscribedEmailRecord = {
    email: normalized,
    unsubscribedAt: new Date().toISOString(),
    source,
  };
  store.unsubscribedEmails.unshift(record);
  store.unsubscribedEmails = store.unsubscribedEmails.slice(0, 5000);
  writeStore(store);
  return record;
}

export function isEmailUnsubscribed(email: string): boolean {
  const normalized = String(email || '').trim().toLowerCase();
  return readStore().unsubscribedEmails.some((r) => r.email === normalized);
}

export function getPrivacyComplianceSnapshot(): PrivacyStoreSchema {
  return readStore();
}

export function updateDeletionRequestStatus(
  id: string,
  status: DataDeletionRequestRecord['status']
): DataDeletionRequestRecord | null {
  const store = readStore();
  const target = store.dataDeletionRequests.find((r) => r.id === id);
  if (!target) return null;
  target.status = status;
  target.updatedAt = new Date().toISOString();
  writeStore(store);
  return target;
}

export function updateContactInquiryStatus(
  id: string,
  status: ContactInquiryRecord['status']
): ContactInquiryRecord | null {
  const store = readStore();
  const target = store.contactInquiries.find((r) => r.id === id);
  if (!target) return null;
  target.status = status;
  writeStore(store);
  return target;
}
