export type PrimaryIdType = 'NIN' | 'REFUGEE_ID';

export type SyncStatus = 'pending_sync' | 'syncing' | 'synced' | 'failed';

export type RoleScope = 'farmer_agent' | 'health_agent' | 'finance_agent';

export type OutboxEntityType = 'user' | 'agriculture_record';

export interface CitizenRecord {
  user_id: string; // USR-UG-XXXXXX
  full_name: string;
  phone_number: string;
  primary_id_type: PrimaryIdType;
  primary_id_hash: string; // SHA-256 hex digest (never raw ID)
  tin_hash?: string; // Optional SHA-256 hex digest
  village: string;
  district: string;
  created_at: string; // ISO-8601 timestamp
  sync_status: SyncStatus;
}

export interface AgricultureRecord {
  record_id: string; // UUID v4
  user_id: string; // USR-UG-XXXXXX foreign key
  logged_by: string; // Field agent identifier
  crop_type: string;
  weight_kg: number;
  unit_price_ugx: number;
  total_ugx: number;
  buyer_id: string;
  timestamp: string; // ISO-8601 timestamp
  sync_status: SyncStatus;
}

export interface OutboxItem {
  outbox_id: string; // UUID v4
  idempotency_key: string; // UUID v4 sent in X-Idempotency-Key header
  entity_type: OutboxEntityType;
  entity_id: string; // user_id or record_id
  payload: CitizenRecord | AgricultureRecord;
  status: SyncStatus;
  retry_count: number;
  last_error?: string;
  created_at: string;
  updated_at: string;
}

export interface StorageStatus {
  supported: boolean;
  persisted: boolean;
  usageBytes?: number;
  quotaBytes?: number;
}

export const CITIZEN_ID_PATTERN = /^USR-UG-[A-HJ-NP-Z2-9]{6}$/;

export const UGANDA_DISTRICTS: readonly string[] = [
  'Gulu',
  'Lira',
  'Arua',
  'Mbale',
  'Mbarara',
  'Jinja',
  'Masaka',
  'Kasese',
  'Hoima',
  'Kabale',
  'Fort Portal',
  'Soroti',
  'Tororo',
  'Iganga',
  'Luwero',
  'Mukono',
  'Wakiso',
  'Kampala',
  'Kamuli',
  'Yumbe',
  'Adjumani',
  'Isingiro',
  'Kiryandongo',
  'Nwoya',
  'Omoro',
  'Amuru',
  'Apac',
  'Kumi',
  'Kapchorwa',
  'Ntungamo',
  'Bushenyi',
  'Kabarole',
];

export const CROP_TYPES: readonly string[] = [
  'Maize (Dry Grain)',
  'Maize (Green Cob)',
  'Beans (Nambale)',
  'Coffee (Robusta Kiboko)',
  'Coffee (Arabica Parchment)',
  'Cassava (Dry Chips)',
  'Sorghum',
  'Millet',
  'Groundnuts',
  'Soybeans',
  'Sesame (Simsim)',
  'Sunflower',
  'Matooke',
  'Irish Potatoes',
];
