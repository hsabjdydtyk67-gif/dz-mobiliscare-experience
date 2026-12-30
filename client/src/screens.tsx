import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight, Bell, BellOff, ChartColumn, CheckCircle2, ChevronLeft, ChevronRight,
  Code2, Download, Gift, Headset, MapPin, MessageSquare,
  Package, Phone, ReceiptText, Search, ShieldCheck, Signal, Sparkles,
  Trash2, Wallet, Wifi,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { errorText, type DictKey } from "./i18n";
import {
  DemoBadge, EmptyState, FieldError, SectionTitle, Sheet, allowanceLabel,
  downloadBlob, fmtDate, fmtDateTime, fmtMoney, fmtNum, makeTextPdf,
  isCompletePhone, phoneDisplayValue, phoneRawFromInput, pick,
  pkgDesc, pkgName, subName, txTitle,
  type AppCtx, type NavParams, type Offer, type Pkg, type Screen, type Tx,
} from "./ui";
import { InstallCard } from "./install";
import { offer5g, offerStream, offerFamily } from "./assets";

export {
  AccountScreen, AgenciesScreen, BillingScreen, ConsumptionScreen,
  DeveloperScreen, FiveGScreen, SupportScreen,
} from "./screens2";

export function offerImage(imageKey: string): string {
  if (imageKey === "stream") return offerStream;
  if (imageKey === "family") return offerFamily;
  return offer5g;
}

export function ScreenHeader({
  ctx, title, backTo = "services",
}: {
  ctx: AppCtx; title: string; backTo?: Screen;
}) {
  const BackIcon = ctx.lang === "ar" ? ChevronRight : ChevronLeft;
  return (
    <header className="mb-5 flex items-center gap-3">
      <button type="button" aria-label={ctx.t("back")} onClick={() => ctx.go(backTo)}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]">
        <BackIcon size={21} />
      </button>
      <h1 className="min-w-0 flex-1 truncate text-2xl font-black">{title}</h1>
      <DemoBadge lang={ctx.lang} />
    </header>
  );
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["catalog"] });
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    void queryClient.invalidateQueries({ queryKey: ["invoices"] });
    void queryClient.invalidateQueries({ queryKey: ["complaints"] });
    void queryClient.invalidateQueries({ queryKey: ["consumption"] });
  };
}
export { useInvalidate };

// ---------------------------------------------------------------------------
// Services hub
// ---------------------------------------------------------------------------

