import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell, CircleUserRound, Gift, Headset, Home,
  LayoutGrid, Moon, Package, Sun, Wallet, ChartColumn, CheckCircle2, AlertCircle,
} from "lucide-react";
import { SafeAreaTopScrim, setFailureNoticeText } from "@hatch/space-sdk/client";
import { api } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { errorText, translate, type DictKey, type Lang } from "./i18n";
import {
  AnimatedNumber, DemoBadge, Logo, ProgressRing, fmtDate,
  fmtMoney, fmtNum, isCompletePhone, phoneDisplayValue, phoneRawFromInput, pick, subName, txTitle,
  type AppCtx, type NavParams, type Screen, type Settings,
} from "./ui";
import {
  AccountScreen, AgenciesScreen, BillingScreen, ConsumptionScreen,
  DeveloperScreen, FiveGScreen, NotificationsScreen, OffersScreen,
  PackagesScreen, RechargeScreen, ServicesScreen, SupportScreen,
  TransactionsScreen, offerImage,
} from "./screens";
import { AdminScreen } from "./admin";
import { InstallCard } from "./install";

const TOKEN_KEY = "dzmc-token";
const LANG_KEY = "dzmc-lang";
const THEME_KEY = "dzmc-theme";

function storedLang(): Lang {
  const v = localStorage.getItem(LANG_KEY);
  return v === "fr" || v === "en" ? v : "ar";
}
function storedTheme(): Settings["theme"] {
  const v = localStorage.getItem(THEME_KEY);
  return v === "light" || v === "dark" ? v : "system";
}
function storedToken(): string {
  return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY) ?? "";
}

