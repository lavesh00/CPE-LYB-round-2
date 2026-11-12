import { Camera, RefreshCw, SwitchCamera } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Dialog, Notice } from './ui';

/** True when this browser can open a live camera (needs https or localhost). */
export const canUseCamera = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

/**
 * Live camera capture. Opens the device camera in a dialog, lets the user frame
 * the plastic and take the shot, then hands back a JPEG File exactly like a
 * normal upload, so the same validation and AI flow applies.
 */
export function CameraCapture({ open, onClose, onCapture }: { open: boolean; onClose: () => void; onCapture: (f: File) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [multiple, setMultiple] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setReady(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stop();
      return;
    }
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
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
        const devices = await navigator.mediaDevices.enumerateDevices();
        setMultiple(devices.filter((d) => d.kind === 'videoinput').length > 1);
      } catch (e) {
        const name = (e as DOMException)?.name;
        setError(
          name === 'NotAllowedError'
            ? 'Camera permission was blocked. Allow camera access for this site in your browser, or use "Upload photo".'
            : name === 'NotFoundError'
              ? 'No camera was found on this device. Use "Upload photo" instead.'
              : 'The camera could not be opened. Use "Upload photo" instead.',
        );
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [open, facing, stop]);

  const shoot = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    c.toBlob(
      (blob) => {
        if (!blob) return;
        onCapture(new File([blob], `capture-${Date.now()}.jpg`, { type: 'image/jpeg' }));
        stop();
        onClose();
      },
      'image/jpeg',
      0.92,
    );
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        stop();
        onClose();
      }}
      title="Take a photo of the plastic"
      wide
      footer={
        <>
          {multiple && (
            <Button variant="ghost" icon={<SwitchCamera className="h-4 w-4" />} onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}>
              Switch camera
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={<Camera className="h-4 w-4" />} disabled={!ready} onClick={shoot}>
            Capture
          </Button>
        </>
      }
    >
      {error ? (
        <Notice tone="amber" title="Camera not available" icon={<RefreshCw className="h-4 w-4" />}>
          {error}
        </Notice>
      ) : (
        <div className="relative rounded-lg overflow-hidden bg-black aspect-[4/3]">
          <video ref={videoRef} playsInline muted className="h-full w-full object-cover" aria-label="Camera preview" />
          {!ready && <div className="absolute inset-0 grid place-items-center text-sm text-white/80">Starting camera…</div>}
          <div className="pointer-events-none absolute inset-6 border-2 border-white/60 rounded-lg" aria-hidden />
        </div>
      )}
      <p className="text-[12px] text-muted mt-3">Fill the frame with one kind of plastic. Keep people and documents out of the shot.</p>
    </Dialog>
  );
}
