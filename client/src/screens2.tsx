import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  Bell, Building2, CalendarClock, CheckCircle2, ChevronDown,
  Code2, Copy, Download, FileText, Headset, LogOut, MapPin, Moon,
  Navigation, Paperclip, Phone, ReceiptText, Search, ShieldCheck, Signal,
  Smartphone, Sun, Wallet,
} from "lucide-react";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { MapViewer } from "@hatch/space-sdk/map";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { errorText, type DictKey, type Lang } from "./i18n";
import {
  DemoBadge, EmptyState, FieldError, Logo, SectionTitle, Sheet,
  downloadBlob, downloadTextFile, fmtDate, fmtDateTime, fmtMoney, fmtNum,
  localeOf, makeTextPdf, pick, subName,
  type Agency, type AppCtx,
} from "./ui";
import { DetailRow, ScreenHeader, TransactionList, useInvalidate } from "./screens";
import { LanguageSwitcher } from "./App";
import { agenciesMapFallback } from "./assets";
import { mapsDirectionsUrl } from "./map_helpers.mjs";

// ---------------------------------------------------------------------------
// Consumption analytics
// ---------------------------------------------------------------------------

type ConsumptionDay = ApiResponse<typeof api, "getConsumption">["days"][number];
type Metric = "dataGb" | "callMin" | "smsCount";

