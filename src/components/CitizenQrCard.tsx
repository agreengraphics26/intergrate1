import { ArrowRight, Download, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import type { CitizenRecord } from '../types/domain';
import { formatHashPreview } from '../utils/cryptoId';

interface CitizenQrCardProps {
  citizen: CitizenRecord;
  onLogHarvest?: (userId: string) => void;
}

export function CitizenQrCard({ citizen, onLogHarvest }: CitizenQrCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');

  // Security invariant: QR payload contains ONLY citizen.user_id (USR-UG-XXXXXX).
  // Plain-text NIN, Refugee ID, TIN, and phone numbers are never embedded.
  useEffect(() => {
    let active = true;
    setQrError('');

    QRCode.toDataURL(citizen.user_id, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#111815',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrError('Could not render QR code image.');
      });

    return () => {
      active = false;
    };
  }, [citizen.user_id]);

  const handleDownloadCard = async () => {
    if (!qrDataUrl) return;

    const canvas = document.createElement('canvas');
    const width = 640;
    const height = 860;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // White high-contrast card background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Top identity band
    ctx.fillStyle = '#14532D';
    ctx.fillRect(0, 0, width, 112);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.fillText('Intergrate', 40, 58);

    ctx.fillStyle = '#D1FAE5';
    ctx.font = '18px system-ui, -apple-system, sans-serif';
    ctx.fillText('Uganda Citizen Identity Card', 40, 88);

    // Border frame
    ctx.strokeStyle = '#111815';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, width - 4, height - 4);

    // QR Code image centered
    const qrImg = new Image();
    qrImg.src = qrDataUrl;
    await new Promise<void>((resolve) => {
      qrImg.onload = () => resolve();
      qrImg.onerror = () => resolve();
    });
    const qrSize = 360;
    const qrX = (width - qrSize) / 2;
    ctx.drawImage(qrImg, qrX, 150, qrSize, qrSize);

    // USR-UG-XXXXXX ID
    ctx.fillStyle = '#111815';
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(citizen.user_id, width / 2, 570);

    // Citizen name and location
    ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(citizen.full_name.slice(0, 32), width / 2, 636);

    ctx.fillStyle = '#45524B';
    ctx.font = '22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${citizen.village}, ${citizen.district}`, width / 2, 680);

    // Divider line
    ctx.strokeStyle = '#D6DCD7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 725);
    ctx.lineTo(width - 40, 725);
    ctx.stroke();

    // Privacy footer note
    ctx.fillStyle = '#45524B';
    ctx.font = '16px system-ui, -apple-system, sans-serif';
    ctx.fillText('QR stores reference ID only. No NIN, Refugee ID, or TIN embedded.', width / 2, 766);

    ctx.font = '15px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      `Issued ${new Date(citizen.created_at).toISOString().slice(0, 10)} · ${citizen.primary_id_type} verified by hash`,
      width / 2,
      804
    );

    const link = document.createElement('a');
    link.download = `${citizen.user_id}-card.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      <article className="print-card-only overflow-hidden rounded-2xl border-2 border-[#111815] bg-white">
        <div className="bg-[#14532D] px-6 py-4 text-white">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-xl font-bold tracking-tight">Intergrate</h3>
            <span className="font-mono text-xs text-[#D1FAE5]">UG · Phase 1</span>
          </div>
          <p className="mt-0.5 text-xs text-[#E7F5EC]">Citizen Identity Reference Card</p>
        </div>

        <div className="flex flex-col items-center px-6 py-6 text-center">
          <div className="flex h-52 w-52 items-center justify-center rounded-xl border border-[#D6DCD7] bg-white p-2">
            {qrError ? (
              <p className="text-xs font-medium text-[#B91C1C]">{qrError}</p>
            ) : qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code containing only ${citizen.user_id}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <span className="text-xs text-[#45524B]">Generating QR...</span>
            )}
          </div>

          <p className="mt-4 font-mono text-2xl font-bold tracking-wide text-[#111815] tabular-nums">
            {citizen.user_id}
          </p>

          <p className="mt-2 text-lg font-bold text-[#111815]">{citizen.full_name}</p>
          <p className="mt-0.5 text-sm text-[#45524B]">
            {citizen.village} · {citizen.district}
          </p>

          <div className="mt-5 w-full border-t border-[#E6EBE7] pt-3 text-left text-xs text-[#45524B]">
            <div className="flex items-center justify-between gap-2">
              <span>QR Payload</span>
              <span className="font-mono font-semibold text-[#111815]">{citizen.user_id}</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span>{citizen.primary_id_type === 'NIN' ? 'NIN SHA-256' : 'Refugee ID SHA-256'}</span>
              <span className="font-mono">{formatHashPreview(citizen.primary_id_hash)}</span>
            </div>
            {citizen.tin_hash && (
              <div className="mt-1 flex items-center justify-between gap-2">
                <span>TIN SHA-256</span>
                <span className="font-mono">{formatHashPreview(citizen.tin_hash)}</span>
              </div>
            )}
            <p className="mt-2 text-[11px] leading-snug text-[#45524B]">
              Plain-text NIN, Refugee ID, and TIN are never stored or encoded in this QR card.
            </p>
          </div>
        </div>
      </article>

      <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => void handleDownloadCard()}
          disabled={!qrDataUrl}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#14532D] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#0F4022] active:scale-[0.98] disabled:opacity-50"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Download Card</span>
        </button>

        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#111815] bg-white px-4 py-3 text-sm font-semibold text-[#111815] transition hover:bg-[#F0F2F0] active:scale-[0.98]"
        >
          <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Print Card</span>
        </button>
      </div>

      {onLogHarvest && (
        <button
          type="button"
          onClick={() => onLogHarvest(citizen.user_id)}
          className="no-print inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#14532D] bg-[#EEF6F0] px-4 py-3 text-sm font-semibold text-[#14532D] transition hover:bg-[#DFEDE3] active:scale-[0.98]"
        >
          <span>Log Harvest for {citizen.user_id}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
