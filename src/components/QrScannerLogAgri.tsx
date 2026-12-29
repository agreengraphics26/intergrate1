import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Lock,
  Search,
  UserCheck,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  appendAgricultureRecordOffline,
  db,
  lookupCitizenById,
} from '../db/integrateDb';
import { CROP_TYPES, type CitizenRecord } from '../types/domain';
import { parseCitizenQrPayload } from '../utils/cryptoId';

interface QrScannerLogAgriProps {
  initialUserId?: string | null;
  loggedByAgent: string;
}

const ugxFormatter = new Intl.NumberFormat('en-UG', {
  style: 'currency',
  currency: 'UGX',
  maximumFractionDigits: 0,
});

export function QrScannerLogAgri({
  initialUserId,
  loggedByAgent,
}: QrScannerLogAgriProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);

  const [manualIdInput, setManualIdInput] = useState('');
  const [selectedCitizen, setSelectedCitizen] = useState<CitizenRecord | null>(null);

  const [cropType, setCropType] = useState<string>(CROP_TYPES[0]);
  const [weightKg, setWeightKg] = useState('');
  const [unitPriceUgx, setUnitPriceUgx] = useState('1200');
  const [buyerId, setBuyerId] = useState('COOP-UG-CENTRAL');

  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedRecordId, setSavedRecordId] = useState<string | null>(null);

  const localCitizens = useLiveQuery(
    () => db.users.orderBy('created_at').reverse().limit(8).toArray(),
    [],
    []
  );

  const citizenHistory = useLiveQuery(
    async () => {
      if (!selectedCitizen) return [];
      const rows = await db.agriculture_records
        .where('user_id')
        .equals(selectedCitizen.user_id)
        .toArray();
      return rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    },
    [selectedCitizen?.user_id],
    []
  );

  const stopCamera = useCallback(() => {
    try {
      controlsRef.current?.stop();
    } catch {
      // Ignore cleanup errors from stopped tracks
    }
    controlsRef.current = null;
    setIsScanning(false);
  }, []);

  const resolveCitizenId = useCallback(
    async (rawCode: string, fromCamera = false) => {
      setScanFeedback(null);
      setFormError(null);
      setSavedRecordId(null);

      const validId = parseCitizenQrPayload(rawCode);
      if (!validId) {
        setScanFeedback(
          'Rejected QR payload: card must contain only a valid USR-UG-XXXXXX reference ID.'
        );
        return;
      }

      const citizen = await lookupCitizenById(validId);
      if (!citizen) {
        setScanFeedback(
          `Citizen ${validId} was not found in this device's offline registry.`
        );
        setSelectedCitizen(null);
        return;
      }

      setSelectedCitizen(citizen);
      setManualIdInput(citizen.user_id);
      if (fromCamera) {
        stopCamera();
      }
      setScanFeedback(`Loaded ${citizen.full_name} (${citizen.user_id}) offline.`);
    },
    [stopCamera]
  );

  useEffect(() => {
    if (initialUserId) {
      void resolveCitizenId(initialUserId, false);
    }
  }, [initialUserId, resolveCitizenId]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    setScanFeedback(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this browser. Enter USR-UG-XXXXXX manually below.'
      );
      return;
    }

    try {
      setIsScanning(true);
      const reader = new BrowserQRCodeReader();

      // Wait one tick so the video element is mounted before attaching stream
      await new Promise((resolve) => requestAnimationFrame(resolve));

      if (!videoRef.current) {
        setIsScanning(false);
        return;
      }

      const controls = await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } } },
        videoRef.current,
        (result) => {
          if (result) {
            const text = result.getText();
            void resolveCitizenId(text, true);
          }
        }
      );

      controlsRef.current = controls;
    } catch (err) {
      stopCamera();
      setCameraError(
        err instanceof Error
          ? `Camera could not start (${err.message}). Use manual lookup below.`
          : 'Camera permission denied. Use manual lookup below.'
      );
    }
  };

  const parsedWeight = Number(weightKg);
  const parsedPrice = Number(unitPriceUgx);
  const computedTotalUgx =
    Number.isFinite(parsedWeight) &&
    parsedWeight > 0 &&
    Number.isFinite(parsedPrice) &&
    parsedPrice > 0
      ? Math.round(parsedWeight * parsedPrice)
      : 0;

  const handleManualLookup = (e: FormEvent) => {
    e.preventDefault();
    void resolveCitizenId(manualIdInput, false);
  };

  const handleLogHarvest = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCitizen) {
      setFormError('Scan or select a registered citizen first.');
      return;
    }

    setFormError(null);
    setSavedRecordId(null);
    setIsSaving(true);

    try {
      const record = await appendAgricultureRecordOffline({
        user_id: selectedCitizen.user_id,
        logged_by: loggedByAgent,
        crop_type: cropType,
        weight_kg: Number(weightKg),
        unit_price_ugx: Number(unitPriceUgx),
        buyer_id: buyerId,
      });

      setSavedRecordId(record.record_id);
      setWeightKg('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to append harvest record.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-2xl border border-[#D6DCD7] bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#111815]">
                Scan Citizen QR
              </h2>
              <p className="mt-1 text-sm text-[#45524B]">
                Reads <span className="font-mono">USR-UG-XXXXXX</span> cards completely offline.
              </p>
            </div>
            <Camera className="mt-1 h-5 w-5 shrink-0 text-[#14532D]" aria-hidden="true" />
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-[#D6DCD7] bg-[#111815]">
            {isScanning ? (
              <div className="relative aspect-[4/3] w-full">
                <video
                  ref={videoRef}
                  className="h-full w-full object-cover"
                  muted
                  playsInline
                />
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  aria-hidden="true"
                >
                  <div className="h-44 w-44 rounded-2xl border-2 border-[#FBBF24]" />
                </div>
              </div>
            ) : (
              <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-[#EEF2EF] px-6 text-center text-[#334039]">
                <Camera className="h-8 w-8 text-[#45524B]" aria-hidden="true" />
                <p className="text-sm font-medium">
                  Camera idle. Tap Start Camera to scan a farmer card.
                </p>
              </div>
            )}
          </div>

          <div className="mt-3">
            {isScanning ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#111815] bg-white px-4 py-3 text-sm font-semibold text-[#111815] hover:bg-[#F0F2F0]"
              >
                <CameraOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Stop Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#14532D] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#0F4022] active:scale-[0.98]"
              >
                <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Start Camera Scanner</span>
              </button>
            )}
          </div>

          {cameraError && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-xs font-medium text-[#92400E]"
            >
              {cameraError}
            </p>
          )}

          {scanFeedback && (
            <p
              role="status"
              className={`mt-3 rounded-xl px-3 py-2.5 text-xs font-medium ${
                selectedCitizen && scanFeedback.startsWith('Loaded')
                  ? 'border border-[#BBF7D0] bg-[#EEF6F0] text-[#14532D]'
                  : 'border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              {scanFeedback}
            </p>
          )}

          <form onSubmit={handleManualLookup} className="mt-5 border-t border-[#E6EBE7] pt-4">
            <label
              htmlFor="manual-citizen-id"
              className="block text-sm font-semibold text-[#111815]"
            >
              Or Lookup by Citizen ID
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="manual-citizen-id"
                type="text"
                value={manualIdInput}
                onChange={(e) => setManualIdInput(e.target.value)}
                placeholder="USR-UG-XXXXXX"
                className="min-w-0 flex-1 min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-3.5 py-2 font-mono text-sm uppercase text-[#111815] placeholder:text-[#6E7C74] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
              />
              <button
                type="submit"
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#111815] bg-white px-4 py-2 text-sm font-semibold text-[#111815] hover:bg-[#F0F2F0] shrink-0"
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Find</span>
              </button>
            </div>
          </form>

          {localCitizens.length > 0 && (
            <div className="mt-4 border-t border-[#E6EBE7] pt-4">
              <p className="text-xs font-semibold text-[#45524B]">Quick Select Offline Citizen</p>
              <div className="mt-2 flex flex-col divide-y divide-[#E6EBE7]">
                {localCitizens.slice(0, 4).map((c) => (
                  <button
                    key={c.user_id}
                    type="button"
                    onClick={() => void resolveCitizenId(c.user_id, false)}
                    className={`flex min-h-[44px] items-center justify-between gap-2 px-1 py-2 text-left text-sm transition hover:bg-[#F7F8F6] ${
                      selectedCitizen?.user_id === c.user_id ? 'font-semibold text-[#14532D]' : 'text-[#111815]'
                    }`}
                  >
                    <span className="truncate">{c.full_name}</span>
                    <span className="font-mono text-xs text-[#45524B] shrink-0">
                      {c.user_id}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-5 lg:col-span-7">
        <form
          onSubmit={(e) => void handleLogHarvest(e)}
          className="rounded-2xl border border-[#D6DCD7] bg-white p-5 sm:p-6"
        >
          <div className="border-b border-[#E6EBE7] pb-4">
            <h2 className="font-display text-2xl font-bold text-[#111815]">
              Log Harvest Delivery
            </h2>
            <p className="mt-1 text-sm text-[#45524B]">
              Append-only agricultural record linked to a single citizen identity.
            </p>
          </div>

          {selectedCitizen ? (
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#BBF7D0] bg-[#EEF6F0] px-4 py-3">
              <UserCheck className="h-5 w-5 shrink-0 text-[#14532D]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#111815]">
                  {selectedCitizen.full_name}
                </p>
                <p className="text-xs text-[#334039]">
                  <span className="font-mono font-semibold">{selectedCitizen.user_id}</span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    {selectedCitizen.village}, {selectedCitizen.district}
                  </span>
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-[#D6DCD7] bg-[#F7F8F6] px-4 py-3 text-sm text-[#45524B]">
              Scan a citizen QR card or pick a citizen from the left panel to begin logging.
            </div>
          )}

          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="agri-crop"
                className="block text-sm font-semibold text-[#111815]"
              >
                Crop Type
              </label>
              <select
                id="agri-crop"
                value={cropType}
                onChange={(e) => setCropType(e.target.value)}
                className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-3 text-base text-[#111815] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
              >
                {CROP_TYPES.map((crop) => (
                  <option key={crop} value={crop}>
                    {crop}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="agri-weight"
                  className="block text-sm font-semibold text-[#111815]"
                >
                  Weight (kg)
                </label>
                <input
                  id="agri-weight"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.1"
                  required
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="e.g. 125.5"
                  className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-3 font-mono text-base tabular-nums text-[#111815] placeholder:font-sans placeholder:text-[#6E7C74] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="agri-price"
                  className="block text-sm font-semibold text-[#111815]"
                >
                  Unit Price (UGX / kg)
                </label>
                <input
                  id="agri-price"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min="1"
                  required
                  value={unitPriceUgx}
                  onChange={(e) => setUnitPriceUgx(e.target.value)}
                  placeholder="e.g. 1200"
                  className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-3 font-mono text-base tabular-nums text-[#111815] placeholder:font-sans placeholder:text-[#6E7C74] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
                />
              </div>
            </div>

            <div className="flex items-baseline justify-between rounded-xl border border-[#D6DCD7] bg-[#F4F6F4] px-4 py-3.5">
              <span className="text-sm font-semibold text-[#334039]">Calculated Total</span>
              <span className="font-mono text-2xl font-bold text-[#14532D] tabular-nums">
                {ugxFormatter.format(computedTotalUgx)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="agri-buyer"
                  className="block text-sm font-semibold text-[#111815]"
                >
                  Buyer / Cooperative ID
                </label>
                <input
                  id="agri-buyer"
                  type="text"
                  required
                  value={buyerId}
                  onChange={(e) => setBuyerId(e.target.value)}
                  placeholder="e.g. COOP-UG-CENTRAL"
                  className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-3 font-mono text-sm uppercase text-[#111815] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="agri-agent"
                  className="block text-sm font-semibold text-[#111815]"
                >
                  Logged By (Agent)
                </label>
                <input
                  id="agri-agent"
                  type="text"
                  readOnly
                  value={loggedByAgent}
                  className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#D6DCD7] bg-[#F4F6F4] px-4 py-3 font-mono text-sm text-[#45524B]"
                />
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]"
              >
                {formError}
              </div>
            )}

            {savedRecordId && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#EEF6F0] px-4 py-3 text-sm text-[#14532D]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Harvest entry appended offline (pending_sync)</p>
                  <p className="mt-0.5 font-mono text-xs">
                    record_id: {savedRecordId}
                  </p>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={!selectedCitizen || isSaving}
              className="w-full min-h-[52px] rounded-xl bg-[#14532D] px-6 py-3 text-base font-semibold text-white transition hover:bg-[#0F4022] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#8C9991] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D]"
            >
              {isSaving ? 'Appending Entry...' : 'Append Harvest Record'}
            </button>

            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-[#45524B]">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Append-only ledger: existing entries cannot be edited or deleted.</span>
            </p>
          </div>
        </form>

        {selectedCitizen && (
          <div className="rounded-2xl border border-[#D6DCD7] bg-white p-5 sm:p-6">
            <div className="flex items-baseline justify-between gap-2 border-b border-[#E6EBE7] pb-3">
              <h3 className="font-display text-lg font-bold text-[#111815]">
                History for {selectedCitizen.full_name}
              </h3>
              <span className="font-mono text-xs text-[#45524B] tabular-nums">
                {citizenHistory.length} entries
              </span>
            </div>

            {citizenHistory.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#45524B]">
                No harvest deliveries recorded yet for this citizen.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-[#E6EBE7]">
                {citizenHistory.map((entry) => (
                  <div
                    key={entry.record_id}
                    className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111815]">
                        {entry.crop_type}
                      </p>
                      <p className="mt-0.5 text-xs text-[#45524B] tabular-nums">
                        <span>{entry.weight_kg} kg</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ×
                        </span>
                        <span>{entry.unit_price_ugx.toLocaleString('en-UG')} UGX</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{entry.buyer_id}</span>
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#5B6961]">
                        {new Date(entry.timestamp).toLocaleString()} · {entry.sync_status}
                      </p>
                    </div>
                    <p className="font-mono text-base font-bold text-[#14532D] tabular-nums shrink-0">
                      {ugxFormatter.format(entry.total_ugx)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
