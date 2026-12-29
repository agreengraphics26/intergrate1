import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, ShieldCheck, UserPlus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { db, registerCitizenOffline } from '../db/integrateDb';
import {
  type CitizenRecord,
  type PrimaryIdType,
  UGANDA_DISTRICTS,
} from '../types/domain';
import { CitizenQrCard } from './CitizenQrCard';

interface RegisterCitizenFormProps {
  onCitizenCreated?: (citizen: CitizenRecord) => void;
  onLogHarvest?: (userId: string) => void;
}

export function RegisterCitizenForm({
  onCitizenCreated,
  onLogHarvest,
}: RegisterCitizenFormProps) {
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [primaryIdType, setPrimaryIdType] = useState<PrimaryIdType>('NIN');
  const [primaryIdRaw, setPrimaryIdRaw] = useState('');
  const [tinRaw, setTinRaw] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('Gulu');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [issuedCitizen, setIssuedCitizen] = useState<CitizenRecord | null>(null);

  const recentCitizens = useLiveQuery(
    () => db.users.orderBy('created_at').reverse().limit(5).toArray(),
    [],
    []
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const citizen = await registerCitizenOffline({
        full_name: fullName,
        phone_number: phoneNumber,
        primary_id_type: primaryIdType,
        primary_id_raw: primaryIdRaw,
        tin_raw: tinRaw || undefined,
        village,
        district,
      });

      setIssuedCitizen(citizen);
      onCitizenCreated?.(citizen);

      // Clear sensitive inputs immediately after hashing & saving
      setFullName('');
      setPhoneNumber('');
      setPrimaryIdRaw('');
      setTinRaw('');
      setVillage('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register citizen.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="no-print lg:col-span-7">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-2xl border border-[#D6DCD7] bg-white p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[#E6EBE7] pb-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#111815]">
                Register Citizen
              </h2>
              <p className="mt-1 text-sm text-[#45524B]">
                Creates one central identity record locally and queues it for sync.
              </p>
            </div>
            <UserPlus className="mt-1 h-6 w-6 shrink-0 text-[#14532D]" aria-hidden="true" />
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="reg-full-name"
                className="block text-sm font-semibold text-[#111815]"
              >
                Full Name
              </label>
              <input
                id="reg-full-name"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Sarah Acayo"
                className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-3 text-base text-[#111815] placeholder:text-[#6E7C74] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
              />
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="block text-sm font-semibold text-[#111815]"
              >
                Phone Number
              </label>
              <input
                id="reg-phone"
                type="tel"
                inputMode="tel"
                required
                autoComplete="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="0772 123 456 or +256772123456"
                className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-3 font-mono text-base text-[#111815] placeholder:font-sans placeholder:text-[#6E7C74] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
              />
            </div>

            <fieldset>
              <legend className="text-sm font-semibold text-[#111815]">
                Primary ID Type
              </legend>
              <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-xl bg-[#EDF1EE] p-1">
                <button
                  type="button"
                  onClick={() => setPrimaryIdType('NIN')}
                  className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    primaryIdType === 'NIN'
                      ? 'bg-white text-[#111815] shadow-sm'
                      : 'text-[#45524B] hover:text-[#111815]'
                  }`}
                >
                  Uganda NIN
                </button>
                <button
                  type="button"
                  onClick={() => setPrimaryIdType('REFUGEE_ID')}
                  className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    primaryIdType === 'REFUGEE_ID'
                      ? 'bg-white text-[#111815] shadow-sm'
                      : 'text-[#45524B] hover:text-[#111815]'
                  }`}
                >
                  Refugee ID
                </button>
              </div>
            </fieldset>

            <div>
              <label
                htmlFor="reg-primary-id"
                className="block text-sm font-semibold text-[#111815]"
              >
                {primaryIdType === 'NIN'
                  ? 'National Identification Number (NIN)'
                  : 'Refugee ID Number'}
              </label>
              <input
                id="reg-primary-id"
                type="text"
                required
                autoComplete="off"
                value={primaryIdRaw}
                onChange={(e) => setPrimaryIdRaw(e.target.value)}
                placeholder={
                  primaryIdType === 'NIN' ? 'e.g. CF88012345ABCD' : 'e.g. OPM-REF-492018'
                }
                className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-3 font-mono text-base uppercase text-[#111815] placeholder:font-sans placeholder:normal-case placeholder:text-[#6E7C74] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
              />
            </div>

            <div>
              <label
                htmlFor="reg-tin"
                className="block text-sm font-semibold text-[#111815]"
              >
                URA TIN <span className="font-normal text-[#45524B]">(Optional)</span>
              </label>
              <input
                id="reg-tin"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={tinRaw}
                onChange={(e) => setTinRaw(e.target.value)}
                placeholder="10-digit tax identification number"
                className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-3 font-mono text-base text-[#111815] placeholder:font-sans placeholder:text-[#6E7C74] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-village"
                  className="block text-sm font-semibold text-[#111815]"
                >
                  Village / Parish
                </label>
                <input
                  id="reg-village"
                  type="text"
                  required
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  placeholder="e.g. Unyama"
                  className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-3 text-base text-[#111815] placeholder:text-[#6E7C74] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-district"
                  className="block text-sm font-semibold text-[#111815]"
                >
                  District
                </label>
                <select
                  id="reg-district"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-3 text-base text-[#111815] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
                >
                  {UGANDA_DISTRICTS.map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-[#D6DCD7] bg-[#F4F6F4] p-3.5 text-xs leading-relaxed text-[#334039]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#14532D]" aria-hidden="true" />
              <p>
                ID privacy protection: NIN, Refugee ID, and optional TIN are converted to
                SHA-256 hashes inside this device before saving. Raw numbers are never stored
                or written into the QR card.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[52px] rounded-xl bg-[#14532D] px-6 py-3 text-base font-semibold text-white transition hover:bg-[#0F4022] active:scale-[0.98] disabled:bg-[#8C9991] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D]"
            >
              {isSubmitting ? 'Hashing & Saving Offline...' : 'Save & Generate QR Card'}
            </button>
          </div>
        </form>
      </div>

      <div className="space-y-5 lg:col-span-5">
        {issuedCitizen ? (
          <div className="space-y-3">
            <div className="no-print flex items-center gap-2 text-sm font-semibold text-[#14532D]">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Citizen saved offline and queued (pending_sync)</span>
            </div>
            <CitizenQrCard citizen={issuedCitizen} onLogHarvest={onLogHarvest} />
          </div>
        ) : (
          <div className="no-print rounded-2xl border border-[#D6DCD7] bg-white p-6">
            <h3 className="font-display text-lg font-bold text-[#111815]">
              QR Identity Card Preview
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#45524B]">
              After saving a citizen, a printable and downloadable card appears here with
              their unique <span className="font-mono font-semibold text-[#111815]">USR-UG-XXXXXX</span>{' '}
              QR code.
            </p>
            <div className="mt-4 border-t border-[#E6EBE7] pt-4 text-xs text-[#45524B]">
              <p className="font-semibold text-[#111815]">Rules enforced locally</p>
              <ul className="mt-2 space-y-1.5">
                <li>· Duplicate NIN or Refugee ID hashes are blocked offline.</li>
                <li>· Works in Airplane Mode via IndexedDB storage.</li>
                <li>· Every registration queues an idempotent outbox write.</li>
              </ul>
            </div>
          </div>
        )}

        {recentCitizens.length > 0 && (
          <div className="no-print rounded-2xl border border-[#D6DCD7] bg-white p-5">
            <h3 className="font-display text-base font-bold text-[#111815]">
              Recent Local Registrations
            </h3>
            <ul className="mt-3 divide-y divide-[#E6EBE7]">
              {recentCitizens.map((c) => (
                <li key={c.user_id}>
                  <button
                    type="button"
                    onClick={() => setIssuedCitizen(c)}
                    className="flex w-full min-h-[52px] items-center justify-between gap-3 py-2.5 text-left transition hover:bg-[#F7F8F6]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#111815]">
                        {c.full_name}
                      </p>
                      <p className="text-xs text-[#45524B]">
                        <span className="font-mono">{c.user_id}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{c.district}</span>
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[#45524B] shrink-0">
                      View QR
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
