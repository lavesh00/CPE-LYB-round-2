import jsQR from 'jsqr';
import { ImageUp, RefreshCw, ScanLine, SwitchCamera } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { canUseCamera } from './CameraCapture';
import { Button, Dialog, Notice } from './ui';

/** Reads a QR code out of raw pixels. Returns the text, or null when none is found. */
function decode(data: ImageData): string | null {
  const r = jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' });
  return r?.data ? r.data : null;
}

async function decodeFile(file: File): Promise<string | null> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return decode(ctx.getImageData(0, 0, c.width, c.height));
}

/**
 * Scan a batch label. Uses the live camera when the browser allows it (https or localhost),
 * and always offers a photo of the label as a fallback. Calls onScan with the raw QR text.
 */
export function QrScanner({ open, onClose, onScan }: { open: boolean; onClose: () => void; onScan: (text: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [multiple, setMultiple] = useState(false);
  const done = useRef(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setReady(false);
  }, []);

  const finish = useCallback(
    (text: string) => {
      if (done.current) return;
      done.current = true;
      stop();
      onScan(text);
      onClose();
    },
    [onClose, onScan, stop],
  );

  useEffect(() => {
    if (!open) {
      stop();
      return;
    }
    done.current = false;
    setNote(null);
    if (!canUseCamera()) {
      setError('Live scanning needs a secure page (https or localhost). Use "Scan from a photo" instead.');
      return;
    }
    let cancelled = false;
    let raf = 0;
    setError(null);
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play().catch(() => undefined);
        }
        setReady(true);
        navigator.mediaDevices.enumerateDevices().then((d) => !cancelled && setMultiple(d.filter((x) => x.kind === 'videoinput').length > 1));

        const canvas = (canvasRef.current ??= document.createElement('canvas'));
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        let last = 0;
        const tick = (now: number) => {
          if (cancelled || done.current) return;
          raf = requestAnimationFrame(tick);
          if (now - last < 120) return; // about 8 scans a second is plenty
          last = now;
          const video = videoRef.current;
          if (!video || video.readyState < 2 || !video.videoWidth) return;
          const scale = Math.min(1, 720 / video.videoWidth);
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const text = decode(ctx.getImageData(0, 0, canvas.width, canvas.height));
          if (text) finish(text);
        };
        raf = requestAnimationFrame(tick);
      } catch (e) {
        const name = (e as DOMException)?.name;
        setError(
          name === 'NotAllowedError'
            ? 'Camera permission was blocked. Allow camera access for this site, or use "Scan from a photo".'
            : name === 'NotFoundError'
              ? 'No camera was found on this device. Use "Scan from a photo" instead.'
              : 'The camera could not be opened. Use "Scan from a photo" instead.',
        );
      }
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stop();
    };
  }, [open, facing, stop, finish]);

  const fromFile = async (f: File | undefined) => {
    if (!f) return;
    setNote(null);
    try {
      const text = await decodeFile(f);
      if (text) finish(text);
      else setNote('No QR code was found in that photo. Try a closer, sharper picture of the label.');
    } catch {
      setNote('That file could not be read as an image.');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        stop();
        onClose();
      }}
      title="Scan the batch QR label"
      wide
      footer={
        <>
          {multiple && (
            <Button variant="ghost" icon={<SwitchCamera className="h-4 w-4" />} onClick={() => setFacing((x) => (x === 'environment' ? 'user' : 'environment'))}>
              Switch camera
            </Button>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a photo of the QR label" onChange={(e) => fromFile(e.target.files?.[0])} />
          <Button variant="secondary" icon={<ImageUp className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>
            Scan from a photo
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      {error ? (
        <Notice tone="amber" title="Live scanning is not available" icon={<RefreshCw className="h-4 w-4" />}>
          {error}
        </Notice>
      ) : (
        <div className="relative rounded-lg overflow-hidden bg-black aspect-[4/3]">
          <video ref={videoRef} playsInline muted className="h-full w-full object-cover" aria-label="Camera preview for scanning" />
          {!ready && <div className="absolute inset-0 grid place-items-center text-sm text-white/80">Starting camera…</div>}
          <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
            <div className="relative h-[58%] aspect-square rounded-lg border-2 border-white/70">
              <span className="absolute inset-x-2 h-0.5 bg-[#7fd1a3] shadow-[0_0_12px_#7fd1a3] scan-line" />
            </div>
          </div>
        </div>
      )}
      {note && (
        <p className="mt-3 text-[13px] text-amber" role="status">
          {note}
        </p>
      )}
      <p className="text-[12px] text-muted mt-3 flex items-center gap-1.5">
        <ScanLine className="h-3.5 w-3.5" /> Hold the printed label inside the square. It opens the batch as soon as the code is read.
      </p>
    </Dialog>
  );
}
