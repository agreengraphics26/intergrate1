import Dexie, { type Table } from 'dexie';
import type {
  AgricultureRecord,
  CitizenRecord,
  OutboxItem,
  PrimaryIdType,
  StorageStatus,
} from '../types/domain';
import { generateCitizenId, generateUuid, normalizeUgandaPhone, sha256Hash } from '../utils/cryptoId';

export class IntegrateDatabase extends Dexie {
  users!: Table<CitizenRecord, string>;
  agriculture_records!: Table<AgricultureRecord, string>;
  outbox!: Table<OutboxItem, string>;

  constructor() {
    super('intergrate_ug_phase1');

    this.version(1).stores({
      // Central identity table: one record per person
      users: 'user_id, phone_number, &primary_id_hash, district, village, sync_status, created_at',
      // Append-only harvest records: never overwrite or delete
      agriculture_records: 'record_id, user_id, logged_by, crop_type, buyer_id, timestamp, sync_status',
      // Transactional outbox drained in batches when online
      outbox: 'outbox_id, idempotency_key, status, entity_type, entity_id, created_at, [status+created_at]',
    });
  }
}

export const db = new IntegrateDatabase();

/**
 * Requests durable persistent storage so Android browsers do not evict field records
 * under low-disk conditions.
 */
export async function ensurePersistentStorage(): Promise<StorageStatus> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return { supported: false, persisted: false };
  }

  let persisted = false;
  try {
    if (typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
    if (!persisted && typeof navigator.storage.persist === 'function') {
      persisted = await navigator.storage.persist();
    }
  } catch {
    persisted = false;
  }

  let usageBytes: number | undefined;
  let quotaBytes: number | undefined;
  try {
    if (typeof navigator.storage.estimate === 'function') {
      const estimate = await navigator.storage.estimate();
      usageBytes = estimate.usage;
      quotaBytes = estimate.quota;
    }
  } catch {
    // Ignore estimate failure on restricted browsers
  }

  return {
    supported: true,
    persisted,
    usageBytes,
    quotaBytes,
  };
}

export interface RegisterCitizenInput {
  full_name: string;
  phone_number: string;
  primary_id_type: PrimaryIdType;
  primary_id_raw: string;
  tin_raw?: string;
  village: string;
  district: string;
}

/**
 * Hashes NIN/Refugee ID and optional TIN via SHA-256, checks uniqueness on the central
 * users table, and atomically writes both `users` and `outbox` with status `pending_sync`.
 */
export async function registerCitizenOffline(
  input: RegisterCitizenInput
): Promise<CitizenRecord> {
  const fullName = input.full_name.trim();
  const village = input.village.trim();
  const district = input.district.trim();
  const phone = normalizeUgandaPhone(input.phone_number);

  if (!fullName) throw new Error('Full name is required.');
  if (!phone || phone.length < 10) throw new Error('Enter a valid Uganda phone number.');
  if (!input.primary_id_raw.trim()) {
    throw new Error(
      input.primary_id_type === 'NIN'
        ? 'National Identification Number (NIN) is required.'
        : 'Refugee ID number is required.'
    );
  }
  if (!village) throw new Error('Village or parish is required.');
  if (!district) throw new Error('District is required.');

  const primaryIdHash = await sha256Hash(input.primary_id_raw);
  const tinHash = input.tin_raw?.trim() ? await sha256Hash(input.tin_raw) : undefined;

  const now = new Date().toISOString();

  return db.transaction('rw', [db.users, db.outbox], async () => {
    const existing = await db.users.where('primary_id_hash').equals(primaryIdHash).first();
    if (existing) {
      throw new Error(
        `This ${input.primary_id_type === 'NIN' ? 'NIN' : 'Refugee ID'} is already registered under ${existing.user_id} (${existing.full_name}).`
      );
    }

    // Generate unique USR-UG-XXXXXX
    let userId = generateCitizenId();
    while (await db.users.get(userId)) {
      userId = generateCitizenId();
    }

    const citizen: CitizenRecord = {
      user_id: userId,
      full_name: fullName,
      phone_number: phone,
      primary_id_type: input.primary_id_type,
      primary_id_hash: primaryIdHash,
      ...(tinHash ? { tin_hash: tinHash } : {}),
      village,
      district,
      created_at: now,
      sync_status: 'pending_sync',
    };

    const outboxEntry: OutboxItem = {
      outbox_id: generateUuid(),
      idempotency_key: generateUuid(),
      entity_type: 'user',
      entity_id: citizen.user_id,
      payload: citizen,
      status: 'pending_sync',
      retry_count: 0,
      created_at: now,
      updated_at: now,
    };

    await db.users.add(citizen);
    await db.outbox.add(outboxEntry);

    return citizen;
  });
}

