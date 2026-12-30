// Shared UI primitives, formatting and app context type.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { ApiResponse } from "./api";
import { api } from "./api";
import { translate, type DictKey, type Lang } from "./i18n";

export type Catalog = ApiResponse<typeof api, "getCatalog">;
export type Dashboard = ApiResponse<typeof api, "getDashboard">;
export type Pkg = Catalog["packages"][number];
export type Offer = Catalog["offers"][number];
export type Agency = Catalog["agencies"][number];
export type Tx = Dashboard["transactions"][number];
export type Subscription = Dashboard["subscriptions"][number];
export type AppUser = Dashboard["user"];
export type Settings = Dashboard["settings"];

export type Screen =
  | "home" | "offers" | "services" | "notifications" | "account"
  | "packages" | "recharge" | "consumption" | "fiveg" | "billing"
  | "support" | "agencies" | "developer" | "admin" | "transactions";

export interface NavParams { packageSlug?: string; offerSlug?: string }

export interface AppCtx {
  lang: Lang;
  t: (key: DictKey) => string;
  token: string;
  user: AppUser;
  settings: Settings;
  catalog: Catalog;
  dashboard: Dashboard;
  go: (screen: Screen, params?: NavParams) => void;
  toast: (message: string, kind?: "success" | "error") => void;
  refresh: () => void;
  setLang: (lang: Lang) => void;
  setTheme: (theme: Settings["theme"]) => void;
  logout: () => void;
}

export function localeOf(lang: Lang): string {
  return lang === "ar" ? "ar-DZ-u-nu-latn" : lang === "fr" ? "fr-DZ" : "en-GB";
}

