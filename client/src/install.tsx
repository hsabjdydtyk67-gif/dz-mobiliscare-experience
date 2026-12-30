// Install (PWA) card: uses the browser's beforeinstallprompt when the
// browser offers it, otherwise shows simple per-platform instructions,
// and reports when the app is already installed (standalone display).
import { useEffect, useState } from "react";
import { CheckCircle2, Download, Monitor, Share2, Smartphone } from "lucide-react";
import type { DictKey } from "./i18n";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const READY_EVENT = "dzmc-install-ready";
let deferredPrompt: BeforeInstallPromptEvent | null = null;

/** Call once at startup (before React renders) so an early
 *  beforeinstallprompt is not lost during the splash screen. */
export function captureInstallPrompt(): void {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event(READY_EVENT));
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    window.dispatchEvent(new Event(READY_EVENT));
  });
}

function isStandalone(): boolean {
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

export function InstallCard({ t }: { t: (key: DictKey) => string }) {
  const [canPrompt, setCanPrompt] = useState<boolean>(deferredPrompt !== null);
  const [installed, setInstalled] = useState<boolean>(() => isStandalone());
  const [showHow, setShowHow] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sync = () => {
      setCanPrompt(deferredPrompt !== null);
      setInstalled(isStandalone());
    };
    sync();
    window.addEventListener(READY_EVENT, sync);
    const media = window.matchMedia("(display-mode: standalone)");
    media.addEventListener("change", sync);
    return () => {
      window.removeEventListener(READY_EVENT, sync);
      media.removeEventListener("change", sync);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) {
      setShowHow(true);
      return;
    }
    setBusy(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        deferredPrompt = null;
        setCanPrompt(false);
        setInstalled(true);
      } else {
        setShowHow(true);
      }
    } catch {
      setShowHow(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={t("installTitle")} className="card p-4">
      <div className="flex items-center gap-3.5">
        <span
          className="flex shrink-0 items-center justify-center rounded-2xl p-3 text-white"
          style={{ background: "linear-gradient(135deg,var(--accent-deep),var(--accent))" }}
        >
          <Download size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-extrabold">{t("installTitle")}</h2>
          <p className="mt-0.5 text-sm font-semibold leading-snug text-[var(--dim)]">
            {installed ? t("installInstalled") : t("installDesc")}
          </p>
        </div>
        {installed ? (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-3 py-2 text-sm font-extrabold text-[var(--accent)]">
            <CheckCircle2 size={18} />
            {t("installInstalled")}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => void install()}
            disabled={busy}
            className="btn-primary shrink-0 px-4 py-2.5 text-sm"
          >
            {t("installButton")}
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => setShowShare((v) => !v)}
        aria-expanded={showShare}
        className="btn-ghost mt-3.5 flex w-full items-center justify-center gap-2 py-2.5 text-sm"
      >
        <Share2 size={18} />
        {t("shareButton")}
      </button>
      {showShare && (
        <ol className="fade-up mt-3 flex list-decimal flex-col gap-2 rounded-2xl bg-[var(--surface-2)] p-4 ps-9 text-sm font-semibold leading-relaxed text-[var(--dim)]">
          <li>{t("shareStep1")}</li>
          <li>{t("shareStep2")}</li>
          <li>{t("shareStep3")}</li>
        </ol>
      )}

      {!installed && (showHow || !canPrompt) && (
        <div className="fade-up mt-4 rounded-2xl bg-[var(--surface-2)] p-4">
          <p className="mb-2.5 text-sm font-extrabold">{t("installHow")}</p>
          <ul className="flex flex-col gap-2.5 text-sm font-semibold leading-relaxed text-[var(--dim)]">
            <li className="flex items-start gap-2.5">
              <Smartphone size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" />
              <span>{t("installAndroid")}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Smartphone size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" />
              <span>{t("installIphone")}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Monitor size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" />
              <span>{t("installDesktop")}</span>
            </li>
          </ul>
        </div>
      )}
    </section>
  );
}