export interface AppendAgricultureInput {
  user_id: string;
  logged_by: string;
  crop_type: string;
  weight_kg: number;
  unit_price_ugx: number;
  buyer_id: string;
}

/**
 * Strictly append-only write for `agriculture_records`.
 * Verifies the citizen exists locally, calculates `total_ugx`, and atomically appends
 * both the harvest entry and a `pending_sync` outbox record. Never overwrites or deletes.
 */
export async function appendAgricultureRecordOffline(
  input: AppendAgricultureInput
): Promise<AgricultureRecord> {
  const userId = input.user_id.trim().toUpperCase();
  const cropType = input.crop_type.trim();
  const loggedBy = input.logged_by.trim();
  const buyerId = input.buyer_id.trim();
  const weightKg = Number(input.weight_kg);
  const unitPriceUgx = Number(input.unit_price_ugx);

  if (!userId) throw new Error('Citizen ID is required.');
  if (!cropType) throw new Error('Crop type is required.');
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    throw new Error('Weight (kg) must be greater than zero.');
  }
  if (!Number.isFinite(unitPriceUgx) || unitPriceUgx <= 0) {
    throw new Error('Unit price (UGX/kg) must be greater than zero.');
  }
  if (!buyerId) throw new Error('Buyer ID or cooperative code is required.');

  const totalUgx = Math.round(weightKg * unitPriceUgx);
  const now = new Date().toISOString();

  return db.transaction('rw', [db.users, db.agriculture_records, db.outbox], async () => {
    const citizen = await db.users.get(userId);
    if (!citizen) {
      throw new Error(`Citizen ${userId} was not found in the local registry.`);
    }

    const record: AgricultureRecord = {
      record_id: generateUuid(),
      user_id: citizen.user_id,
      logged_by: loggedBy || 'farmer_agent_local',
      crop_type: cropType,
      weight_kg: Math.round(weightKg * 100) / 100,
      unit_price_ugx: Math.round(unitPriceUgx),
      total_ugx: totalUgx,
      buyer_id: buyerId,
      timestamp: now,
      sync_status: 'pending_sync',
    };

    const outboxEntry: OutboxItem = {
      outbox_id: generateUuid(),
      idempotency_key: generateUuid(),
      entity_type: 'agriculture_record',
      entity_id: record.record_id,
      payload: record,
      status: 'pending_sync',
      retry_count: 0,
      created_at: now,
      updated_at: now,
    };

    await db.agriculture_records.add(record);
    await db.outbox.add(outboxEntry);

    return record;
  });
}

export async function lookupCitizenById(userId: string): Promise<CitizenRecord | undefined> {
  return db.users.get(userId.trim().toUpperCase());
}

export async function getCitizenHarvestHistory(userId: string): Promise<AgricultureRecord[]> {
  const rows = await db.agriculture_records
    .where('user_id')
    .equals(userId.trim().toUpperCase())
    .toArray();
  return rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export async function getPendingOutboxItems(limit = 20): Promise<OutboxItem[]> {
  const items = await db.outbox
    .where('status')
    .anyOf(['pending_sync', 'failed'])
    .toArray();

  return items
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, limit);
}

export async function countPendingOutbox(): Promise<number> {
  return db.outbox.where('status').anyOf(['pending_sync', 'failed', 'syncing']).count();
}