export function fmtNum(lang: Lang, value: number, digits = 0): string {
  return new Intl.NumberFormat(localeOf(lang), {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(value);
}

export function fmtMoney(lang: Lang, value: number): string {
  // Bidi-isolate the grouped number so RTL layout never reorders its digits.
  const amount = fmtNum(lang, value, Number.isInteger(value) ? 0 : 2);
  return `⁦${amount}⁩ ${translate(lang, "da")}`;
}

export function fmtDate(lang: Lang, iso: string): string {
  return new Intl.DateTimeFormat(localeOf(lang), {
    timeZone: "Africa/Algiers", day: "numeric", month: "long", year: "numeric",
  }).format(new Date(iso));
}

export function fmtDateTime(lang: Lang, iso: string): string {
  return new Intl.DateTimeFormat(localeOf(lang), {
    timeZone: "Africa/Algiers", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
}

/** Pick the localized variant of a trilingual record field. */
export function pick(lang: Lang, ar: string, fr: string, en: string): string {
  const value = lang === "ar" ? ar : lang === "fr" ? fr : en;
  return value || ar || fr || en;
}

export function pkgName(lang: Lang, p: Pkg): string {
  return pick(lang, p.nameAr, p.nameFr, p.nameEn);
}
export function pkgDesc(lang: Lang, p: Pkg): string {
  return pick(lang, p.descAr, p.descFr, p.descEn);
}
export function subName(lang: Lang, s: Subscription): string {
  return pick(lang, s.packageNameAr, s.packageNameFr, s.packageNameEn);
}
export function txTitle(lang: Lang, tx: Tx): string {
  return pick(lang, tx.titleAr, tx.titleFr, tx.titleEn);
}

export function allowanceLabel(lang: Lang, value: number, unit: string): string {
  if (value < 0) return translate(lang, "unlimited");
  return `${fmtNum(lang, value, Number.isInteger(value) ? 0 : 1)} ${unit}`;
}

/**
 * Phone field display: exactly the digits the user typed — the field starts
 * completely empty (no placeholder digits, dots or "x"), and only the raw
 * digits are kept in state and sent to the server.
 */
export function phoneDisplayValue(raw: string): string {
  return raw.replace(/\D/g, "");
}

/** Recover the raw digits from an edited phone-field value. */
export function phoneRawFromInput(nextValue: string): string {
  let digits = nextValue.replace(/\D/g, "");
  // Accept a pasted/typed +213 international form as the local 0… number.
  if (digits.startsWith("213") && digits.length > 3) digits = `0${digits.slice(3)}`;
  return digits.slice(0, 10);
}

/**
 * A complete Algerian mobile number, matching the server's normalizePhone:
 * 10 digits starting 05, 06 or 07. Confirm buttons stay dimmed and disabled
 * until this is true, light up when it becomes true, and dim again if a
 * digit is deleted.
 */
export function isCompletePhone(raw: string): boolean {
  return /^0[567]\d{8}$/.test(raw.replace(/\D/g, ""));
}

/** Original app mark: signal waves over an emerald disc (no copied logo). */
export function Logo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="DZ MobilisCare Experience">
      <defs>
        <linearGradient id="logo-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#00582e" />
          <stop offset="100%" stopColor="#19b85c" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="18" fill="url(#logo-grad)" />
      <circle cx="32" cy="40" r="4.5" fill="#fff" />
      <path d="M22 32a14 14 0 0 1 20 0" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <path d="M15.5 24.5a24 24 0 0 1 33 0" fill="none" stroke="#b9f0cd" strokeWidth="4" strokeLinecap="round" opacity="0.85" />
      <path d="M24 48h16" stroke="#7ac74f" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function AnimatedNumber({ value, format }: { value: number; format: (v: number) => string }) {
  const [display, setDisplay] = useState(0);
  const raf = useRef<number>(0);
  useEffect(() => {
    const start = performance.now();
    const from = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 900);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (value - from) * eased);
      if (progress < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [value]);
  return <span>{format(display)}</span>;
}

export function ProgressRing({
  fraction, size = 132, stroke = 12, children,
}: {
  fraction: number; size?: number; stroke?: number; children?: ReactNode;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, fraction));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke="rgba(255,255,255,0.22)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke="#9be15d" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
          style={{ transition: "stroke-dashoffset 1s cubic-bezier(0.22,1,0.36,1)" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        {children}
      </div>
    </div>
  );
}

export function Sheet({
  open, title, onClose, children, closeLabel,
}: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; closeLabel: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label={closeLabel} onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />
      <div className="sheet-in relative w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--surface)] p-5 pb-safe shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button type="button" aria-label={closeLabel} onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-2)] border border-[var(--border)]">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-7 flex items-center justify-between gap-3">
      <h2 className="text-lg font-extrabold">{children}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-10 text-center text-[var(--dim)]">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--accent)]">
        {icon}
      </div>
      <p className="font-semibold">{text}</p>
    </div>
  );
}

export function DemoBadge({ lang }: { lang: Lang }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--amber)]/20 px-3 py-1 text-xs font-extrabold text-[var(--text)] border border-[var(--amber)]/50">
      <span className="h-2 w-2 rounded-full bg-[var(--amber)]" />
      {translate(lang, "demoBadge")}
    </span>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p role="alert" className="mt-1.5 text-sm font-semibold text-[var(--danger)]">{message}</p>;
}

// ---------------------------------------------------------------------------
// Download helpers (receipt / invoice PDF generated locally, Latin labels)
// ---------------------------------------------------------------------------

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function pdfEscape(text: string): string {
  return text.replace(/[^\x20-\x7E]/g, "").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** Minimal single-page PDF with text lines (title first, larger). */
export function makeTextPdf(title: string, lines: string[]): Blob {
  const content: string[] = ["BT /F1 20 Tf 56 780 Td", `(${pdfEscape(title)}) Tj`, "ET"];
  let y = 736;
  for (const line of lines) {
    content.push(`BT /F1 12 Tf 56 ${y} Td (${pdfEscape(line)}) Tj ET`);
    y -= 22;
  }
  const stream = content.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

export function downloadTextFile(text: string, filename: string): void {
  downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), filename);
}