export function ServicesScreen({ ctx }: { ctx: AppCtx }) {
  const { t } = ctx;
  const items: { icon: typeof Package; title: string; desc: string; screen: Screen }[] = [
    { icon: Package, title: t("svcPackages"), desc: t("svcPackagesDesc"), screen: "packages" },
    { icon: Wallet, title: t("svcRecharge"), desc: t("svcRechargeDesc"), screen: "recharge" },
    { icon: ChartColumn, title: t("svcConsumption"), desc: t("svcConsumptionDesc"), screen: "consumption" },
    { icon: Signal, title: t("svc5g"), desc: t("svc5gDesc"), screen: "fiveg" },
    { icon: ReceiptText, title: t("svcBilling"), desc: t("svcBillingDesc"), screen: "billing" },
    { icon: Headset, title: t("svcSupport"), desc: t("svcSupportDesc"), screen: "support" },
    { icon: MapPin, title: t("svcAgencies"), desc: t("svcAgenciesDesc"), screen: "agencies" },
    { icon: Code2, title: t("svcDeveloper"), desc: t("svcDeveloperDesc"), screen: "developer" },
  ];
  if (ctx.user.role === "admin") {
    items.push({ icon: ShieldCheck, title: t("svcAdmin"), desc: t("svcAdminDesc"), screen: "admin" });
  }
  const ForwardIcon = ctx.lang === "ar" ? ChevronLeft : ChevronRight;
  return (
    <div className="fade-up">
      <header className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black">{t("servicesTitle")}</h1>
        <DemoBadge lang={ctx.lang} />
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map(({ icon: Icon, title, desc, screen }) => (
          <button key={screen} type="button" onClick={() => ctx.go(screen)}
            className="card flex items-center gap-3.5 p-4 text-start transition active:scale-[0.98]">
            <span className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl p-3 text-white"
              style={{ background: "linear-gradient(135deg,var(--accent-deep),var(--accent))" }}>
              <Icon size={24} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold">{title}</span>
              <span className="mt-0.5 block text-sm font-semibold leading-snug text-[var(--dim)]">{desc}</span>
            </span>
            <ForwardIcon size={19} className="shrink-0 text-[var(--dim)]" />
          </button>
        ))}
      </div>
      <div className="mt-6">
        <InstallCard t={t} />
      </div>
      <div className="hero-grad mt-6 overflow-hidden rounded-[26px] p-5 text-white">
        <div className="flex items-center gap-3">
          <Sparkles size={26} />
          <h2 className="text-lg font-black">{t("fivegTitle")}</h2>
        </div>
        <p className="mt-2 text-sm font-semibold leading-relaxed text-white/90">{t("fivegReady")}</p>
        <button type="button" onClick={() => ctx.go("fiveg")}
          className="mt-4 rounded-full bg-white px-4 py-2 font-extrabold text-[#00582e]">
          {t("svc5g")}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Packages
// ---------------------------------------------------------------------------

const CATEGORIES: { value: Pkg["category"] | "all"; labelKey: DictKey }[] = [
  { value: "all", labelKey: "catAll" },
  { value: "internet", labelKey: "catInternet" },
  { value: "daily", labelKey: "catDaily" },
  { value: "weekly", labelKey: "catWeekly" },
  { value: "monthly", labelKey: "catMonthly" },
  { value: "calls", labelKey: "catCalls" },
  { value: "sms", labelKey: "catSms" },
  { value: "combined", labelKey: "catCombined" },
];

export function PackagesScreen({ ctx, params }: { ctx: AppCtx; params: NavParams }) {
  const { t, lang } = ctx;
  const invalidate = useInvalidate();
  const [category, setCategory] = useState<Pkg["category"] | "all">("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"priceAsc" | "priceDesc" | "dataDesc">("priceAsc");
  const [maxPrice, setMaxPrice] = useState<number>(0);
  const [selected, setSelected] = useState<Pkg | null>(null);
  const [confirming, setConfirming] = useState<Pkg | null>(null);

  useEffect(() => {
    if (params.packageSlug) {
      const found = ctx.catalog.packages.find((p) => p.slug === params.packageSlug);
      if (found) setSelected(found);
    }
    // Only on entry with a slug param.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.packageSlug]);

  const activate = useMutation({
    mutationFn: (packageId: number) => api.activatePackage({ token: ctx.token, packageId }),
    onSuccess: () => {
      setConfirming(null);
      setSelected(null);
      ctx.toast(t("activationSuccess"));
      invalidate();
      ctx.refresh();
    },
    onError: (error) => ctx.toast(errorText(lang, error), "error"),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = ctx.catalog.packages.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (maxPrice > 0 && p.priceDa > maxPrice) return false;
      if (q && !`${p.nameAr} ${p.nameFr} ${p.nameEn}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) =>
      sort === "priceAsc" ? a.priceDa - b.priceDa
        : sort === "priceDesc" ? b.priceDa - a.priceDa
          : b.dataGb - a.dataGb);
  }, [ctx.catalog.packages, category, search, sort, maxPrice]);

  return (
    <div className="fade-up">
      <ScreenHeader ctx={ctx} title={t("packagesTitle")} />
      <div className="relative">
        <Search size={19} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input className="field ps-11" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchPackages")} aria-label={t("searchPackages")} />
      </div>
      <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label={t("category")}>
        {CATEGORIES.map(({ value, labelKey }) => (
          <button key={value} type="button" className="chip" data-active={category === value}
            aria-pressed={category === value} onClick={() => setCategory(value)}>
            {t(labelKey)}
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="pkg-sort" className="mb-1.5 block text-sm font-extrabold">{t("sortBy")}</label>
          <select id="pkg-sort" className="field" value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="priceAsc">{t("sortPriceAsc")}</option>
            <option value="priceDesc">{t("sortPriceDesc")}</option>
            <option value="dataDesc">{t("sortDataDesc")}</option>
          </select>
        </div>
        <div>
          <label htmlFor="pkg-maxprice" className="mb-1.5 block text-sm font-extrabold">{t("maxPrice")}</label>
          <select id="pkg-maxprice" className="field" value={maxPrice}
            onChange={(e) => setMaxPrice(Number(e.target.value))}>
            <option value={0}>{t("anyPrice")}</option>
            {[200, 500, 1000, 1500, 2000, 3000].map((price) => (
              <option key={price} value={price}>{fmtMoney(lang, price)}</option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6"><EmptyState icon={<Package size={26} />} text={t("noPackages")} /></div>
      ) : (
        <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
          {filtered.map((pkg) => (
            <article key={pkg.id} className="card relative overflow-hidden p-4">
              {pkg.popular && (
                <span className="absolute end-0 top-0 rounded-bl-2xl bg-[var(--amber)] px-3 py-1 text-xs font-black text-[#4a2f00]">
                  {t("popular")}
                </span>
              )}
              <h2 className="pe-16 text-base font-black leading-snug">{pkgName(lang, pkg)}</h2>
              <p className="mt-1 line-clamp-2 text-sm font-semibold text-[var(--dim)]">{pkgDesc(lang, pkg)}</p>
              <div className="mt-3.5 grid grid-cols-3 gap-2 text-center">
                <Allowance icon={<Wifi size={16} />} value={pkg.dataGb > 0 ? allowanceLabel(lang, pkg.dataGb, t("gb")) : "—"} label={t("dataAllowance")} />
                <Allowance icon={<Phone size={16} />} value={pkg.callMin !== 0 ? allowanceLabel(lang, pkg.callMin, t("min")) : "—"} label={t("callAllowance")} />
                <Allowance icon={<MessageSquare size={16} />} value={pkg.smsCount !== 0 ? allowanceLabel(lang, pkg.smsCount, "") : "—"} label={t("smsAllowance")} />
              </div>
              <div className="mt-4 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xl font-black text-[var(--accent-deep)]">{fmtMoney(lang, pkg.priceDa)}</p>
                  <p className="text-xs font-bold text-[var(--dim)]">
                    {t("validity")}: {pkg.validityDays === 1 ? t("day") : `${fmtNum(lang, pkg.validityDays)} ${t("days")}`}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn-ghost px-3.5 py-2 text-sm" onClick={() => setSelected(pkg)}>
                    {t("packageDetails")}
                  </button>
                  <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={() => setConfirming(pkg)}>
                    {t("activate")}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <SectionTitle>{t("activationHistory")}</SectionTitle>
      <div className="card divide-y divide-[var(--border)]">
        {ctx.dashboard.subscriptions.map((sub) => (
          <div key={sub.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="truncate font-bold">{subName(lang, sub)}</p>
              <p className="text-xs font-semibold text-[var(--dim)]">
                {fmtDate(lang, sub.startsAt)} ← {fmtDate(lang, sub.expiresAt)}
              </p>
            </div>
            <span className="shrink-0 rounded-full px-3 py-1 text-xs font-black"
              style={{
                background: sub.status === "active" ? "color-mix(in srgb, var(--accent) 16%, transparent)" : "var(--surface-2)",
                color: sub.status === "active" ? "var(--accent-deep)" : "var(--dim)",
              }}>
              {sub.status === "active" ? t("active") : sub.status === "expired" ? t("expired") : t("replaced")}
            </span>
          </div>
        ))}
      </div>

      <Sheet open={selected !== null} title={t("packageDetails")} closeLabel={t("cancel")}
        onClose={() => setSelected(null)}>
        {selected && (
          <div>
            <h3 className="text-xl font-black">{pkgName(lang, selected)}</h3>
            <p className="mt-1.5 font-semibold leading-relaxed text-[var(--dim)]">{pkgDesc(lang, selected)}</p>
            <dl className="mt-4 flex flex-col gap-2.5">
              <DetailRow label={t("dataAllowance")} value={selected.dataGb > 0 ? allowanceLabel(lang, selected.dataGb, t("gb")) : "—"} />
              <DetailRow label={t("callAllowance")} value={selected.callMin !== 0 ? allowanceLabel(lang, selected.callMin, t("min")) : "—"} />
              <DetailRow label={t("smsAllowance")} value={selected.smsCount !== 0 ? allowanceLabel(lang, selected.smsCount, t("smsUnit")) : "—"} />
              <DetailRow label={t("validity")} value={selected.validityDays === 1 ? t("day") : `${fmtNum(lang, selected.validityDays)} ${t("days")}`} />
              <DetailRow label={t("price")} value={fmtMoney(lang, selected.priceDa)} strong />
            </dl>
            <p className="mt-4 rounded-2xl bg-[var(--surface-2)] p-3 text-sm font-semibold text-[var(--dim)]">{t("demoNote")}</p>
            <button type="button" className="btn-primary mt-4 w-full"
              onClick={() => { setConfirming(selected); setSelected(null); }}>
              {t("activate")}
            </button>
          </div>
        )}
      </Sheet>

      <Sheet open={confirming !== null} title={t("confirmActivation")} closeLabel={t("cancel")}
        onClose={() => setConfirming(null)}>
        {confirming && (
          <div>
            <h3 className="text-lg font-black">{pkgName(lang, confirming)}</h3>
            <p className="mt-2 font-semibold leading-relaxed text-[var(--dim)]">{t("confirmActivationBody")}</p>
            <dl className="mt-4 flex flex-col gap-2.5">
              <DetailRow label={t("currentBalance")} value={fmtMoney(lang, ctx.user.balanceDa)} />
              <DetailRow label={t("price")} value={fmtMoney(lang, confirming.priceDa)} />
              <DetailRow label={t("balanceAfter")} value={fmtMoney(lang, ctx.user.balanceDa - confirming.priceDa)} strong />
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" className="btn-ghost" onClick={() => setConfirming(null)}>{t("cancel")}</button>
              <button type="button" className="btn-primary" disabled={activate.isPending}
                onClick={() => activate.mutate(confirming.id)}>
                {activate.isPending ? t("loading") : t("confirm")}
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function Allowance({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-[var(--surface-2)] px-1.5 py-2.5">
      <div className="flex items-center justify-center gap-1 font-black text-[var(--accent-deep)]">
        {icon}<span className="text-sm">{value}</span>
      </div>
      <p className="mt-0.5 text-[11px] font-bold text-[var(--dim)]">{label}</p>
    </div>
  );
}

export function DetailRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-dashed border-[var(--border)] pb-2 last:border-0">
      <dt className="font-semibold text-[var(--dim)]">{label}</dt>
      <dd className={strong ? "text-lg font-black text-[var(--accent-deep)]" : "font-extrabold"}>{value}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Recharge
// ---------------------------------------------------------------------------

const RECHARGE_AMOUNTS = [100, 200, 500, 1000, 2000, 5000];
const RECHARGE_METHODS: { value: "demo_card" | "demo_cib" | "demo_edahabia" | "demo_scratch"; labelKey: DictKey }[] = [
  { value: "demo_card", labelKey: "methodCard" },
  { value: "demo_cib", labelKey: "methodCib" },
  { value: "demo_edahabia", labelKey: "methodEdahabia" },
  { value: "demo_scratch", labelKey: "methodScratch" },
];

export function RechargeScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const invalidate = useInvalidate();
  const [forSelf, setForSelf] = useState(true);
  const [targetPhone, setTargetPhone] = useState("");
  const [amount, setAmount] = useState<number>(500);
  const [customAmount, setCustomAmount] = useState("");
  const [method, setMethod] = useState<(typeof RECHARGE_METHODS)[number]["value"]>("demo_card");
  const [step, setStep] = useState<"form" | "review" | "done">("form");
  const [receipt, setReceipt] = useState<Tx | null>(null);
  const [error, setError] = useState("");

  const effectiveAmount = customAmount ? Number(customAmount) : amount;
  const effectiveTarget = forSelf ? ctx.user.phone : targetPhone.trim();

  const recharge = useMutation({
    mutationFn: () => api.recharge({
      token: ctx.token, targetPhone: effectiveTarget, amountDa: effectiveAmount, method,
    }),
    onSuccess: (data) => {
      setReceipt(data.transaction);
      setStep("done");
      ctx.toast(t("rechargeSuccess"));
      invalidate();
      ctx.refresh();
    },
    onError: (err) => { setError(errorText(lang, err)); ctx.toast(errorText(lang, err), "error"); },
  });

  const toReview = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!forSelf && !targetPhone.trim()) { setError(t("requiredField")); return; }
    if (!Number.isFinite(effectiveAmount) || effectiveAmount < 50 || effectiveAmount > 10000) {
      setError(t("amountRange"));
      return;
    }
    setStep("review");
  };

  const history = useQuery({
    queryKey: ["transactions", ctx.token],
    queryFn: () => api.listTransactions({ token: ctx.token }),
  });

  return (
    <div className="fade-up">
      <ScreenHeader ctx={ctx} title={t("rechargeTitle")} />
      <p className="mb-4 rounded-2xl border border-[var(--amber)]/60 bg-[var(--amber)]/10 p-3.5 text-sm font-bold">
        {t("demoNote")}
      </p>

      {step === "form" && (
        <form onSubmit={toReview} className="card flex flex-col gap-4 p-5" noValidate>
          <div>
            <span className="mb-2 block text-sm font-extrabold">{t("rechargeFor")}</span>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="chip py-2.5" data-active={forSelf}
                aria-pressed={forSelf} onClick={() => setForSelf(true)}>
                {t("myNumber")} · <span dir="ltr">{ctx.user.phone}</span>
              </button>
              <button type="button" className="chip py-2.5" data-active={!forSelf}
                aria-pressed={!forSelf} onClick={() => setForSelf(false)}>
                {t("otherNumber")}
              </button>
            </div>
            {!forSelf && (
              <input className="field mt-3 text-left" {...FIELDS.recharge.targetPhone}
                dir="ltr" type="tel" inputMode="tel" autoComplete="tel"
                aria-label={t("phone")}
                style={{ backgroundColor: "#ffffff", color: "#0b1f16" }}
                value={phoneDisplayValue(targetPhone)}
                onChange={(e) => setTargetPhone(phoneRawFromInput(e.target.value))} />
            )}
          </div>
          <div>
            <span className="mb-2 block text-sm font-extrabold">{t("amount")}</span>
            <div className="grid grid-cols-3 gap-2">
              {RECHARGE_AMOUNTS.map((value) => (
                <button key={value} type="button" className="chip py-2.5"
                  data-active={!customAmount && amount === value}
                  aria-pressed={!customAmount && amount === value}
                  onClick={() => { setAmount(value); setCustomAmount(""); }}>
                  {fmtMoney(lang, value)}
                </button>
              ))}
            </div>
            <input className="field mt-3" type="number" inputMode="numeric" {...FIELDS.recharge.amountDa}
              aria-label={t("customAmount")} placeholder={t("customAmount")}
              value={customAmount} onChange={(e) => setCustomAmount(e.target.value)} />
          </div>
          <div>
            <label htmlFor="recharge-method" className="mb-2 block text-sm font-extrabold">{t("rechargeMethod")}</label>
            <select id="recharge-method" className="field" value={method}
              onChange={(e) => setMethod(e.target.value as typeof method)}>
              {RECHARGE_METHODS.map(({ value, labelKey }) => (
                <option key={value} value={value}>{t(labelKey)}</option>
              ))}
            </select>
          </div>
          <FieldError message={error} />
          <button type="submit" className="btn-primary w-full"
            disabled={!forSelf && !isCompletePhone(targetPhone)}>{t("reviewRecharge")}</button>
        </form>
      )}

      {step === "review" && (
        <div className="card fade-up p-5">
          <h2 className="text-lg font-black">{t("reviewRecharge")}</h2>
          <dl className="mt-4 flex flex-col gap-2.5">
            <DetailRow label={t("phone")} value={effectiveTarget} />
            <DetailRow label={t("amount")} value={fmtMoney(lang, effectiveAmount)} strong />
            <DetailRow label={t("rechargeMethod")}
              value={t(RECHARGE_METHODS.find((m) => m.value === method)?.labelKey ?? "methodCard")} />
            <DetailRow label={t("status")} value={t("demoBadge")} />
          </dl>
          <FieldError message={error} />
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button type="button" className="btn-ghost" onClick={() => setStep("form")}>{t("back")}</button>
            <button type="button" className="btn-primary"
              disabled={recharge.isPending || (!forSelf && !isCompletePhone(targetPhone))}
              onClick={() => recharge.mutate()}>
              {recharge.isPending ? t("loading") : t("confirmRecharge")}
            </button>
          </div>
        </div>
      )}

      {step === "done" && receipt && (
        <div className="card fade-up p-5 text-center">
          <CheckCircle2 size={52} className="mx-auto text-[var(--accent)]" />
          <h2 className="mt-3 text-lg font-black">{t("rechargeSuccess")}</h2>
          <div className="mt-4 text-start">
            <ReceiptDetails ctx={ctx} tx={receipt} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button type="button" className="btn-ghost flex items-center justify-center gap-2"
              onClick={() => downloadReceiptPdf(ctx, receipt)}>
              <Download size={17} /> {t("downloadReceipt")}
            </button>
            <button type="button" className="btn-primary"
              onClick={() => { setStep("form"); setReceipt(null); }}>
              {t("newRecharge")}
            </button>
          </div>
        </div>
      )}

      <SectionTitle>{t("rechargeHistory")}</SectionTitle>
      <TransactionList ctx={ctx} transactions={history.data?.transactions ?? ctx.dashboard.transactions} />
    </div>
  );
}

export function ReceiptDetails({ ctx, tx }: { ctx: AppCtx; tx: Tx }) {
  const { t, lang } = ctx;
  return (
    <dl className="flex flex-col gap-2.5">
      <DetailRow label={t("receipt")} value={txTitle(lang, tx)} />
      <DetailRow label={t("reference")} value={tx.reference} />
      {tx.targetPhone && <DetailRow label={t("phone")} value={tx.targetPhone} />}
      <DetailRow label={t("amount")} value={fmtMoney(lang, Math.abs(tx.amountDa))} strong />
      <DetailRow label={t("date")} value={fmtDateTime(lang, tx.createdAt)} />
      <DetailRow label={t("status")} value={`${t("completed")} · ${t("demoBadge")}`} />
    </dl>
  );
}

export function downloadReceiptPdf(ctx: AppCtx, tx: Tx): void {
  const blob = makeTextPdf("DZ MobilisCare Experience - Demo Receipt", [
    "Unofficial demo application - simulated operation, no real money moved.",
    "",
    `Reference: ${tx.reference}`,
    `Type: ${tx.type}`,
    tx.targetPhone ? `Phone: ${tx.targetPhone}` : `Account: ${ctx.user.phone}`,
    `Amount: ${Math.abs(tx.amountDa)} DA (demo)`,
    `Method: ${tx.method}`,
    `Status: ${tx.status} (demo)`,
    `Date: ${new Date(tx.createdAt).toISOString()}`,
  ]);
  downloadBlob(blob, `receipt-${tx.reference}.pdf`);
}

export function TransactionList({ ctx, transactions }: { ctx: AppCtx; transactions: Tx[] }) {
  const { t, lang } = ctx;
  const [selected, setSelected] = useState<Tx | null>(null);
  if (transactions.length === 0) {
    return <EmptyState icon={<ReceiptText size={26} />} text={t("noNotifications")} />;
  }
  return (
    <>
      <div className="card divide-y divide-[var(--border)]">
        {transactions.map((tx) => (
          <button key={tx.id} type="button" onClick={() => setSelected(tx)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start">
            <span className="min-w-0">
              <span className="block truncate font-bold">{txTitle(lang, tx)}</span>
              <span className="block text-xs font-semibold text-[var(--dim)]">
                {fmtDateTime(lang, tx.createdAt)} · <span dir="ltr">{tx.reference}</span>
              </span>
            </span>
            <span className="shrink-0 font-black"
              style={{ color: tx.amountDa >= 0 ? "var(--accent)" : "var(--text)" }}>
              {tx.amountDa >= 0 ? "+" : "−"}{fmtMoney(lang, Math.abs(tx.amountDa))}
            </span>
          </button>
        ))}
      </div>
      <Sheet open={selected !== null} title={t("receipt")} closeLabel={t("cancel")}
        onClose={() => setSelected(null)}>
        {selected && (
          <div>
            <ReceiptDetails ctx={ctx} tx={selected} />
            <button type="button" className="btn-primary mt-5 flex w-full items-center justify-center gap-2"
              onClick={() => downloadReceiptPdf(ctx, selected)}>
              <Download size={17} /> {t("downloadReceipt")}
            </button>
          </div>
        )}
      </Sheet>
    </>
  );
}

export function TransactionsScreen({ ctx }: { ctx: AppCtx }) {
  const history = useQuery({
    queryKey: ["transactions", ctx.token],
    queryFn: () => api.listTransactions({ token: ctx.token }),
  });
  return (
    <div className="fade-up">
      <ScreenHeader ctx={ctx} title={ctx.t("transactionHistory")} backTo="home" />
      <TransactionList ctx={ctx} transactions={history.data?.transactions ?? []} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Offers
// ---------------------------------------------------------------------------

export function OffersScreen({ ctx, params }: { ctx: AppCtx; params: NavParams }) {
  const { t, lang } = ctx;
  const offers = ctx.catalog.offers;
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<Offer | null>(null);

  useEffect(() => {
    if (params.offerSlug) {
      const found = offers.find((o) => o.slug === params.offerSlug);
      if (found) setSelected(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.offerSlug]);

  useEffect(() => {
    if (offers.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % offers.length), 6000);
    return () => clearInterval(timer);
  }, [offers.length]);

  const current = offers[index % Math.max(1, offers.length)];

  return (
    <div className="fade-up">
      <header className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black">{t("offersTitle")}</h1>
        <DemoBadge lang={lang} />
      </header>

      {current && (
        <>
          <button type="button" onClick={() => setSelected(current)}
            className="relative block w-full overflow-hidden rounded-[28px] text-start shadow-lg"
            aria-label={pick(lang, current.titleAr, current.titleFr, current.titleEn)}>
            <img src={offerImage(current.imageKey)}
              alt={pick(lang, current.titleAr, current.titleFr, current.titleEn)}
              className="h-52 w-full object-cover sm:h-64" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
            <span className="absolute inset-x-0 bottom-0 p-5 text-white">
              <span className="block text-2xl font-black">
                {pick(lang, current.titleAr, current.titleFr, current.titleEn)}
              </span>
              <span className="mt-1 block font-semibold text-white/90">
                {pick(lang, current.descAr, current.descFr, current.descEn)}
              </span>
              <span className="mt-3 flex flex-wrap gap-2">
                {current.priceDa !== null && (
                  <span className="rounded-full bg-[#9be15d] px-3.5 py-1 font-black text-[#063d22]">
                    {fmtMoney(lang, current.priceDa)}
                  </span>
                )}
                <span className="rounded-full bg-white/20 px-3.5 py-1 font-bold backdrop-blur">
                  {t("validity")}: {pick(lang, current.validityAr, current.validityFr, current.validityEn)}
                </span>
              </span>
            </span>
          </button>
          <div className="mt-3 flex justify-center gap-1.5">
            {offers.map((offer, i) => (
              <button key={offer.slug} type="button" aria-label={`${t("offers")} ${i + 1}`}
                onClick={() => setIndex(i)} className="h-2 rounded-full transition-all"
                style={{ width: i === index ? 22 : 8, background: i === index ? "var(--accent)" : "var(--border)" }} />
            ))}
          </div>
        </>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {offers.map((offer) => (
          <article key={offer.id} className="card overflow-hidden">
            <img src={offerImage(offer.imageKey)}
              alt={pick(lang, offer.titleAr, offer.titleFr, offer.titleEn)}
              className="h-36 w-full object-cover" />
            <div className="p-4">
              <h2 className="font-black leading-snug">{pick(lang, offer.titleAr, offer.titleFr, offer.titleEn)}</h2>
              <p className="mt-1 line-clamp-2 text-sm font-semibold text-[var(--dim)]">
                {pick(lang, offer.descAr, offer.descFr, offer.descEn)}
              </p>
              <div className="mt-3.5 flex items-center justify-between gap-2">
                <p className="text-lg font-black text-[var(--accent-deep)]">
                  {offer.priceDa !== null ? fmtMoney(lang, offer.priceDa) : "—"}
                </p>
                <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={() => setSelected(offer)}>
                  {t("offerDetails")}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <Sheet open={selected !== null} title={t("offerDetails")} closeLabel={t("cancel")}
        onClose={() => setSelected(null)}>
        {selected && (
          <div>
            <img src={offerImage(selected.imageKey)}
              alt={pick(lang, selected.titleAr, selected.titleFr, selected.titleEn)}
              className="h-44 w-full rounded-3xl object-cover" />
            <h3 className="mt-4 text-xl font-black">{pick(lang, selected.titleAr, selected.titleFr, selected.titleEn)}</h3>
            <p className="mt-1.5 font-semibold leading-relaxed text-[var(--dim)]">
              {pick(lang, selected.descAr, selected.descFr, selected.descEn)}
            </p>
            <dl className="mt-4 flex flex-col gap-2.5">
              {selected.priceDa !== null && (
                <DetailRow label={t("price")} value={fmtMoney(lang, selected.priceDa)} strong />
              )}
              <DetailRow label={t("validity")}
                value={pick(lang, selected.validityAr, selected.validityFr, selected.validityEn)} />
            </dl>
            <h4 className="mb-2 mt-5 font-black">{t("benefits")}</h4>
            <ul className="flex flex-col gap-1.5">
              {pick(lang, selected.benefitsAr, selected.benefitsFr, selected.benefitsEn)
                .split("|").filter(Boolean).map((benefit) => (
                  <li key={benefit} className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 size={17} className="shrink-0 text-[var(--accent)]" /> {benefit}
                  </li>
                ))}
            </ul>
            <h4 className="mb-1.5 mt-5 font-black">{t("terms")}</h4>
            <p className="text-sm font-semibold leading-relaxed text-[var(--dim)]">
              {pick(lang, selected.termsAr, selected.termsFr, selected.termsEn)}
            </p>
            {selected.packageSlug && (
              <button type="button" className="btn-primary mt-5 flex w-full items-center justify-center gap-2"
                onClick={() => ctx.go("packages", { packageSlug: selected.packageSlug ?? undefined })}>
                {t("activateOffer")} <ArrowRight size={17} className={lang === "ar" ? "rotate-180" : ""} />
              </button>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

type NotificationRow = ApiResponse<typeof api, "listNotifications">["notifications"][number];

const NOTIF_ICONS: Record<string, typeof Bell> = {
  recharge: Wallet, offer: Gift, expiry: Bell, low_balance: Wallet,
  payment: ReceiptText, complaint: Headset, announcement: Sparkles,
};

export function NotificationsScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const invalidate = useInvalidate();
  const query = useQuery({
    queryKey: ["notifications", ctx.token],
    queryFn: () => api.listNotifications({ token: ctx.token }),
  });
  const markRead = useMutation({
    mutationFn: (id: number) => api.markNotificationRead({ token: ctx.token, id }),
    onSuccess: () => { invalidate(); ctx.refresh(); },
    onError: () => {},
  });
  const markAll = useMutation({
    mutationFn: () => api.markAllNotificationsRead({ token: ctx.token }),
    onSuccess: () => { invalidate(); ctx.refresh(); },
    onError: (error) => ctx.toast(errorText(lang, error), "error"),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteNotification({ token: ctx.token, id }),
    onSuccess: () => { invalidate(); ctx.refresh(); },
    onError: (error) => ctx.toast(errorText(lang, error), "error"),
  });

  const notifications: NotificationRow[] = query.data?.notifications ?? [];
  const unread = query.data?.unreadCount ?? 0;

  return (
    <div className="fade-up">
      <header className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black">
          {t("notificationsTitle")}
          {unread > 0 && (
            <span className="ms-2 rounded-full bg-[var(--danger)] px-2.5 py-0.5 align-middle text-sm font-black text-white">
              {unread} {t("unread")}
            </span>
          )}
        </h1>
        {notifications.length > 0 && (
          <button type="button" className="btn-ghost px-3.5 py-2 text-sm"
            disabled={markAll.isPending} onClick={() => markAll.mutate()}>
            {t("markAllRead")}
          </button>
        )}
      </header>

      {query.isPending ? (
        <p className="py-10 text-center font-bold text-[var(--dim)]">{t("loading")}</p>
      ) : notifications.length === 0 ? (
        <EmptyState icon={<BellOff size={26} />} text={t("noNotifications")} />
      ) : (
        <div className="flex flex-col gap-2.5">
          {notifications.map((n) => {
            const Icon = NOTIF_ICONS[n.category] ?? Bell;
            return (
              <article key={n.id}
                className="card flex items-start gap-3 p-4"
                style={n.read ? undefined : { borderColor: "var(--accent)" }}>
                <button type="button" className="flex min-w-0 flex-1 items-start gap-3 text-start"
                  aria-label={pick(lang, n.titleAr, n.titleFr, n.titleEn)}
                  onClick={() => { if (!n.read) markRead.mutate(n.id); }}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white"
                    style={{ background: n.read ? "var(--dim)" : "linear-gradient(135deg,var(--accent-deep),var(--accent))" }}>
                    <Icon size={20} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-extrabold leading-snug">
                      {pick(lang, n.titleAr, n.titleFr, n.titleEn)}
                      {!n.read && <span className="ms-2 inline-block h-2 w-2 rounded-full bg-[var(--danger)] align-middle" />}
                    </span>
                    <span className="mt-0.5 block text-sm font-semibold leading-relaxed text-[var(--dim)]">
                      {pick(lang, n.bodyAr, n.bodyFr, n.bodyEn)}
                    </span>
                    <span className="mt-1 block text-xs font-bold text-[var(--dim)]">
                      {fmtDateTime(lang, n.createdAt)}
                    </span>
                  </span>
                </button>
                <button type="button" aria-label={`${t("delete")}: ${pick(lang, n.titleAr, n.titleFr, n.titleEn)}`}
                  onClick={() => remove.mutate(n.id)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--danger)]">
                  <Trash2 size={16} />
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
