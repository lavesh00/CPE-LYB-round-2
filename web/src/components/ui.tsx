import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import {
  ButtonHTMLAttributes,
  createContext,
  forwardRef,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { STATUS_LABEL, STATUS_TONE, Tone } from '../lib/format';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

// ------------------------------------------------------------------ Button
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-white hover:bg-accent-strong dark:text-[#06140d] border border-transparent',
  secondary: 'bg-surface text-ink border border-line hover:border-ink/30 hover:bg-sunken/60',
  ghost: 'text-ink2 hover:bg-sunken border border-transparent',
  danger: 'bg-surface text-danger border border-danger/40 hover:bg-danger-soft',
};
export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode }
>(function Button({ variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 font-medium rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        size === 'sm' && 'h-8 px-3 text-[13px]',
        size === 'md' && 'h-10 px-4 text-sm',
        size === 'lg' && 'h-12 px-5 text-[15px]',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

// ------------------------------------------------------------------ Card
export function Card({ className, children, as: As = 'section' }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article' }) {
  return <As className={cx('bg-surface border border-line rounded-lg shadow-card', className)}>{children}</As>;
}
export function CardHeader({ title, subtitle, action, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-line', className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold leading-tight">{title}</h2>
        {subtitle && <p className="text-[13px] text-muted mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

// ------------------------------------------------------------------ Badges
const TONES: Record<Tone, string> = {
  neutral: 'bg-sunken text-ink2 border-line',
  accent: 'bg-accent-soft text-accent-strong border-accent/25',
  amber: 'bg-amber-soft text-amber border-amber/30',
  danger: 'bg-danger-soft text-danger border-danger/30',
  info: 'bg-info-soft text-info border-info/25',
};
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 h-6 px-2 rounded text-[12px] font-medium border whitespace-nowrap', TONES[tone], className)}>
      {children}
    </span>
  );
}
export function StatusPill({ status }: { status: string }) {
  const tone = STATUS_TONE[status] ?? 'neutral';
  return (
    <Badge tone={tone}>
      <span className={cx('h-1.5 w-1.5 rounded-full', tone === 'neutral' ? 'bg-muted' : 'bg-current')} aria-hidden />
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}
export function SampleTag() {
  return (
    <span title="Fictional demonstration record" className="inline-flex items-center h-5 px-1.5 rounded text-[10px] font-semibold tracking-wider uppercase text-muted border border-dashed border-line">
      Sample
    </span>
  );
}

// ------------------------------------------------------------------ Form fields
export function Field({ label, hint, error, children, htmlFor, required }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor?: string; required?: boolean }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-ink2">
        {label}
        {required && <span className="text-danger" aria-hidden> *</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[12px] text-danger flex items-center gap-1" role="alert">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
const inputBase =
  'w-full h-10 px-3 rounded bg-surface border border-line text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-sunken';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input({ className, invalid, ...p }, ref) {
  return <input ref={ref} aria-invalid={invalid || undefined} className={cx(inputBase, invalid && 'border-danger', className)} {...p} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, ...p }, ref) {
  return <select ref={ref} className={cx(inputBase, 'pr-8', className)} {...p} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cx(inputBase, 'h-auto py-2 min-h-[80px]', className)} {...p} />;
});

// ------------------------------------------------------------------ States
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton rounded', className)} aria-hidden />;
}
export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5" role="status" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className={cx('h-4', i % 3 === 0 ? 'w-2/3' : i % 3 === 1 ? 'w-full' : 'w-5/6')} />
      ))}
    </div>
  );
}
export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center px-6 py-10">
      {icon && <div className="h-11 w-11 rounded-full bg-sunken grid place-items-center text-muted mb-3">{icon}</div>}
      <p className="font-medium">{title}</p>
      {body && <p className="text-[13px] text-muted mt-1 max-w-sm">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="flex items-start gap-3 m-5 p-4 rounded border border-danger/30 bg-danger-soft text-danger" role="alert">
      <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden />
      <div className="flex-1 text-sm">
        <p className="font-medium">Could not load this</p>
        <p className="opacity-90">{error instanceof Error ? error.message : 'Unexpected error'}</p>
      </div>
      {retry && (
        <Button size="sm" variant="secondary" onClick={retry}>
          Retry
        </Button>
      )}
    </div>
  );
}
export function Notice({ tone = 'info', title, children, icon }: { tone?: Tone; title?: ReactNode; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className={cx('flex gap-3 p-3.5 rounded border text-sm', TONES[tone])}>
      <span className="shrink-0 mt-0.5">{icon ?? (tone === 'danger' || tone === 'amber' ? <AlertTriangle className="h-4 w-4" /> : <Info className="h-4 w-4" />)}</span>
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="opacity-95 [&_p]:mt-1">{children}</div>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Layout bits
export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: ReactNode; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
      <div className="min-w-0">
        {eyebrow && <div className="label-caps mb-1.5">{eyebrow}</div>}
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-muted mt-1 text-[14px] max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
export function KV({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="label-caps">{label}</dt>
      <dd className={cx('mt-1 text-[14px] text-ink', mono && 'num')}>{children}</dd>
    </div>
  );
}
export function StatTile({ label, value, sub, tone, icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'accent' | 'default'; icon?: ReactNode }) {
  return (
    <div className={cx('rounded-lg border p-4 min-w-0', tone === 'accent' ? 'bg-rail text-rail-ink border-rail' : 'bg-surface border-line shadow-card')}>
      <div className="flex items-center justify-between gap-2">
        <span className={cx('label-caps', tone === 'accent' && '!text-rail-ink/70')}>{label}</span>
        {icon && <span className={tone === 'accent' ? 'text-[#7fd1a3]' : 'text-muted'}>{icon}</span>}
      </div>
      <div className={cx('num text-[26px] font-medium mt-2 leading-none', tone === 'accent' && 'text-white')}>{value}</div>
      {sub && <div className={cx('text-[12px] mt-2', tone === 'accent' ? 'text-rail-ink/70' : 'text-muted')}>{sub}</div>}
    </div>
  );
}
export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode; count?: number }[] }) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-line overflow-x-auto">
      {items.map((it) => (
        <button
          key={it.value}
          role="tab"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={cx(
            'h-10 px-3 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors',
            value === it.value ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {it.label}
          {it.count !== undefined && <span className="num ml-1.5 text-[12px] text-muted">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Dialog
export function Dialog({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={onClose}
      aria-labelledby={id}
      className={cx('bg-surface text-ink rounded-lg border border-line p-0 shadow-lift w-[calc(100%-32px)]', wide ? 'max-w-2xl' : 'max-w-md')}
    >
      {open && (
        <div className="fade-in">
          <div className="flex items-center justify-between px-5 py-4 border-b border-line">
            <h2 id={id} className="font-semibold">
              {title}
            </h2>
            <button onClick={onClose} className="p-1 rounded text-muted hover:text-ink" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="px-5 py-4 max-h-[70vh] overflow-y-auto">{children}</div>
          {footer && <div className="px-5 py-3 border-t border-line flex justify-end gap-2 bg-sunken/40">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

// ------------------------------------------------------------------ Toasts
type ToastT = { id: number; tone: 'success' | 'error'; text: string };
const ToastCtx = createContext<(tone: ToastT['tone'], text: string) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastT[]>([]);
  const push = useCallback((tone: ToastT['tone'], text: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, tone, text }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), tone === 'error' ? 7000 : 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:w-96" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            className={cx(
              'fade-in flex items-start gap-2.5 rounded-lg border px-4 py-3 shadow-lift text-sm',
              t.tone === 'success' ? 'bg-surface border-accent/40' : 'bg-surface border-danger/40',
            )}
            role={t.tone === 'error' ? 'alert' : 'status'}
          >
            {t.tone === 'success' ? <CheckCircle2 className="h-4 w-4 text-accent mt-0.5 shrink-0" /> : <AlertTriangle className="h-4 w-4 text-danger mt-0.5 shrink-0" />}
            <span className="flex-1">{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ------------------------------------------------------------------ Table helpers
export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('overflow-x-auto', className)}>
      <table className="w-full text-sm border-collapse">{children}</table>
    </div>
  );
}
export const Th = ({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) => (
  <th className={cx('label-caps font-semibold text-left px-4 py-2.5 border-b border-line bg-sunken/50 whitespace-nowrap', right && 'text-right', className)}>{children}</th>
);
export const Td = ({ children, right, mono, className }: { children?: ReactNode; right?: boolean; mono?: boolean; className?: string }) => (
  <td className={cx('px-4 py-3 border-b border-line/70 align-middle', right && 'text-right', mono && 'num', className)}>{children}</td>
);
