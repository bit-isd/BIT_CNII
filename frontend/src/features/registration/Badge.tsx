import { forwardRef, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Logo } from '@/components/brand';
import { formatDate, formatTime } from '@/lib/utils';
import type { Confirmation } from '@/types';

export function verificationUrl(token: string) {
  return `${window.location.origin}/verify/${encodeURIComponent(token)}`;
}

export function useQrDataUrl(value: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { errorCorrectionLevel: 'M', margin: 1, width: 480, color: { dark: '#0f172a', light: '#ffffff' } })
      .then((u) => alive && setUrl(u))
      .catch(() => alive && setUrl(null));
    return () => {
      alive = false;
    };
  }, [value]);
  return url;
}

/**
 * Digital registration badge. Sized from the viewport so the whole badge fits on one phone screen
 * without scrolling (width ≤ 92vw and height ≤ ~78dvh at an A6-like 105:148 ratio). Typography uses
 * container-query units so it scales with the badge. Always rendered in light colours for printing.
 */
export const Badge = forwardRef<HTMLDivElement, { data: Confirmation }>(({ data }, ref) => {
  const qr = useQrDataUrl(verificationUrl(data.token));
  const name = [data.title, data.fullName].filter(Boolean).join(' ');
  return (
    <div
      ref={ref}
      id="print-badge"
      data-testid="badge"
      className="mx-auto flex flex-col overflow-hidden rounded-2xl bg-white text-slate-900 shadow-xl ring-1 ring-black/5"
      style={{ width: 'min(92vw, 380px, calc(78dvh * 105 / 148))', aspectRatio: '105 / 148', containerType: 'inline-size' }}
    >
      {/* Header band */}
      <div className="flex items-center justify-between bg-[#0B6B3A] px-[5cqw] py-[3.5cqw] text-white">
        <div className="flex items-center gap-[2cqw] rounded-full bg-white px-[1.6cqw] py-[1.2cqw]">
          <Logo which="ogun" size={30} className="!h-[8.5cqw] !w-[8.5cqw]" />
          <Logo which="bit" size={30} className="!h-[8.5cqw] !w-[8.5cqw]" />
          <Logo which="ncc" size={30} className="!h-[8.5cqw] !w-[8.5cqw]" />
        </div>
        <div className="text-right leading-tight">
          <div className="font-extrabold tracking-wide" style={{ fontSize: '5cqw' }}>{data.event.shortTitle}</div>
          <div className="font-semibold uppercase text-[#E8C95A]" style={{ fontSize: '2.8cqw', letterSpacing: '0.12em' }}>Delegate badge</div>
        </div>
      </div>
      <div className="h-[1.2cqw] bg-[#C9A227]" />

      <div className="flex flex-1 flex-col items-center px-[6cqw] pt-[3.5cqw] text-center">
        <p className="line-clamp-3 font-semibold leading-snug text-slate-700" style={{ fontSize: '3.3cqw' }}>{data.event.title}</p>

        <p className="mt-[3.5cqw] font-semibold uppercase text-[#0B6B3A]" style={{ fontSize: '2.9cqw', letterSpacing: '0.2em' }}>Participant</p>
        <p className="mt-[1cqw] font-extrabold leading-tight" style={{ fontSize: name.length > 28 ? '6cqw' : '7.4cqw' }} data-testid="badge-name">{name}</p>

        <div className="mt-[3cqw] rounded-lg border-2 border-[#0B6B3A] px-[4cqw] py-[1.4cqw]">
          <p className="font-semibold uppercase text-slate-500" style={{ fontSize: '2.4cqw', letterSpacing: '0.15em' }}>Registration No.</p>
          <p className="font-mono font-black tracking-wider text-slate-900" style={{ fontSize: '7cqw' }} data-testid="badge-regno">{data.registrationNumber}</p>
        </div>

        <div className="mt-[3cqw] flex flex-1 items-center justify-center">
          {qr ? (
            <img src={qr} alt={`QR code to verify registration ${data.registrationNumber}`} className="aspect-square w-[38cqw] rounded-md" />
          ) : (
            <div className="aspect-square w-[38cqw] animate-pulse rounded-md bg-slate-100" aria-hidden />
          )}
        </div>

        <p className="font-semibold text-slate-800" style={{ fontSize: '3.2cqw' }}>
          {formatDate(data.event.startsAt, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })} · {formatTime(data.event.startsAt)}
        </p>
        <p className="text-slate-600" style={{ fontSize: '2.9cqw' }}>{data.event.venueName}, Abeokuta</p>
      </div>

      <div className="mt-[2.5cqw] bg-slate-50 px-[5cqw] py-[2.4cqw] text-center text-slate-600" style={{ fontSize: '2.45cqw', lineHeight: 1.35 }}>
        {data.event.hostStatement}
      </div>
    </div>
  );
});
Badge.displayName = 'Badge';
