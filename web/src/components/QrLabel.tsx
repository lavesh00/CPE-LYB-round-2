import { Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { kg, shortDate } from '../lib/format';
import type { PlasticType } from '../lib/types';
import { ResinChip } from './domain';
import { Button } from './ui';

export const traceUrl = (token: string) => `${window.location.origin}/trace/${token}`;

/** Printable bale tag: the QR opens the public chain-of-custody page. */
export function QrLabel({ token, code, type, totalKg, collector, createdAt }: { token: string; code: string; type: PlasticType; totalKg: number; collector?: string; createdAt: string }) {
  const [svg, setSvg] = useState('');
  const url = traceUrl(token);
  useEffect(() => {
    QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#10231C', light: '#00000000' } })
      .then(setSvg)
      .catch(() => setSvg(''));
  }, [url]);
  return (
    <div>
      <div className="print-area ticket border border-line rounded-lg p-5 flex gap-5 items-center max-w-md">
        <div className="h-32 w-32 shrink-0 bg-white rounded p-2" role="img" aria-label={`QR code linking to ${url}`} dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="min-w-0 space-y-2">
          <div className="label-caps">CPE batch · chain of custody</div>
          <div className="num text-[18px] font-semibold break-all">{code}</div>
          <ResinChip type={type} />
          <div className="text-[13px] text-ink2 num">
            {kg(totalKg)} · {shortDate(createdAt)}
          </div>
          {collector && <div className="text-[12px] text-muted">{collector}</div>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        <Button size="sm" variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
          Print label
        </Button>
        <a href={`/trace/${token}`} target="_blank" rel="noreferrer" className="text-[13px] text-accent hover:underline">
          Open trace page
        </a>
      </div>
    </div>
  );
}