export function ConsumptionScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const [granularity, setGranularity] = useState<"daily" | "weekly" | "monthly">("daily");
  const [metric, setMetric] = useState<Metric>("dataGb");
  const [rangeDays, setRangeDays] = useState(30);

  const query = useQuery({
    queryKey: ["consumption", ctx.token],
    queryFn: () => api.getConsumption({ token: ctx.token }),
  });
  const days = useMemo(() => query.data?.days ?? [], [query.data]);
  const sub = query.data?.subscription ?? ctx.dashboard.subscription;

  const series = useMemo(() => {
    const label = (day: string) =>
      new Intl.DateTimeFormat(localeOf(lang), { day: "numeric", month: "short" })
        .format(new Date(`${day}T12:00:00`));
    if (granularity === "daily") {
      return days.slice(-rangeDays).map((d) => ({ label: label(d.day), value: d[metric] }));
    }
    if (granularity === "weekly") {
      const weeks: { label: string; value: number }[] = [];
      for (let end = days.length; end > 0 && weeks.length < 12; end -= 7) {
        const slice = days.slice(Math.max(0, end - 7), end);
        const first = slice[0];
        if (!first) break;
        weeks.unshift({
          label: label(first.day),
          value: Math.round(slice.reduce((sum, d) => sum + d[metric], 0) * 100) / 100,
        });
      }
      return weeks;
    }
    const months = new Map<string, number>();
    for (const d of days) {
      const key = d.day.slice(0, 7);
      months.set(key, (months.get(key) ?? 0) + d[metric]);
    }
    return [...months.entries()].slice(-6).map(([key, value]) => ({
      label: new Intl.DateTimeFormat(localeOf(lang), { month: "short", year: "2-digit" })
        .format(new Date(`${key}-15T12:00:00`)),
      value: Math.round(value * 100) / 100,
    }));
  }, [days, granularity, metric, rangeDays, lang]);

  const stats = useMemo(() => {
    const window = days.slice(-30);
    const total = window.reduce((sum, d) => sum + d[metric], 0);
    const peak = window.reduce<ConsumptionDay | null>(
      (best, d) => (!best || d[metric] > best[metric] ? d : best), null);
    const byMonth = new Map<string, number>();
    for (const d of days) {
      const key = d.day.slice(0, 7);
      byMonth.set(key, (byMonth.get(key) ?? 0) + d.dataGb);
    }
    const monthValues = [...byMonth.entries()].slice(-2);
    const current = monthValues[monthValues.length - 1]?.[1] ?? 0;
    const previous = monthValues[monthValues.length - 2]?.[1] ?? 0;
    const changePct = previous > 0 ? ((current - previous) / previous) * 100 : 0;
    return {
      total: Math.round(total * 100) / 100,
      average: window.length ? Math.round((total / window.length) * 100) / 100 : 0,
      peak,
      currentMonthGb: Math.round(current * 100) / 100,
      changePct: Math.round(changePct),
    };
  }, [days, metric]);

  const unit = metric === "dataGb" ? t("gb") : metric === "callMin" ? t("min") : t("smsUnit");
  const remainingGb = sub ? Math.max(0, sub.dataTotalGb - sub.dataUsedGb) : 0;

  return (
    <div className="fade-up">
      <ScreenHeader ctx={ctx} title={t("consumptionTitle")} />
      <p className="mb-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 text-sm font-bold text-[var(--dim)]">
        {t("sampleDataNote")}
      </p>

      <div className="grid grid-cols-3 gap-3">
        <StatCard label={t("remainingData")} value={`${fmtNum(lang, remainingGb, 1)} ${t("gb")}`} />
        <StatCard label={t("totalUsed")} value={`${fmtNum(lang, stats.total, metric === "dataGb" ? 1 : 0)} ${unit}`} />
        <StatCard label={t("dailyAverage")} value={`${fmtNum(lang, stats.average, metric === "dataGb" ? 2 : 0)} ${unit}`} />
      </div>
      {stats.peak && (
        <p className="mt-3 text-sm font-bold text-[var(--dim)]">
          {t("peakDay")}: {fmtDate(lang, `${stats.peak.day}T12:00:00`)} ·{" "}
          {fmtNum(lang, stats.peak[metric], metric === "dataGb" ? 2 : 0)} {unit}
        </p>
      )}

      <div className="card mt-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5" role="group" aria-label={t("consumptionTitle")}>
            {(["daily", "weekly", "monthly"] as const).map((g) => (
              <button key={g} type="button" className="chip" data-active={granularity === g}
                aria-pressed={granularity === g} onClick={() => setGranularity(g)}>
                {t(g)}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5" role="group" aria-label={t("dataUsage")}>
            {([
              { value: "dataGb", label: t("dataUsage") },
              { value: "callMin", label: t("callsUsage") },
              { value: "smsCount", label: t("smsUsage") },
            ] as { value: Metric; label: string }[]).map(({ value, label }) => (
              <button key={value} type="button" className="chip" data-active={metric === value}
                aria-pressed={metric === value} onClick={() => setMetric(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {granularity === "daily" && (
          <div className="mt-3 flex items-center gap-2">
            <label htmlFor="consumption-range" className="text-sm font-extrabold">{t("history")}</label>
            <select id="consumption-range" className="field w-auto py-2" value={rangeDays}
              onChange={(e) => setRangeDays(Number(e.target.value))}>
              <option value={7}>{t("last30Days").replace("30", "7")}</option>
              <option value={30}>{t("last30Days")}</option>
              <option value={90}>{t("last30Days").replace("30", "90")}</option>
              <option value={180}>{t("last30Days").replace("30", "180")}</option>
            </select>
          </div>
        )}
        <p className="mt-3 text-sm font-extrabold text-[var(--dim)]">
          {granularity === "daily" ? t("last30Days") : granularity === "weekly" ? t("last12Weeks") : t("last6Months")}
          {" · "}{unit}
        </p>
        <div dir="ltr" className="mt-2">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={series} margin={{ top: 8, right: 6, bottom: 0, left: -14 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--dim)" }}
                interval="preserveStartEnd" tickLine={false} axisLine={{ stroke: "var(--border)" }} />
              <YAxis domain={[0, "auto"]} tick={{ fontSize: 11, fill: "var(--dim)" }}
                tickLine={false} axisLine={false} />
              <Tooltip
                formatter={(value: number) => [`${fmtNum(lang, value, metric === "dataGb" ? 2 : 0)} ${unit}`, ""]}
                contentStyle={{
                  background: "var(--surface)", border: "1px solid var(--border)",
                  borderRadius: 14, fontFamily: "inherit", fontWeight: 700,
                }} />
              <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                {series.map((point, i) => (
                  <Cell key={`${point.label}-${i}`}
                    fill={point.value === Math.max(...series.map((s) => s.value)) ? "#7ac74f" : "#009444"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <SectionTitle>{t("monthlyComparison")}</SectionTitle>
      <div className="card flex items-center justify-between gap-3 p-5">
        <div>
          <p className="text-sm font-bold text-[var(--dim)]">{t("dataUsage")} · {t("monthly")}</p>
          <p className="mt-1 text-3xl font-black">{fmtNum(lang, stats.currentMonthGb, 1)} {t("gb")}</p>
        </div>
        <p className="rounded-full px-3.5 py-1.5 font-black"
          style={{
            background: stats.changePct > 0 ? "color-mix(in srgb, var(--amber) 25%, transparent)" : "color-mix(in srgb, var(--accent) 18%, transparent)",
            color: "var(--text)",
          }}>
          {stats.changePct > 0 ? "+" : ""}{fmtNum(lang, stats.changePct)}% {t("vsLastMonth")}
        </p>
      </div>
      {sub && (
        <p className="mt-4 text-sm font-bold text-[var(--dim)]">
          {t("activeSubscription")}: {subName(lang, sub)} · {t("usedData")} {fmtNum(lang, sub.dataUsedGb, 1)}/{fmtNum(lang, sub.dataTotalGb, 1)} {t("gb")}
        </p>
      )}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="card px-3 py-4 text-center">
      <p className="text-lg font-black leading-tight text-[var(--accent-deep)]">{value}</p>
      <p className="mt-1 text-xs font-bold text-[var(--dim)]">{label}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5G
// ---------------------------------------------------------------------------

export function FiveGScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const [model, setModel] = useState("");
  const [checked, setChecked] = useState(false);
  const faqs: [DictKey, DictKey][] = [
    ["fivegFaq1Q", "fivegFaq1A"], ["fivegFaq2Q", "fivegFaq2A"], ["fivegFaq3Q", "fivegFaq3A"],
  ];
  return (
    <div className="fade-up">
      <ScreenHeader ctx={ctx} title={t("fivegTitle")} />
      <section className="hero-grad relative overflow-hidden rounded-[28px] p-6 text-white">
        <Signal size={120} className="absolute -end-6 -top-6 text-white/10" />
        <p className="relative text-sm font-extrabold text-white/85">{t("fivegStatus")}</p>
        <h2 className="relative mt-1.5 flex items-center gap-2 text-2xl font-black">
          <CheckCircle2 size={26} /> {t("fivegReady")}
        </h2>
        <p className="relative mt-3 max-w-xl font-semibold leading-relaxed text-white/92">{t("fivegIntro")}</p>
        <button type="button" onClick={() => ctx.go("packages")}
          className="relative mt-5 rounded-full bg-white px-5 py-2.5 font-extrabold text-[#00582e]">
          {t("browsePackages")}
        </button>
      </section>

      <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
        <div className="card p-5">
          <MapPin size={24} className="text-[var(--accent)]" />
          <h2 className="mt-2.5 text-lg font-black">{t("fivegCoverage")}</h2>
          <p className="mt-1.5 font-semibold leading-relaxed text-[var(--dim)]">{t("fivegCoverageBody")}</p>
          <button type="button" className="btn-ghost mt-4 px-4 py-2 text-sm" onClick={() => ctx.go("agencies")}>
            {t("svcAgencies")}
          </button>
        </div>
        <div className="card p-5">
          <Smartphone size={24} className="text-[var(--accent)]" />
          <h2 className="mt-2.5 text-lg font-black">{t("fivegCompat")}</h2>
          <p className="mt-1.5 font-semibold leading-relaxed text-[var(--dim)]">{t("fivegCompatBody")}</p>
        </div>
      </div>

      <div className="card mt-4 p-5">
        <h2 className="text-lg font-black">{t("fivegCheck")}</h2>
        <p className="mt-1 font-semibold text-[var(--dim)]">{t("fivegCheckBody")}</p>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); setChecked(true); }}>
          <input className="field flex-1" value={model}
            onChange={(e) => { setModel(e.target.value); setChecked(false); }}
            placeholder={t("deviceModel")} aria-label={t("deviceModel")} />
          <button type="submit" className="btn-primary shrink-0" disabled={!model.trim()}>
            {t("checkDevice")}
          </button>
        </form>
        {checked && (
          <p className="fade-up mt-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-4 font-semibold leading-relaxed">
            <strong>{model.trim()}</strong> — {t("fivegCheckResult")}
          </p>
        )}
      </div>

      <SectionTitle>{t("faq")}</SectionTitle>
      <FaqList ctx={ctx} faqs={faqs} />
      <p className="sr-only">{lang}</p>
    </div>
  );
}

export function FaqList({ ctx, faqs }: { ctx: AppCtx; faqs: [DictKey, DictKey][] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="flex flex-col gap-2.5">
      {faqs.map(([q, a], i) => (
        <div key={q} className="card overflow-hidden">
          <button type="button" aria-expanded={open === i}
            onClick={() => setOpen(open === i ? null : i)}
            className="flex w-full items-center justify-between gap-3 p-4 text-start font-extrabold">
            {ctx.t(q)}
            <ChevronDown size={19} className="shrink-0 text-[var(--dim)] transition-transform"
              style={{ transform: open === i ? "rotate(180deg)" : undefined }} />
          </button>
          {open === i && (
            <p className="fade-up px-4 pb-4 font-semibold leading-relaxed text-[var(--dim)]">{ctx.t(a)}</p>
          )}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Billing
// ---------------------------------------------------------------------------

type Invoice = ApiResponse<typeof api, "listInvoices">["invoices"][number];

export function BillingScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const invalidate = useInvalidate();
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [method, setMethod] = useState<"demo_card" | "demo_cib" | "balance">("demo_card");

  const query = useQuery({
    queryKey: ["invoices", ctx.token],
    queryFn: () => api.listInvoices({ token: ctx.token }),
  });
  const invoices = query.data?.invoices ?? [];
  const current = invoices.find((i) => i.status !== "paid") ?? invoices[0] ?? null;
  const previous = invoices.filter((i) => i.id !== current?.id);

  const pay = useMutation({
    mutationFn: (invoiceId: number) => api.payInvoice({ token: ctx.token, invoiceId, method }),
    onSuccess: () => {
      setPaying(null);
      setSelected(null);
      ctx.toast(t("paymentSuccess"));
      invalidate();
      ctx.refresh();
    },
    onError: (error) => ctx.toast(errorText(lang, error), "error"),
  });

  const statusBadge = (invoice: Invoice) => (
    <span className="rounded-full px-3 py-1 text-xs font-black"
      style={{
        background: invoice.status === "paid"
          ? "color-mix(in srgb, var(--accent) 16%, transparent)"
          : invoice.status === "overdue"
            ? "color-mix(in srgb, var(--danger) 16%, transparent)"
            : "color-mix(in srgb, var(--amber) 28%, transparent)",
        color: invoice.status === "paid" ? "var(--accent-deep)" : "var(--text)",
      }}>
      {invoice.status === "paid" ? t("paid") : invoice.status === "overdue" ? t("overdue") : t("unpaid")}
    </span>
  );

  const invoiceCard = (invoice: Invoice, highlight = false) => (
    <article key={invoice.id} className="card p-5"
      style={highlight ? { borderColor: "var(--accent)" } : undefined}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-black" dir="ltr">{invoice.number}</p>
          <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
            {invoice.periodLabel} · {t("dueDate")}: {fmtDate(lang, invoice.dueAt)}
          </p>
        </div>
        {statusBadge(invoice)}
      </div>
      <p className="mt-3 text-3xl font-black text-[var(--accent-deep)]">{fmtMoney(lang, invoice.amountDa)}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => setSelected(invoice)}>
          {t("invoiceDetails")}
        </button>
        <button type="button" className="btn-ghost flex items-center gap-1.5 px-4 py-2 text-sm"
          onClick={() => downloadInvoicePdf(ctx, invoice)}>
          <Download size={16} /> {t("downloadPdf")}
        </button>
        {invoice.status !== "paid" && (
          <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={() => setPaying(invoice)}>
            {t("payNow")}
          </button>
        )}
      </div>
    </article>
  );

  return (
    <div className="fade-up">
      <ScreenHeader ctx={ctx} title={t("billingTitle")} />
      {query.isPending ? (
        <p className="py-10 text-center font-bold text-[var(--dim)]">{t("loading")}</p>
      ) : invoices.length === 0 ? (
        <EmptyState icon={<ReceiptText size={26} />} text={t("noInvoices")} />
      ) : (
        <>
          {current && (
            <>
              <SectionTitle>{t("currentInvoice")}</SectionTitle>
              {invoiceCard(current, true)}
            </>
          )}
          {previous.length > 0 && (
            <>
              <SectionTitle>{t("previousInvoices")}</SectionTitle>
              <div className="grid gap-3.5 sm:grid-cols-2">
                {previous.map((invoice) => invoiceCard(invoice))}
              </div>
            </>
          )}
        </>
      )}

      <SectionTitle>{t("transactionHistory")}</SectionTitle>
      <TransactionList ctx={ctx} transactions={ctx.dashboard.transactions} />

      <Sheet open={selected !== null} title={t("invoiceDetails")} closeLabel={t("cancel")}
        onClose={() => setSelected(null)}>
        {selected && (
          <div>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-black" dir="ltr">{selected.number}</h3>
              {statusBadge(selected)}
            </div>
            <dl className="mt-4 flex flex-col gap-2.5">
              <DetailRow label={t("issuedDate")} value={fmtDate(lang, selected.issuedAt)} />
              <DetailRow label={t("dueDate")} value={fmtDate(lang, selected.dueAt)} />
              {selected.paidAt && <DetailRow label={t("paidDate")} value={fmtDate(lang, selected.paidAt)} />}
            </dl>
            <div className="mt-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-4">
              <dl className="flex flex-col gap-2.5">
                {selected.details.map((line, i) => (
                  <DetailRow key={i}
                    label={pick(lang, line.labelAr, line.labelFr, line.labelEn)}
                    value={fmtMoney(lang, line.amountDa)} />
                ))}
                <DetailRow label={t("invoiceAmount")} value={fmtMoney(lang, selected.amountDa)} strong />
              </dl>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" className="btn-ghost flex items-center justify-center gap-2"
                onClick={() => downloadInvoicePdf(ctx, selected)}>
                <Download size={16} /> {t("downloadPdf")}
              </button>
              {selected.status !== "paid" ? (
                <button type="button" className="btn-primary"
                  onClick={() => { setPaying(selected); setSelected(null); }}>
                  {t("payNow")}
                </button>
              ) : (
                <button type="button" className="btn-primary" onClick={() => setSelected(null)}>
                  {t("confirm")}
                </button>
              )}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={paying !== null} title={t("payNow")} closeLabel={t("cancel")}
        onClose={() => setPaying(null)}>
        {paying && (
          <div>
            <dl className="flex flex-col gap-2.5">
              <DetailRow label={t("invoiceAmount")} value={fmtMoney(lang, paying.amountDa)} strong />
              <DetailRow label={t("currentBalance")} value={fmtMoney(lang, ctx.user.balanceDa)} />
            </dl>
            <div className="mt-4 flex flex-col gap-2" role="radiogroup" aria-label={t("rechargeMethod")}>
              {([
                { value: "demo_card", label: t("payWithCard") },
                { value: "demo_cib", label: t("methodCib") },
                { value: "balance", label: t("payWithBalance") },
              ] as const).map(({ value, label }) => (
                <label key={value}
                  className="flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 font-bold"
                  style={{
                    borderColor: method === value ? "var(--accent)" : "var(--border)",
                    background: method === value ? "var(--surface-2)" : "var(--surface)",
                  }}>
                  <input type="radio" name="pay-method" checked={method === value}
                    onChange={() => setMethod(value)} className="h-5 w-5 accent-[#009444]" />
                  {label}
                </label>
              ))}
            </div>
            <p className="mt-3 text-sm font-semibold text-[var(--dim)]">{t("demoNote")}</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" className="btn-ghost" onClick={() => setPaying(null)}>{t("cancel")}</button>
              <button type="button" className="btn-primary" disabled={pay.isPending}
                onClick={() => pay.mutate(paying.id)}>
                {pay.isPending ? t("loading") : t("confirm")}
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function downloadInvoicePdf(ctx: AppCtx, invoice: Invoice): void {
  const lines = [
    "Unofficial demo application - simulated invoice, no real charge.",
    "",
    `Invoice: ${invoice.number}`,
    `Period: ${invoice.periodLabel}`,
    `Account: ${ctx.user.phone}`,
    `Issued: ${invoice.issuedAt.slice(0, 10)}`,
    `Due: ${invoice.dueAt.slice(0, 10)}`,
    `Status: ${invoice.status}`,
    "",
    ...invoice.details.map((line) => `${line.labelEn}: ${line.amountDa} DA`),
    "",
    `Total: ${invoice.amountDa} DA (demo)`,
  ];
  downloadBlob(makeTextPdf("DZ MobilisCare Experience - Demo Invoice", lines), `${invoice.number}.pdf`);
}

// ---------------------------------------------------------------------------
// Support / complaints
// ---------------------------------------------------------------------------

type Complaint = ApiResponse<typeof api, "listComplaints">["complaints"][number];

const COMPLAINT_CATEGORIES: { value: string; labelKey: DictKey }[] = [
  { value: "network", labelKey: "catNetwork" },
  { value: "billing", labelKey: "catBilling" },
  { value: "package", labelKey: "catPackage" },
  { value: "sim", labelKey: "catSim" },
  { value: "app", labelKey: "catApp" },
  { value: "other", labelKey: "catOther" },
];

export function complaintStatusKey(status: Complaint["status"]): DictKey {
  return status === "submitted" ? "stSubmitted"
    : status === "under_review" ? "stUnderReview"
      : status === "in_progress" ? "stInProgress"
        : status === "resolved" ? "stResolved" : "stClosed";
}

export function SupportScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const invalidate = useInvalidate();
  const [category, setCategory] = useState("network");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [attachment, setAttachment] = useState<{ name: string; mimeType: string; dataBase64: string } | null>(null);
  const [error, setError] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  const query = useQuery({
    queryKey: ["complaints", ctx.token],
    queryFn: () => api.listComplaints({ token: ctx.token }),
  });

  const create = useMutation({
    mutationFn: () => api.createComplaint({
      token: ctx.token,
      category: category as "network" | "billing" | "package" | "sim" | "app" | "other",
      subject: subject.trim(), details: details.trim(),
      attachment: attachment ?? undefined,
    }),
    onSuccess: (data) => {
      ctx.toast(`${t("complaintSubmitted")} · ${data.complaint.reference}`);
      setSubject(""); setDetails(""); setAttachment(null); setError("");
      invalidate();
      ctx.refresh();
    },
    onError: (err) => { setError(errorText(lang, err)); ctx.toast(errorText(lang, err), "error"); },
  });

  const reply = useMutation({
    mutationFn: (complaintId: number) => api.replyComplaint({
      token: ctx.token, complaintId, body: (replyDrafts[complaintId] ?? "").trim(),
    }),
    onSuccess: (_data, complaintId) => {
      setReplyDrafts((drafts) => ({ ...drafts, [complaintId]: "" }));
      ctx.toast(t("complaintReplySent"));
      invalidate();
    },
    onError: (err) => ctx.toast(errorText(lang, err), "error"),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (subject.trim().length < 3 || details.trim().length < 10) {
      setError(t("requiredField"));
      return;
    }
    create.mutate();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) { setAttachment(null); return; }
    if (file.size > 3_500_000) { setError(errorText(lang, new Error("attachment_too_large"))); return; }
    const encoded = await fileToBase64(file);
    setAttachment({ name: file.name, mimeType: encoded.mimeType, dataBase64: encoded.dataBase64 });
  };

  const complaints = query.data?.complaints ?? [];

  return (
    <div className="fade-up">
      <ScreenHeader ctx={ctx} title={t("supportTitle")} />

      <form onSubmit={submit} className="card flex flex-col gap-4 p-5" noValidate>
        <h2 className="text-lg font-black">{t("newComplaint")}</h2>
        <div>
          <label htmlFor="complaint-category" className="mb-1.5 block text-sm font-extrabold">{t("complaintCategory")}</label>
          <select id="complaint-category" className="field" value={category}
            onChange={(e) => setCategory(e.target.value)}>
            {COMPLAINT_CATEGORIES.map(({ value, labelKey }) => (
              <option key={value} value={value}>{t(labelKey)}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="complaint-subject" className="mb-1.5 block text-sm font-extrabold">{t("subject")}</label>
          <input id="complaint-subject" className="field" value={subject} {...FIELDS.createComplaint.subject}
            onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div>
          <label htmlFor="complaint-details" className="mb-1.5 block text-sm font-extrabold">{t("details")}</label>
          <textarea id="complaint-details" className="field min-h-28" value={details} {...FIELDS.createComplaint.details}
            onChange={(e) => setDetails(e.target.value)} />
        </div>
        <div>
          <label htmlFor="complaint-attachment" className="mb-1.5 block text-sm font-extrabold">{t("attachFile")}</label>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-3.5 font-bold">
            <Paperclip size={18} className="text-[var(--accent)]" />
            <span className="truncate">{attachment ? attachment.name : t("attachFile")}</span>
            <input id="complaint-attachment" type="file" className="sr-only"
              onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>
        </div>
        <FieldError message={error} />
        <button type="submit" className="btn-primary w-full" disabled={create.isPending}>
          {create.isPending ? t("loading") : t("submitComplaint")}
        </button>
      </form>

      <SectionTitle>{t("myComplaints")}</SectionTitle>
      {query.isPending ? (
        <p className="py-8 text-center font-bold text-[var(--dim)]">{t("loading")}</p>
      ) : complaints.length === 0 ? (
        <EmptyState icon={<Headset size={26} />} text={t("noComplaints")} />
      ) : (
        <div className="flex flex-col gap-3.5">
          {complaints.map((complaint) => (
            <ComplaintCard key={complaint.id} ctx={ctx} complaint={complaint}
              replyDraft={replyDrafts[complaint.id] ?? ""}
              onReplyDraft={(value) => setReplyDrafts((d) => ({ ...d, [complaint.id]: value }))}
              onReply={() => reply.mutate(complaint.id)}
              replyBusy={reply.isPending} />
          ))}
        </div>
      )}

      <SectionTitle>{t("supportContact")}</SectionTitle>
      <div className="card p-5">
        <p className="font-semibold leading-relaxed text-[var(--dim)]">{t("supportContactBody")}</p>
        <button type="button" className="btn-ghost mt-4 px-4 py-2 text-sm" onClick={() => ctx.go("agencies")}>
          {t("svcAgencies")}
        </button>
      </div>

      <SectionTitle>{t("faq")}</SectionTitle>
      <FaqList ctx={ctx} faqs={[
        ["supportFaq1Q", "supportFaq1A"],
        ["supportFaq2Q", "supportFaq2A"],
        ["supportFaq3Q", "supportFaq3A"],
      ]} />
    </div>
  );
}

export function ComplaintCard({
  ctx, complaint, replyDraft, onReplyDraft, onReply, replyBusy, showCustomer,
}: {
  ctx: AppCtx;
  complaint: Complaint;
  replyDraft: string;
  onReplyDraft: (value: string) => void;
  onReply: () => void;
  replyBusy: boolean;
  showCustomer?: boolean;
}) {
  const { t, lang } = ctx;
  const categoryLabel = COMPLAINT_CATEGORIES.find((c) => c.value === complaint.category)?.labelKey;
  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-black leading-snug">{complaint.subject}</h3>
          <p className="mt-0.5 text-xs font-bold text-[var(--dim)]">
            <span dir="ltr">{complaint.reference}</span>
            {categoryLabel ? ` · ${t(categoryLabel)}` : ""} · {fmtDateTime(lang, complaint.createdAt)}
            {showCustomer ? ` · ${complaint.userName} (${complaint.userPhone})` : ""}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--surface-2)] border border-[var(--border)] px-3 py-1 text-xs font-black text-[var(--accent-deep)]">
          {t(complaintStatusKey(complaint.status))}
        </span>
      </div>
      <p className="mt-2.5 font-semibold leading-relaxed text-[var(--dim)]">{complaint.details}</p>
      {complaint.attachmentName && (
        <p className="mt-2.5 flex items-center gap-2 text-sm font-bold">
          <Paperclip size={15} className="text-[var(--accent)]" />
          {t("attachment")}:{" "}
          {complaint.attachmentUrl ? (
            <a href={complaint.attachmentUrl} target="_blank" rel="noopener noreferrer"
              className="text-[var(--accent)] underline">
              {complaint.attachmentName}
            </a>
          ) : complaint.attachmentName}
        </p>
      )}
      {complaint.replies.length > 0 && (
        <div className="mt-4 flex flex-col gap-2.5 border-t border-dashed border-[var(--border)] pt-4">
          {complaint.replies.map((replyRow) => (
            <div key={replyRow.id}
              className="rounded-2xl p-3.5"
              style={{
                background: replyRow.authorRole === "support" ? "var(--surface-2)" : "color-mix(in srgb, var(--accent) 10%, transparent)",
              }}>
              <p className="text-xs font-black text-[var(--accent-deep)]">
                {replyRow.authorName} · {fmtDateTime(lang, replyRow.createdAt)}
              </p>
              <p className="mt-1 font-semibold leading-relaxed">{replyRow.body}</p>
            </div>
          ))}
        </div>
      )}
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (replyDraft.trim()) onReply(); }}>
        <input className="field flex-1" value={replyDraft} {...FIELDS.replyComplaint.body}
          onChange={(e) => onReplyDraft(e.target.value)}
          placeholder={t("writeReply")} aria-label={`${t("reply")}: ${complaint.subject}`} />
        <button type="submit" className="btn-primary shrink-0 px-4" disabled={replyBusy || !replyDraft.trim()}>
          {t("send")}
        </button>
      </form>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Agencies
// ---------------------------------------------------------------------------

const DAY_NAMES: Record<Lang, Record<string, string>> = {
  ar: { Sun: "الأحد", Mon: "الاثنين", Tue: "الثلاثاء", Wed: "الأربعاء", Thu: "الخميس", Fri: "الجمعة", Sat: "السبت" },
  fr: { Sun: "dim.", Mon: "lun.", Tue: "mar.", Wed: "mer.", Thu: "jeu.", Fri: "ven.", Sat: "sam." },
  en: { Sun: "Sun", Mon: "Mon", Tue: "Tue", Wed: "Wed", Thu: "Thu", Fri: "Fri", Sat: "Sat" },
};

function hoursSummary(lang: Lang, hours: string[]): string {
  const groups = new Map<string, string[]>();
  for (const entry of hours) {
    const [day, ...rest] = entry.split(" ");
    const range = rest.join(" ");
    if (!day || !range) continue;
    const list = groups.get(range) ?? [];
    list.push(DAY_NAMES[lang][day] ?? day);
    groups.set(range, list);
  }
  return [...groups.entries()]
    .map(([range, days]) => `${days.join(lang === "ar" ? "، " : ", ")}: ${range}`)
    .join(" · ");
}

export function AgenciesScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mapUnavailable, setMapUnavailable] = useState(false);

  const agencies = ctx.catalog.agencies;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return agencies;
    return agencies.filter((a) =>
      `${a.name} ${a.address} ${a.locality} ${a.region}`.toLowerCase().includes(q));
  }, [agencies, search]);

  const places = filtered.map((a) => ({ label: a.name, lat: a.lat, lng: a.lng }));
  const selectedIndex = filtered.findIndex((a) => a.id === selectedId);

  const directionsUrl = (agency: Agency): string | null =>
    mapsDirectionsUrl({
      label: agency.name,
      address: agency.address || undefined,
      locality: agency.locality || undefined,
      lat: agency.lat, lng: agency.lng,
    }) as string | null;

  return (
    <div className="fade-up">
      <ScreenHeader ctx={ctx} title={t("agenciesTitle")} />
      <div className="relative">
        <Search size={19} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input className="field ps-11" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchCity")} aria-label={t("searchCity")} />
      </div>
      <p className="mt-3 text-sm font-semibold text-[var(--dim)]">{t("agenciesNote")}</p>

      <div className="card mt-4 overflow-hidden">
        {mapUnavailable ? (
          <figure>
            <img src={agenciesMapFallback} alt={t("agenciesTitle")} className="h-64 w-full object-cover" />
            <figcaption className="p-3.5 text-sm font-semibold text-[var(--dim)]">
              {t("mapUnavailable")}{" "}
              <a href="https://www.facebook.com/maps/attribution_terms" target="_blank" rel="noopener noreferrer"
                className="text-[var(--accent)] underline">
                © OpenStreetMap contributors, Map Data Legal Notices
              </a>
            </figcaption>
          </figure>
        ) : (
          <MapViewer
            places={places}
            baseStyle={ctx.settings.theme === "dark" ? "dark" : "light"}
            selectedIndex={selectedIndex >= 0 ? selectedIndex : null}
            onSelectPlace={(index) => {
              const agency = index !== null ? filtered[index] : undefined;
              setSelectedId(agency ? agency.id : null);
              if (agency) {
                document.getElementById(`agency-${agency.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
              }
            }}
            onUnavailable={() => setMapUnavailable(true)}
            style={{ height: 300, width: "100%" }}
          />
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6"><EmptyState icon={<Building2 size={26} />} text={t("noAgencies")} /></div>
      ) : (
        <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
          {filtered.map((agency) => {
            const url = directionsUrl(agency);
            const selected = agency.id === selectedId;
            return (
              <article key={agency.id} id={`agency-${agency.id}`} className="card p-4"
                style={selected ? { borderColor: "var(--accent)" } : undefined}>
                <button type="button" className="w-full text-start" onClick={() => setSelectedId(agency.id)}
                  aria-label={agency.name}>
                  <h2 className="flex items-start gap-2 font-black leading-snug">
                    <Building2 size={19} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                    {agency.name}
                  </h2>
                  <p className="mt-1.5 flex items-start gap-2 text-sm font-semibold text-[var(--dim)]">
                    <MapPin size={15} className="mt-0.5 shrink-0" />
                    {[agency.address, agency.locality, agency.region].filter(Boolean).join("، ")}
                  </p>
                  {agency.hours.length > 0 && (
                    <p className="mt-1.5 flex items-start gap-2 text-sm font-semibold text-[var(--dim)]">
                      <CalendarClock size={15} className="mt-0.5 shrink-0" />
                      <span>{t("workingHours")}: {hoursSummary(lang, agency.hours)}</span>
                    </p>
                  )}
                </button>
                <div className="mt-3.5 flex gap-2">
                  {url && (
                    <a href={url} target="_blank" rel="noopener noreferrer"
                      className="btn-primary flex flex-1 items-center justify-center gap-2 px-3 py-2 text-sm">
                      <Navigation size={16} /> {t("directions")}
                    </a>
                  )}
                  {agency.phone && (
                    <a href={`tel:${agency.phone}`}
                      className="btn-ghost flex flex-1 items-center justify-center gap-2 px-3 py-2 text-sm">
                      <Phone size={16} /> {t("callAgency")}
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Account
// ---------------------------------------------------------------------------

export function AccountScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang, user } = ctx;
  const invalidate = useInvalidate();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");

  const saveProfile = useMutation({
    mutationFn: () => api.updateProfile({ token: ctx.token, name: name.trim(), email: email.trim() }),
    onSuccess: () => { ctx.toast(t("profileSaved")); invalidate(); ctx.refresh(); },
    onError: (err) => { setError(errorText(lang, err)); ctx.toast(errorText(lang, err), "error"); },
  });
  const changePassword = useMutation({
    mutationFn: () => api.changePassword({ token: ctx.token, currentPassword, newPassword }),
    onSuccess: () => {
      ctx.toast(t("passwordChanged"));
      setCurrentPassword(""); setNewPassword("");
    },
    onError: (err) => { setError(errorText(lang, err)); ctx.toast(errorText(lang, err), "error"); },
  });
  const saveSettings = useMutation({
    mutationFn: (args: { pushEnabled?: boolean }) => api.updateSettings({ token: ctx.token, ...args }),
    onSuccess: () => { invalidate(); ctx.refresh(); },
    onError: (err) => ctx.toast(errorText(lang, err), "error"),
  });

  const sub = ctx.dashboard.subscription;

  return (
    <div className="fade-up">
      <header className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black">{t("accountTitle")}</h1>
        <DemoBadge lang={lang} />
      </header>

      <section className="hero-grad relative overflow-hidden rounded-[28px] p-5 text-white">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/20 text-2xl font-black backdrop-blur">
            {user.name.trim().charAt(0) || "?"}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-xl font-black">{user.name}</h2>
            <p className="font-bold text-white/90" dir="ltr">+213 {user.phone.slice(1)}</p>
            <p className="mt-1 text-sm font-semibold text-white/85">
              {t("memberSince")} {fmtDate(lang, user.createdAt)}
            </p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
          <div className="glass rounded-2xl px-2 py-3">
            <p className="font-black">{fmtMoney(lang, user.balanceDa)}</p>
            <p className="text-[11px] font-bold text-white/85">{t("currentBalance")}</p>
          </div>
          <div className="glass rounded-2xl px-2 py-3">
            <p className="font-black">{user.status === "active" ? t("active") : t("suspended")}</p>
            <p className="text-[11px] font-bold text-white/85">{t("accountStatus")}</p>
          </div>
          <div className="glass rounded-2xl px-2 py-3">
            <p className="truncate font-black">{user.simType}</p>
            <p className="text-[11px] font-bold text-white/85">{t("simInfo")}</p>
          </div>
        </div>
      </section>

      <SectionTitle>{t("personalInfo")}</SectionTitle>
      <div className="card p-5">
        <dl className="flex flex-col gap-2.5">
          <DetailRow label={t("phone")} value={user.phone} />
          <DetailRow label={t("accountType")} value={user.accountType === "prepaid" ? t("prepaid") : t("postpaid")} />
          <DetailRow label={t("role")} value={user.role === "admin" ? t("roleAdmin") : t("roleCustomer")} />
          {sub && <DetailRow label={t("activeSubscription")} value={subName(lang, sub)} />}
        </dl>
        <form className="mt-5 flex flex-col gap-3.5 border-t border-dashed border-[var(--border)] pt-5"
          onSubmit={(e) => { e.preventDefault(); setError(""); saveProfile.mutate(); }}>
          <h3 className="font-black">{t("editProfile")}</h3>
          <div>
            <label htmlFor="profile-name" className="mb-1.5 block text-sm font-extrabold">{t("fullName")}</label>
            <input id="profile-name" className="field" value={name} {...FIELDS.updateProfile.name}
              onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="profile-email" className="mb-1.5 block text-sm font-extrabold">{t("email")}</label>
            <input id="profile-email" className="field" type="email" value={email} dir="ltr" {...FIELDS.updateProfile.email}
              onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button type="submit" className="btn-primary" disabled={saveProfile.isPending}>
            {saveProfile.isPending ? t("loading") : t("save")}
          </button>
        </form>
      </div>

      <SectionTitle>{t("securitySettings")}</SectionTitle>
      <div className="card flex flex-col gap-5 p-5">
        <form className="flex flex-col gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            if (newPassword.length < 6) { setError(t("passwordTooShort")); return; }
            changePassword.mutate();
          }}>
          <h3 className="font-black">{t("changePassword")}</h3>
          <div>
            <label htmlFor="current-password" className="mb-1.5 block text-sm font-extrabold">{t("currentPassword")}</label>
            <input id="current-password" className="field" type="password" value={currentPassword} {...FIELDS.changePassword.currentPassword} dir="ltr" autoComplete="current-password"
              onChange={(e) => setCurrentPassword(e.target.value)} />
          </div>
          <div>
            <label htmlFor="new-password" className="mb-1.5 block text-sm font-extrabold">{t("newPassword")}</label>
            <input id="new-password" className="field" type="password" value={newPassword} {...FIELDS.changePassword.newPassword} dir="ltr" autoComplete="new-password"
              onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <button type="submit" className="btn-ghost" disabled={changePassword.isPending}>
            {changePassword.isPending ? t("loading") : t("changePassword")}
          </button>
        </form>

        <div className="border-t border-dashed border-[var(--border)] pt-5">
          <span className="mb-2 block text-sm font-extrabold">{t("language")}</span>
          <LanguageSwitcher lang={lang} setLang={ctx.setLang} />
        </div>

        <div>
          <span className="mb-2 block text-sm font-extrabold">{t("theme")}</span>
          <div className="flex gap-2" role="group" aria-label={t("theme")}>
            {([
              { value: "light", label: t("themeLight"), icon: Sun },
              { value: "dark", label: t("themeDark"), icon: Moon },
              { value: "system", label: t("themeSystem"), icon: Smartphone },
            ] as const).map(({ value, label, icon: Icon }) => (
              <button key={value} type="button" className="chip flex items-center gap-1.5"
                data-active={ctx.settings.theme === value}
                aria-pressed={ctx.settings.theme === value}
                onClick={() => ctx.setTheme(value)}>
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3 font-bold">
          <span className="flex items-center gap-2"><Bell size={18} className="text-[var(--accent)]" /> {t("pushNotifications")}</span>
          <input type="checkbox" checked={ctx.settings.pushEnabled}
            onChange={(e) => saveSettings.mutate({ pushEnabled: e.target.checked })}
            className="h-6 w-6 accent-[#009444]" aria-label={t("pushNotifications")} />
        </label>
        <FieldError message={error} />
      </div>

      <SectionTitle>{t("subscriptionsHistory")}</SectionTitle>
      <div className="card divide-y divide-[var(--border)]">
        {ctx.dashboard.subscriptions.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="truncate font-bold">{subName(lang, s)}</p>
              <p className="text-xs font-semibold text-[var(--dim)]">
                {fmtDate(lang, s.startsAt)} ← {fmtDate(lang, s.expiresAt)}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs font-black text-[var(--accent-deep)]">
              {s.status === "active" ? t("active") : s.status === "expired" ? t("expired") : t("replaced")}
            </span>
          </div>
        ))}
      </div>

      <SectionTitle>{t("accountHistory")}</SectionTitle>
      <TransactionList ctx={ctx} transactions={ctx.dashboard.transactions} />

      <div className="mt-7 grid gap-3 sm:grid-cols-2">
        <button type="button" className="btn-ghost flex items-center justify-center gap-2"
          onClick={() => ctx.go("developer")}>
          <Code2 size={18} /> {t("svcDeveloper")}
        </button>
        {user.role === "admin" && (
          <button type="button" className="btn-ghost flex items-center justify-center gap-2"
            onClick={() => ctx.go("admin")}>
            <ShieldCheck size={18} /> {t("svcAdmin")}
          </button>
        )}
        <button type="button" onClick={ctx.logout}
          className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--danger)]/50 bg-[var(--danger)]/10 px-4 py-3 font-extrabold text-[var(--danger)]">
          <LogOut size={18} /> {t("logout")}
        </button>
      </div>
      <div className="mt-8 flex items-center justify-center gap-2.5 text-[var(--dim)]">
        <Logo size={30} />
        <span className="text-sm font-bold" dir="ltr">{t("appName")}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Developer page: proposed Supabase schema, env template, setup instructions
// ---------------------------------------------------------------------------

const SUPABASE_SQL = `-- DZ MobilisCare Experience - proposed Supabase (PostgreSQL) schema
-- Run in the Supabase SQL editor. No real keys belong in this file.
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text unique not null,
  full_name text not null,
  email text,
  role text not null default 'customer' check (role in ('customer','admin')),
  status text not null default 'active' check (status in ('active','suspended')),
  balance_da numeric(12,2) not null default 0,
  sim_type text not null default 'eSIM',
  account_type text not null default 'prepaid' check (account_type in ('prepaid','postpaid')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.packages (
  id bigint generated always as identity primary key,
  slug text unique not null,
  category text not null check (category in ('internet','daily','weekly','monthly','calls','sms','combined')),
  name_ar text not null, name_fr text not null, name_en text not null,
  description_ar text default '', description_fr text default '', description_en text default '',
  price_da numeric(12,2) not null,
  data_gb numeric(10,2) not null default 0,
  call_minutes int not null default 0,       -- -1 = unlimited
  sms_count int not null default 0,          -- -1 = unlimited
  validity_days int not null,
  published boolean not null default true,
  popular boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  package_id bigint references public.packages (id),
  data_total_gb numeric(10,2) not null default 0,
  data_used_gb numeric(10,2) not null default 0,
  call_total_minutes int not null default 0,
  call_used_minutes int not null default 0,
  sms_total int not null default 0,
  sms_used int not null default 0,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'active' check (status in ('active','expired','replaced')),
  created_at timestamptz not null default now()
);
create index subscriptions_user_status_idx on public.subscriptions (user_id, status);

create table public.transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('recharge','activation','invoice_payment','adjustment')),
  amount_da numeric(12,2) not null,
  method text not null default 'demo_card',
  status text not null default 'completed' check (status in ('completed','pending','failed')),
  reference text unique not null,
  target_phone text default '',
  created_at timestamptz not null default now()
);
create index transactions_user_created_idx on public.transactions (user_id, created_at desc);

create table public.invoices (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  number text unique not null,
  period_label text not null,
  amount_da numeric(12,2) not null,
  status text not null default 'unpaid' check (status in ('paid','unpaid','overdue')),
  issued_at timestamptz not null default now(),
  due_at timestamptz not null,
  paid_at timestamptz,
  details jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table public.complaints (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reference text unique not null,
  category text not null,
  subject text not null,
  details text not null,
  status text not null default 'submitted'
    check (status in ('submitted','under_review','in_progress','resolved','closed')),
  attachment_path text,  -- Supabase Storage object path
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.complaint_replies (
  id bigint generated always as identity primary key,
  complaint_id bigint not null references public.complaints (id) on delete cascade,
  author_id uuid references public.profiles (id),
  author_role text not null check (author_role in ('customer','support')),
  body text not null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  category text not null default 'announcement',
  title_ar text not null, title_fr text default '', title_en text default '',
  body_ar text default '', body_fr text default '', body_en text default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_read_idx on public.notifications (user_id, read);

create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  language text not null default 'ar' check (language in ('ar','fr','en')),
  theme text not null default 'system' check (theme in ('light','dark','system')),
  push_enabled boolean not null default true
);

create table public.agencies (
  id bigint generated always as identity primary key,
  place_id text unique not null,
  name text not null,
  address text default '', locality text default '', region text default '',
  lat double precision not null, lng double precision not null,
  phone text default '',
  hours jsonb not null default '[]'
);

create table public.admin_roles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- Row Level Security ---------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.packages enable row level security;
alter table public.subscriptions enable row level security;
alter table public.transactions enable row level security;
alter table public.invoices enable row level security;
alter table public.complaints enable row level security;
alter table public.complaint_replies enable row level security;
alter table public.notifications enable row level security;
alter table public.user_settings enable row level security;
alter table public.agencies enable row level security;
alter table public.admin_roles enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_roles where user_id = auth.uid());
$$;

-- Users see and edit only their own rows; admins see everything.
create policy "own profile" on public.profiles
  for all using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
create policy "public packages" on public.packages
  for select using (published or public.is_admin());
create policy "admin packages" on public.packages
  for all using (public.is_admin()) with check (public.is_admin());
create policy "own subscriptions" on public.subscriptions
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "own transactions" on public.transactions
  for select using (user_id = auth.uid() or public.is_admin());
create policy "own invoices" on public.invoices
  for select using (user_id = auth.uid() or public.is_admin());
create policy "own complaints" on public.complaints
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "complaint replies" on public.complaint_replies
  for all using (
    public.is_admin() or exists (
      select 1 from public.complaints c
      where c.id = complaint_id and c.user_id = auth.uid()))
  with check (
    public.is_admin() or exists (
      select 1 from public.complaints c
      where c.id = complaint_id and c.user_id = auth.uid()));
create policy "own notifications" on public.notifications
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "own settings" on public.user_settings
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "public agencies" on public.agencies for select using (true);
create policy "admin roles" on public.admin_roles
  for all using (public.is_admin()) with check (public.is_admin());

-- Balance changes, activations and payments must run in Edge Functions with
-- the service-role key on the server only. Never expose that key to clients.
`;

const ENV_TEMPLATE = `# DZ MobilisCare Experience - environment template (no real values)
# Copy to .env.local for local development; set the same names in your host.

# Supabase (public anon key is safe in the browser; RLS protects the data)
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key

# Server-only secrets - NEVER prefix with NEXT_PUBLIC_, never ship to clients
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# SMS provider for real OTP (leave empty to stay in clearly labeled demo mode)
SMS_PROVIDER_API_KEY=
SMS_SENDER_ID=

# Authorized telecom / payment integrations (leave empty = simulated demo)
TELECOM_API_BASE_URL=
TELECOM_API_KEY=
PAYMENT_GATEWAY_KEY=

# App
APP_ENV=demo
DEFAULT_LANGUAGE=ar
`;

const SETUP_STEPS: Record<Lang, string[]> = {
  ar: [
    "أنشئ مشروعًا في Supabase ثم الصق مخطط SQL أعلاه في محرّر SQL ونفّذه.",
    "فعّل تسجيل الدخول بالهاتف في Authentication، واربط مزوّد SMS شرعيًا قبل إيقاف وضع Demo لرمز التحقق.",
    "انسخ قالب متغيرات البيئة إلى .env.local واملأ القيم من إعدادات مشروعك؛ لا تضع مفتاح service-role في الواجهة أبدًا.",
    "أنشئ حاوية Storage باسم complaint-attachments بسياسات تسمح لكل مستخدم بملفاته فقط.",
    "انقل عمليات الرصيد والتفعيل والدفع إلى Edge Functions تعمل بمفتاح service-role على الخادم فقط.",
    "ازرع الباقات والوكالات من لوحة الإدارة أو بملف seed، وامنح حسابك دور مدير في جدول admin_roles.",
    "للنشر: ابنِ الواجهة (React + TypeScript + Tailwind) وانشرها على مضيفك، ثم عيّن متغيرات البيئة نفسها هناك.",
    "لا تربط أي واجهة اتصالات أو دفع حقيقية إلا بصلاحية رسمية؛ حتى ذلك الحين أبقِ وسم Demo واضحًا في كل عملية.",
  ],
  fr: [
    "Créez un projet Supabase, collez le schéma SQL ci-dessus dans l'éditeur SQL et exécutez-le.",
    "Activez la connexion par téléphone dans Authentication et branchez un fournisseur SMS légitime avant de quitter le mode Démo pour l'OTP.",
    "Copiez le modèle de variables d'environnement vers .env.local et remplissez les valeurs depuis votre projet ; ne mettez jamais la clé service-role côté client.",
    "Créez un bucket Storage « complaint-attachments » avec des politiques limitées aux fichiers de chaque utilisateur.",
    "Déplacez solde, activations et paiements dans des Edge Functions utilisant la clé service-role côté serveur uniquement.",
    "Semez les forfaits et agences via le panneau admin ou un fichier seed, et donnez le rôle admin à votre compte dans admin_roles.",
    "Déploiement : construisez le front (React + TypeScript + Tailwind), publiez-le chez votre hébergeur et définissez les mêmes variables d'environnement.",
    "Ne branchez aucune API télécom ou de paiement réelle sans autorisation officielle ; gardez l'étiquette Démo visible jusque-là.",
  ],
  en: [
    "Create a Supabase project, paste the SQL schema above into the SQL editor and run it.",
    "Enable phone sign-in in Authentication and connect a legitimate SMS provider before leaving demo OTP mode.",
    "Copy the env template to .env.local and fill values from your project settings; never put the service-role key in frontend code.",
    "Create a Storage bucket named complaint-attachments with policies scoped to each user's own files.",
    "Move balance, activation and payment operations into Edge Functions using the service-role key server-side only.",
    "Seed packages and agencies from the admin dashboard or a seed file, and grant your account the admin role in admin_roles.",
    "Deploy: build the frontend (React + TypeScript + Tailwind), publish it on your host, and set the same environment variables there.",
    "Connect no real telecom or payment API without official authorization; keep the Demo label visible until then.",
  ],
};

export function DeveloperScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      ctx.toast(t("copied"));
    } catch {
      ctx.toast(errorText(lang, new Error("generic")), "error");
    }
  };
  const block = (title: string, text: string, filename: string) => (
    <section className="card mt-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] p-4">
        <h2 className="flex items-center gap-2 font-black"><FileText size={18} className="text-[var(--accent)]" /> {title}</h2>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-sm"
            onClick={() => void copyText(text)}>
            <Copy size={15} /> {t("copy")}
          </button>
          <button type="button" className="btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-sm"
            onClick={() => downloadTextFile(text, filename)}>
            <Download size={15} /> {t("download")}
          </button>
        </div>
      </div>
      <pre dir="ltr" className="max-h-96 overflow-auto bg-[#07130d] p-4 text-left text-xs leading-relaxed text-[#b9f0cd]">
        {text}
      </pre>
    </section>
  );

  return (
    <div className="fade-up">
      <ScreenHeader ctx={ctx} title={t("developerTitle")} />
      <p className="rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-4 font-semibold leading-relaxed text-[var(--dim)]">
        {t("developerIntro")}
      </p>
      {block(t("supabaseSchema"), SUPABASE_SQL, "supabase-schema.sql")}
      {block(t("envTemplate"), ENV_TEMPLATE, ".env.example")}
      <SectionTitle>{t("setupInstructions")}</SectionTitle>
      <ol className="flex flex-col gap-2.5">
        {SETUP_STEPS[lang].map((step, i) => (
          <li key={i} className="card flex items-start gap-3 p-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black text-white"
              style={{ background: "linear-gradient(135deg,var(--accent-deep),var(--accent))" }}>
              {i + 1}
            </span>
            <span className="font-semibold leading-relaxed">{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-5 flex items-center gap-2 text-sm font-bold text-[var(--dim)]">
        <Wallet size={16} /> {t("demoNote")}
      </p>
    </div>
  );
}