export function App() {
  const queryClient = useQueryClient();
  const [splash, setSplash] = useState(true);
  const [lang, setLangState] = useState<Lang>(storedLang);
  const [theme, setThemeState] = useState<Settings["theme"]>(storedTheme);
  const [token, setToken] = useState<string>(storedToken);
  const [screen, setScreen] = useState<Screen>("home");
  const [params, setParams] = useState<NavParams>({});
  const [toast, setToast] = useState<{ id: number; message: string; kind: "success" | "error" } | null>(null);
  const settingsSyncedFor = useRef<string>("");

  const t = useCallback((key: DictKey) => translate(lang, key), [lang]);

  useEffect(() => {
    const timer = setTimeout(() => setSplash(false), 900);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    localStorage.setItem(LANG_KEY, lang);
  }, [lang]);

  useEffect(() => {
    if (theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    setFailureNoticeText((_error, message) => {
      const code = message.trim();
      const key = `err_${code}` as DictKey;
      const localized = translate(lang, key);
      return localized === key ? translate(lang, "err_generic") : localized;
    });
  }, [lang]);

  const showToast = useCallback((message: string, kind: "success" | "error" = "success") => {
    setToast({ id: Date.now(), message, kind });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const catalog = useQuery({ queryKey: ["catalog"], queryFn: () => api.getCatalog({}) });
  const dashboard = useQuery({
    queryKey: ["dashboard", token],
    queryFn: () => api.getDashboard({ token }),
    enabled: Boolean(token),
  });

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    setToken("");
    setScreen("home");
    queryClient.removeQueries({ queryKey: ["dashboard"] });
  }, [queryClient]);

  useEffect(() => {
    if (dashboard.error && token) {
      const message = dashboard.error instanceof Error ? dashboard.error.message : "";
      if (message.includes("invalid_session") || message.includes("account_suspended")) {
        showToast(errorText(lang, dashboard.error), "error");
        clearSession();
      }
    }
  }, [dashboard.error, token, lang, showToast, clearSession]);

  // Adopt the account's saved language/theme once per session.
  useEffect(() => {
    if (dashboard.data && token && settingsSyncedFor.current !== token) {
      settingsSyncedFor.current = token;
      setLangState(dashboard.data.settings.language);
      setThemeState(dashboard.data.settings.theme);
    }
  }, [dashboard.data, token]);

  const saveSettings = useMutation({
    mutationFn: (args: { language?: Lang; theme?: Settings["theme"] }) =>
      api.updateSettings({ token, ...args }),
    onError: () => {},
  });

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    if (token) saveSettings.mutate({ language: next });
  }, [token, saveSettings]);

  const setTheme = useCallback((next: Settings["theme"]) => {
    setThemeState(next);
    if (token) saveSettings.mutate({ theme: next });
  }, [token, saveSettings]);

  const go = useCallback((next: Screen, nextParams: NavParams = {}) => {
    setScreen(next);
    setParams(nextParams);
    window.scrollTo({ top: 0 });
  }, []);

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["catalog"] });
  }, [queryClient]);

  const logout = useCallback(() => {
    if (token) void api.logout({ token }).catch(() => {});
    clearSession();
  }, [token, clearSession]);

  const onAuthenticated = useCallback((newToken: string, remember: boolean) => {
    if (remember) {
      localStorage.setItem(TOKEN_KEY, newToken);
      sessionStorage.removeItem(TOKEN_KEY);
    } else {
      sessionStorage.setItem(TOKEN_KEY, newToken);
      localStorage.removeItem(TOKEN_KEY);
    }
    settingsSyncedFor.current = "";
    setToken(newToken);
    setScreen("home");
  }, []);

  if (splash) return <SplashScreen lang={lang} />;

  const toastNode = toast ? (
    <div key={toast.id} role="status"
      className="toast-in fixed inset-x-4 bottom-24 z-[60] mx-auto flex max-w-md items-center gap-2.5 rounded-2xl px-4 py-3 font-bold text-white shadow-2xl sm:bottom-8"
      style={{ background: toast.kind === "success" ? "var(--accent-deep)" : "var(--danger)" }}>
      {toast.kind === "success" ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
      <span className="text-sm">{toast.message}</span>
    </div>
  ) : null;

  if (!token) {
    return (
      <>
        <AuthScreen lang={lang} t={t} setLang={setLang} theme={theme} setTheme={setTheme}
          onAuthenticated={onAuthenticated} toast={showToast} />
        {toastNode}
      </>
    );
  }

  if (catalog.isPending || dashboard.isPending) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--bg)]">
        <Logo size={72} />
        <p className="font-bold text-[var(--dim)]">{t("loading")}</p>
      </div>
    );
  }
  if (catalog.error || dashboard.error || !catalog.data || !dashboard.data) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--bg)] px-6 text-center">
        <Logo size={64} />
        <p className="font-bold">{errorText(lang, catalog.error ?? dashboard.error)}</p>
        <button type="button" className="btn-primary" onClick={() => { void catalog.refetch(); void dashboard.refetch(); }}>
          {t("confirm")}
        </button>
        <button type="button" className="btn-ghost" onClick={logout}>{t("logout")}</button>
      </div>
    );
  }

  const ctx: AppCtx = {
    lang, t, token,
    user: dashboard.data.user,
    settings: dashboard.data.settings,
    catalog: catalog.data,
    dashboard: dashboard.data,
    go, toast: showToast, refresh, setLang, setTheme, logout,
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-4 sm:px-6">
        {screen === "home" && <HomeScreen ctx={ctx} />}
        {screen === "offers" && <OffersScreen ctx={ctx} params={params} />}
        {screen === "services" && <ServicesScreen ctx={ctx} />}
        {screen === "notifications" && <NotificationsScreen ctx={ctx} />}
        {screen === "account" && <AccountScreen ctx={ctx} />}
        {screen === "packages" && <PackagesScreen ctx={ctx} params={params} />}
        {screen === "recharge" && <RechargeScreen ctx={ctx} />}
        {screen === "consumption" && <ConsumptionScreen ctx={ctx} />}
        {screen === "fiveg" && <FiveGScreen ctx={ctx} />}
        {screen === "billing" && <BillingScreen ctx={ctx} />}
        {screen === "support" && <SupportScreen ctx={ctx} />}
        {screen === "agencies" && <AgenciesScreen ctx={ctx} />}
        {screen === "developer" && <DeveloperScreen ctx={ctx} />}
        {screen === "admin" && <AdminScreen ctx={ctx} />}
        {screen === "transactions" && <TransactionsScreen ctx={ctx} />}
        <p className="mt-10 text-center text-xs font-semibold text-[var(--dim)]">
          {t("unofficial")} · {t("demoNote")}
        </p>
      </main>
      <BottomNav ctx={ctx} screen={screen} />
      {toastNode}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Splash
// ---------------------------------------------------------------------------

function SplashScreen({ lang }: { lang: Lang }) {
  const t = (key: DictKey) => translate(lang, key);
  return (
    <div className="hero-grad relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 text-center text-white"
      dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="wave-ring absolute h-56 w-56 rounded-full border-2 border-white/40" />
      <div className="wave-ring absolute h-56 w-56 rounded-full border-2 border-white/25" style={{ animationDelay: "0.7s" }} />
      <div className="splash-pulse relative">
        <Logo size={104} />
      </div>
      <h1 className="relative mt-7 text-3xl font-black tracking-tight" dir="ltr">{t("appName")}</h1>
      <p className="relative mt-2 text-base font-semibold text-white/85">{t("tagline")}</p>
      <div className="relative mt-10 h-1.5 w-44 overflow-hidden rounded-full bg-white/25">
        <div className="h-full w-1/2 rounded-full bg-[#9be15d]"
          style={{ animation: "shimmer 1.1s linear infinite", backgroundImage: "linear-gradient(90deg,transparent,#9be15d,transparent)", backgroundSize: "200% 100%" }} />
      </div>
      <p className="relative mt-6 max-w-sm text-xs font-semibold text-white/70">{t("unofficial")}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

type AuthMode = "login" | "register" | "recover";

function AuthScreen({
  lang, t, setLang, theme, setTheme, onAuthenticated, toast,
}: {
  lang: Lang;
  t: (key: DictKey) => string;
  setLang: (lang: Lang) => void;
  theme: Settings["theme"];
  setTheme: (theme: Settings["theme"]) => void;
  onAuthenticated: (token: string, remember: boolean) => void;
  toast: (message: string, kind?: "success" | "error") => void;
}) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [loginMethod, setLoginMethod] = useState<"otp" | "password">("otp");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [remember, setRemember] = useState(true);
  const [otpStep, setOtpStep] = useState<{ demoCode: string } | null>(null);
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState("");

  const fail = (error: unknown) => {
    const message = errorText(lang, error);
    setFieldError(message);
    toast(message, "error");
  };

  const requestOtp = useMutation({
    mutationFn: (purpose: "login" | "register" | "recover") =>
      api.requestOtp({ phone: phone.trim(), purpose }),
    onSuccess: (data) => { setOtpStep({ demoCode: data.demoCode }); setCode(""); setFieldError(""); },
    onError: fail,
  });
  const loginOtp = useMutation({
    mutationFn: () => api.loginWithOtp({ phone: phone.trim(), code: code.trim() }),
    onSuccess: (data) => onAuthenticated(data.token, remember),
    onError: fail,
  });
  const loginPassword = useMutation({
    mutationFn: () => api.loginWithPassword({ phone: phone.trim(), password }),
    onSuccess: (data) => onAuthenticated(data.token, remember),
    onError: fail,
  });
  const register = useMutation({
    mutationFn: () => api.register({
      name: name.trim(), phone: phone.trim(), email: email.trim(), password, code: code.trim(),
    }),
    onSuccess: (data) => onAuthenticated(data.token, remember),
    onError: fail,
  });
  const recover = useMutation({
    mutationFn: () => api.recoverPassword({ phone: phone.trim(), code: code.trim(), newPassword: password }),
    onSuccess: () => {
      toast(t("passwordChanged"));
      setMode("login"); setOtpStep(null); setPassword("");
    },
    onError: fail,
  });

  const busy = requestOtp.isPending || loginOtp.isPending || loginPassword.isPending
    || register.isPending || recover.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFieldError("");
    if (!phone.trim()) { setFieldError(t("requiredField")); return; }
    if (mode === "register" && !otpStep) {
      if (!name.trim()) { setFieldError(t("requiredField")); return; }
      if (password.length < 6) { setFieldError(t("passwordTooShort")); return; }
      requestOtp.mutate("register");
      return;
    }
    if (mode === "recover" && !otpStep) { requestOtp.mutate("recover"); return; }
    if (otpStep) {
      if (code.trim().length !== 6) { setFieldError(t("otpHint")); return; }
      if (mode === "login") loginOtp.mutate();
      else if (mode === "register") register.mutate();
      else {
        if (password.length < 6) { setFieldError(t("passwordTooShort")); return; }
        recover.mutate();
      }
      return;
    }
    // login without OTP step
    if (loginMethod === "otp") requestOtp.mutate("login");
    else {
      if (password.length < 6) { setFieldError(t("passwordTooShort")); return; }
      loginPassword.mutate();
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next); setOtpStep(null); setCode(""); setFieldError("");
  };

  const fillDemo = (demoPhone: string, demoPassword: string) => {
    setMode("login"); setLoginMethod("password"); setOtpStep(null);
    setPhone(demoPhone); setPassword(demoPassword); setFieldError("");
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)]" dir={lang === "ar" ? "rtl" : "ltr"}>
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-10 pt-6">
        <div className="flex items-center justify-between">
          <LanguageSwitcher lang={lang} setLang={setLang} />
          <button type="button" aria-label={t("theme")}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]">
            {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </div>

        <div className="fade-up mt-8 flex flex-col items-center text-center">
          <Logo size={84} />
          <h1 className="mt-4 text-2xl font-black" dir="ltr">{t("appName")}</h1>
          <p className="mt-1 font-semibold text-[var(--dim)]">{t("tagline")}</p>
          <div className="mt-3"><DemoBadge lang={lang} /></div>
        </div>

        <div className="card fade-up mt-7 p-5" style={{ animationDelay: "0.08s" }}>
          <h2 className="text-xl font-extrabold">
            {mode === "login" ? t("welcome") : mode === "register" ? t("register") : t("recoverTitle")}
          </h2>
          <p className="mt-1 text-sm font-semibold text-[var(--dim)]">{t("loginSubtitle")}</p>

          {mode === "login" && !otpStep && (
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-[var(--surface-2)] p-1.5" role="tablist" aria-label={t("login")}>
              {(["otp", "password"] as const).map((method) => (
                <button key={method} type="button" role="tab" aria-selected={loginMethod === method}
                  onClick={() => setLoginMethod(method)}
                  className="rounded-xl px-3 py-2 text-sm font-extrabold transition"
                  style={loginMethod === method
                    ? { background: "var(--accent)", color: "#fff" }
                    : { color: "var(--dim)" }}>
                  {method === "otp" ? t("loginWithOtp") : t("loginWithPassword")}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={submit} className="mt-4 flex flex-col gap-3.5" noValidate>
            {mode === "register" && !otpStep && (
              <>
                <div>
                  <label htmlFor="auth-name" className="mb-1.5 block text-sm font-extrabold">{t("fullName")}</label>
                  <input id="auth-name" className="field" value={name} {...FIELDS.register.name}
                    onChange={(e) => setName(e.target.value)} autoComplete="name" />
                </div>
                <div>
                  <label htmlFor="auth-email" className="mb-1.5 block text-sm font-extrabold">{t("email")}</label>
                  <input id="auth-email" className="field" type="email" value={email} {...FIELDS.register.email}
                    onChange={(e) => setEmail(e.target.value)} autoComplete="email" dir="ltr" />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-phone" className="mb-1.5 block text-sm font-extrabold">{t("phone")}</label>
              <div className="flex gap-2" dir="ltr">
                <select aria-label="+213" className="field shrink-0 text-center font-extrabold"
                  style={{ width: 122, paddingInline: 8 }} defaultValue="+213">
                  <option value="+213">🇩🇿 +213</option>
                </select>
                <input id="auth-phone" className="field min-w-0 flex-1 text-left"
                  style={{ width: "auto", backgroundColor: "#ffffff", color: "#0b1f16" }}
                  {...FIELDS.requestOtp.phone} type="tel" inputMode="tel" dir="ltr"
                  value={phoneDisplayValue(phone)}
                  onChange={(e) => setPhone(phoneRawFromInput(e.target.value))}
                  autoComplete="tel" />
              </div>
            </div>

            {(mode === "register" && !otpStep) || (mode === "login" && loginMethod === "password" && !otpStep) || (mode === "recover" && otpStep) ? (
              <div>
                <label htmlFor="auth-password" className="mb-1.5 block text-sm font-extrabold">
                  {mode === "recover" ? t("newPassword") : t("password")}
                </label>
                <input id="auth-password" className="field" type="password" value={password} {...FIELDS.loginWithPassword.password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "login" ? "current-password" : "new-password"} dir="ltr" />
              </div>
            ) : null}

            {otpStep && (
              <div className="fade-up rounded-2xl border border-[var(--amber)]/60 bg-[var(--amber)]/10 p-4">
                <label htmlFor="auth-otp" className="mb-1.5 block text-sm font-extrabold">{t("otpTitle")}</label>
                <p className="mb-3 text-sm font-semibold text-[var(--dim)]">
                  {t("otpDemoHint")}{" "}
                  <strong className="text-lg tracking-[0.3em] text-[var(--text)]" dir="ltr">{otpStep.demoCode}</strong>
                </p>
                <input id="auth-otp" className="field text-center text-2xl font-black tracking-[0.45em]" {...FIELDS.loginWithOtp.code}
                  inputMode="numeric" value={code} dir="ltr"
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  aria-label={t("otpTitle")} placeholder="123456" />
                <button type="button" className="mt-2 text-sm font-extrabold text-[var(--accent)]"
                  disabled={busy}
                  onClick={() => requestOtp.mutate(mode === "login" ? "login" : mode)}>
                  {t("resendCode")}
                </button>
              </div>
            )}

            {mode === "login" && (
              <label className="flex cursor-pointer items-center gap-2.5 font-semibold">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)}
                  className="h-5 w-5 accent-[#009444]" />
                {t("rememberMe")}
              </label>
            )}

            {fieldError && <p role="alert" className="text-sm font-bold text-[var(--danger)]">{fieldError}</p>}

            <button type="submit" className="btn-primary w-full text-base"
              disabled={busy || !isCompletePhone(phone)}>
              {busy ? t("loading")
                : otpStep ? (mode === "recover" ? t("resetPassword") : t("verify"))
                : mode === "register" ? t("sendCode")
                : mode === "recover" ? t("sendCode")
                : loginMethod === "otp" ? t("sendCode") : t("login")}
            </button>
          </form>

          <div className="mt-4 flex flex-col items-center gap-1.5 text-sm font-bold">
            {mode === "login" && (
              <>
                <button type="button" className="text-[var(--accent)]" onClick={() => switchMode("recover")}>
                  {t("forgotPassword")}
                </button>
                <p className="text-[var(--dim)]">
                  {t("noAccount")}{" "}
                  <button type="button" className="font-extrabold text-[var(--accent)]" onClick={() => switchMode("register")}>
                    {t("createAccount")}
                  </button>
                </p>
              </>
            )}
            {mode !== "login" && (
              <p className="text-[var(--dim)]">
                {t("haveAccount")}{" "}
                <button type="button" className="font-extrabold text-[var(--accent)]" onClick={() => switchMode("login")}>
                  {t("login")}
                </button>
              </p>
            )}
          </div>
        </div>

        <div className="card fade-up mt-4 p-4" style={{ animationDelay: "0.16s" }}>
          <p className="mb-3 text-sm font-extrabold text-[var(--dim)]">{t("demoAccounts")}</p>
          <button type="button" onClick={() => fillDemo("0661234567", "change-me-demo")}
            className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-start">
            <span className="block font-extrabold">{t("demoCustomer")}</span>
            <span className="block text-sm font-semibold text-[var(--dim)]" dir="ltr">0661234567 · change-me-demo</span>
            <span className="mt-1 block text-xs font-extrabold text-[var(--accent)]">{t("useThisAccount")}</span>
          </button>
        </div>

        <div className="fade-up mt-4" style={{ animationDelay: "0.24s" }}>
          <InstallCard t={t} />
        </div>

        <p className="mt-6 text-center text-xs font-semibold leading-relaxed text-[var(--dim)]">
          {t("unofficial")}<br />{t("demoNote")}
        </p>
      </div>
    </div>
  );
}

export function LanguageSwitcher({ lang, setLang }: { lang: Lang; setLang: (lang: Lang) => void }) {
  const options: { value: Lang; label: string }[] = [
    { value: "ar", label: "العربية" },
    { value: "fr", label: "Français" },
    { value: "en", label: "English" },
  ];
  return (
    <div className="flex gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Language">
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={lang === option.value}
          onClick={() => setLang(option.value)}
          className="rounded-full px-3 py-1.5 text-sm font-extrabold transition"
          style={lang === option.value ? { background: "var(--accent)", color: "#fff" } : { color: "var(--dim)" }}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------

function HomeScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang, user, dashboard, catalog, go } = ctx;
  const sub = dashboard.subscription;
  const remainingGb = sub ? Math.max(0, sub.dataTotalGb - sub.dataUsedGb) : 0;
  const fraction = sub && sub.dataTotalGb > 0 ? remainingGb / sub.dataTotalGb : 0;
  const daysLeft = sub
    ? Math.max(0, Math.ceil((new Date(sub.expiresAt).getTime() - Date.now()) / 86400000))
    : 0;
  const [offerIndex, setOfferIndex] = useState(0);
  const offers = catalog.offers;

  useEffect(() => {
    if (offers.length < 2) return;
    const timer = setInterval(() => setOfferIndex((i) => (i + 1) % offers.length), 5000);
    return () => clearInterval(timer);
  }, [offers.length]);

  const quickActions: { icon: typeof Wallet; label: string; screen: Screen }[] = [
    { icon: Wallet, label: t("recharge"), screen: "recharge" },
    { icon: Package, label: t("packages"), screen: "packages" },
    { icon: ChartColumn, label: t("consumption"), screen: "consumption" },
    { icon: CircleUserRound, label: t("myAccount"), screen: "account" },
    { icon: Headset, label: t("customerService"), screen: "support" },
    { icon: Gift, label: t("offers"), screen: "offers" },
  ];
  const currentOffer = offers[offerIndex % Math.max(1, offers.length)];

  return (
    <div className="fade-up">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Logo size={46} />
          <div>
            <p className="text-sm font-bold text-[var(--dim)]">{t("hello")}،</p>
            <h1 className="text-lg font-black leading-tight">{user.name}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <DemoBadge lang={lang} />
          <button type="button" aria-label={t("navNotifications")} onClick={() => go("notifications")}
            className="relative flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]">
            <Bell size={20} />
            {dashboard.unreadCount > 0 && (
              <span className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[11px] font-black text-white">
                {dashboard.unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Balance hero */}
      <section className="hero-grad relative mt-5 overflow-hidden rounded-[28px] p-5 text-white shadow-xl">
        <div className="pointer-events-none absolute -end-16 -top-16 h-52 w-52 rounded-full border-[26px] border-white/10" />
        <div className="pointer-events-none absolute -bottom-24 -start-10 h-52 w-52 rounded-full bg-white/10" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white/80">{t("currentBalance")}</p>
            <p className="mt-1 whitespace-nowrap text-3xl font-black tracking-tight sm:text-4xl"
              dir="ltr" style={{ textAlign: lang === "ar" ? "right" : "left" }}>
              <AnimatedNumber value={user.balanceDa} format={(v) => fmtMoney(lang, Math.round(v))} />
            </p>
            <p className="mt-1 font-bold text-white/85" dir="ltr">+213 {user.phone.slice(1)}</p>
            <p className="mt-2 inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold">
              {user.accountType === "prepaid" ? t("prepaid") : t("postpaid")} · {user.simType}
            </p>
          </div>
          <ProgressRing fraction={fraction} size={126} stroke={11}>
            <span className="text-2xl font-black leading-none">
              {sub ? fmtNum(lang, remainingGb, 1) : "0"}
            </span>
            <span className="mt-1 text-[11px] font-extrabold text-white/85">
              {t("gb")} · {t("remainingData")}
            </span>
          </ProgressRing>
        </div>

        {sub ? (
          <div className="relative mt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-extrabold">{t("activeSubscription")}: {subName(lang, sub)}</p>
              <p className="rounded-full bg-[#9be15d] px-3 py-1 text-xs font-black text-[#063d22]">
                {fmtNum(lang, daysLeft)} {t("daysLeft")}
              </p>
            </div>
            <p className="mt-1 text-sm font-semibold text-white/85">
              {t("expiresOn")} {fmtDate(lang, sub.expiresAt)}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="glass rounded-2xl px-2 py-3">
                <p className="text-base font-black">{fmtNum(lang, sub.dataUsedGb, 1)} {t("gb")}</p>
                <p className="text-[11px] font-bold text-white/85">{t("usedData")}</p>
              </div>
              <div className="glass rounded-2xl px-2 py-3">
                <p className="text-base font-black">
                  {sub.callTotalMin < 0 ? t("unlimited") : `${fmtNum(lang, Math.max(0, sub.callTotalMin - sub.callUsedMin))} ${t("min")}`}
                </p>
                <p className="text-[11px] font-bold text-white/85">{t("remainingCalls")}</p>
              </div>
              <div className="glass rounded-2xl px-2 py-3">
                <p className="text-base font-black">
                  {sub.smsTotal < 0 ? t("unlimited") : fmtNum(lang, Math.max(0, sub.smsTotal - sub.smsUsed))}
                </p>
                <p className="text-[11px] font-bold text-white/85">{t("remainingSms")}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative mt-5 flex items-center justify-between gap-3">
            <p className="font-bold text-white/90">{t("noSubscription")}</p>
            <button type="button" onClick={() => go("packages")}
              className="rounded-full bg-white px-4 py-2 font-extrabold text-[#00582e]">
              {t("browsePackages")}
            </button>
          </div>
        )}
      </section>

      {/* Quick actions */}
      <h2 className="mb-3 mt-7 text-lg font-extrabold">{t("quickActions")}</h2>
      <div className="grid grid-cols-3 gap-3">
        {quickActions.map(({ icon: Icon, label, screen }) => (
          <button key={screen + label} type="button" onClick={() => go(screen)}
            className="card flex flex-col items-center gap-2.5 px-2 py-4 transition active:scale-[0.97]">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl text-white"
              style={{ background: "linear-gradient(135deg,var(--accent-deep),var(--accent))" }}>
              <Icon size={23} />
            </span>
            <span className="text-sm font-extrabold leading-tight">{label}</span>
          </button>
        ))}
      </div>

      {/* Offers carousel */}
      {currentOffer && (
        <>
          <div className="mb-3 mt-7 flex items-center justify-between">
            <h2 className="text-lg font-extrabold">{t("currentOffers")}</h2>
            <button type="button" onClick={() => go("offers")} className="font-extrabold text-[var(--accent)]">
              {t("viewAll")}
            </button>
          </div>
          <button type="button" onClick={() => go("offers", { offerSlug: currentOffer.slug })}
            className="relative block w-full overflow-hidden rounded-[26px] text-start shadow-lg"
            aria-label={pick(lang, currentOffer.titleAr, currentOffer.titleFr, currentOffer.titleEn)}>
            <img src={offerImage(currentOffer.imageKey)} alt=""
              className="h-44 w-full object-cover sm:h-52" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
            <span className="absolute inset-x-0 bottom-0 p-4 text-white">
              <span className="block text-lg font-black">
                {pick(lang, currentOffer.titleAr, currentOffer.titleFr, currentOffer.titleEn)}
              </span>
              <span className="mt-0.5 block text-sm font-semibold text-white/90">
                {pick(lang, currentOffer.descAr, currentOffer.descFr, currentOffer.descEn)}
              </span>
              {currentOffer.priceDa !== null && (
                <span className="mt-2 inline-block rounded-full bg-[#9be15d] px-3 py-1 text-sm font-black text-[#063d22]">
                  {fmtMoney(lang, currentOffer.priceDa)}
                </span>
              )}
            </span>
          </button>
          <div className="mt-3 flex justify-center gap-1.5">
            {offers.map((offer, i) => (
              <button key={offer.slug} type="button" aria-label={`${t("offers")} ${i + 1}`}
                onClick={() => setOfferIndex(i)}
                className="h-2 rounded-full transition-all"
                style={{
                  width: i === offerIndex ? 22 : 8,
                  background: i === offerIndex ? "var(--accent)" : "var(--border)",
                }} />
            ))}
          </div>
        </>
      )}

      {/* Recent transactions */}
      <div className="mb-3 mt-7 flex items-center justify-between">
        <h2 className="text-lg font-extrabold">{t("recentTransactions")}</h2>
        <button type="button" onClick={() => go("transactions")} className="font-extrabold text-[var(--accent)]">
          {t("viewAll")}
        </button>
      </div>
      <div className="card divide-y divide-[var(--border)]">
        {dashboard.transactions.slice(0, 4).map((tx) => (
          <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="truncate font-bold">{txTitle(lang, tx)}</p>
              <p className="text-xs font-semibold text-[var(--dim)]" dir="ltr">{tx.reference}</p>
            </div>
            <p className="shrink-0 font-black" style={{ color: tx.amountDa >= 0 ? "var(--accent)" : "var(--text)" }}>
              {tx.amountDa >= 0 ? "+" : "−"}{fmtMoney(lang, Math.abs(tx.amountDa))}
            </p>
          </div>
        ))}
        {dashboard.transactions.length === 0 && (
          <p className="px-4 py-6 text-center font-semibold text-[var(--dim)]">{t("noNotifications")}</p>
        )}
      </div>

      {/* Notifications preview */}
      {dashboard.notifications.length > 0 && (
        <>
          <div className="mb-3 mt-7 flex items-center justify-between">
            <h2 className="text-lg font-extrabold">{t("importantNotifications")}</h2>
            <button type="button" onClick={() => go("notifications")} className="font-extrabold text-[var(--accent)]">
              {t("viewAll")}
            </button>
          </div>
          <div className="flex flex-col gap-2.5">
            {dashboard.notifications.slice(0, 3).map((n) => (
              <button key={n.id} type="button" onClick={() => go("notifications")}
                className="card flex items-start gap-3 p-4 text-start">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--accent)]">
                  <Bell size={19} />
                </span>
                <span className="min-w-0">
                  <span className="block font-extrabold">
                    {pick(lang, n.titleAr, n.titleFr, n.titleEn)}
                    {!n.read && <span className="ms-2 inline-block h-2 w-2 rounded-full bg-[var(--danger)] align-middle" />}
                  </span>
                  <span className="mt-0.5 block truncate text-sm font-semibold text-[var(--dim)]">
                    {pick(lang, n.bodyAr, n.bodyFr, n.bodyEn)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bottom navigation
// ---------------------------------------------------------------------------

function BottomNav({ ctx, screen }: { ctx: AppCtx; screen: Screen }) {
  const { t, go, dashboard } = ctx;
  const items: { screen: Screen; label: string; icon: typeof Home; badge?: number }[] = [
    { screen: "home", label: t("navHome"), icon: Home },
    { screen: "offers", label: t("navOffers"), icon: Gift },
    { screen: "services", label: t("navServices"), icon: LayoutGrid },
    { screen: "notifications", label: t("navNotifications"), icon: Bell, badge: dashboard.unreadCount },
    { screen: "account", label: t("navAccount"), icon: CircleUserRound },
  ];
  const activeFor = (item: Screen): boolean => {
    if (item === screen) return true;
    if (item === "services") {
      return ["packages", "recharge", "consumption", "fiveg", "billing", "support", "agencies", "developer", "admin", "transactions"].includes(screen);
    }
    return false;
  };
  return (
    <nav aria-label={t("navServices")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe backdrop-blur">
      <div className="mx-auto grid max-w-3xl grid-cols-5">
        {items.map(({ screen: itemScreen, label, icon: Icon, badge }) => {
          const active = activeFor(itemScreen);
          return (
            <button key={itemScreen} type="button" onClick={() => go(itemScreen)}
              aria-current={active ? "page" : undefined}
              className="relative flex flex-col items-center gap-1 px-1 py-2.5 transition"
              style={{ color: active ? "var(--accent)" : "var(--dim)" }}>
              <span className="relative">
                <Icon size={23} strokeWidth={active ? 2.6 : 2} />
                {badge !== undefined && badge > 0 && (
                  <span className="absolute -end-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10px] font-black text-white">
                    {badge}
                  </span>
                )}
              </span>
              <span className={`text-[11px] leading-none ${active ? "font-black" : "font-bold"}`}>{label}</span>
              {active && <span className="absolute top-0 h-1 w-10 rounded-full bg-[var(--accent)]" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

