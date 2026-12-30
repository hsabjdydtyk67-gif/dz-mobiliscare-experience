import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  BellRing, ChartColumn, Headset, Megaphone, Package, Pencil, Plus,
  Search, ShieldCheck, Trash2, Users, Wallet,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { errorText, type DictKey } from "./i18n";
import {
  EmptyState, FieldError, SectionTitle, Sheet, fmtDateTime, fmtMoney, fmtNum,
  type AppCtx, type Pkg,
} from "./ui";
import { ScreenHeader, useInvalidate } from "./screens";
import { ComplaintCard, complaintStatusKey } from "./screens2";

type AdminUser = ApiResponse<typeof api, "adminListUsers">["users"][number];
type AdminComplaint = ApiResponse<typeof api, "adminListComplaints">["complaints"][number];

type Tab = "stats" | "users" | "packages" | "complaints" | "announce" | "analytics";

export function AdminScreen({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const [tab, setTab] = useState<Tab>("stats");

  if (ctx.user.role !== "admin") {
    return (
      <div className="fade-up">
        <ScreenHeader ctx={ctx} title={t("adminTitle")} />
        <EmptyState icon={<ShieldCheck size={26} />} text={t("adminOnly")} />
      </div>
    );
  }

  const tabs: { value: Tab; label: string; icon: typeof ChartColumn }[] = [
    { value: "stats", label: t("adminStats"), icon: ChartColumn },
    { value: "users", label: t("adminUsers"), icon: Users },
    { value: "packages", label: t("adminPackages"), icon: Package },
    { value: "complaints", label: t("adminComplaints"), icon: Headset },
    { value: "announce", label: t("adminAnnounce"), icon: Megaphone },
    { value: "analytics", label: t("adminAnalytics"), icon: Wallet },
  ];

  return (
    <div className="fade-up">
      <ScreenHeader ctx={ctx} title={t("adminTitle")} backTo="account" />
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label={t("adminTitle")}>
        {tabs.map(({ value, label, icon: Icon }) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value}
            className="chip flex items-center gap-1.5" data-active={tab === value}
            onClick={() => setTab(value)}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>
      <div className="mt-5">
        {tab === "stats" && <AdminStats ctx={ctx} />}
        {tab === "users" && <AdminUsers ctx={ctx} />}
        {tab === "packages" && <AdminPackages ctx={ctx} />}
        {tab === "complaints" && <AdminComplaints ctx={ctx} />}
        {tab === "announce" && <AdminAnnounce ctx={ctx} />}
        {tab === "analytics" && <AdminAnalytics ctx={ctx} />}
      </div>
      <p className="sr-only">{lang}</p>
    </div>
  );
}

function useOverview(ctx: AppCtx) {
  return useQuery({
    queryKey: ["admin-overview", ctx.token],
    queryFn: () => api.adminOverview({ token: ctx.token }),
  });
}

function AdminStats({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const query = useOverview(ctx);
  const data = query.data;
  if (query.isPending) return <p className="py-10 text-center font-bold text-[var(--dim)]">{t("loading")}</p>;
  if (!data) return <EmptyState icon={<ChartColumn size={26} />} text={errorText(lang, query.error)} />;
  const stats: { label: string; value: string }[] = [
    { label: t("totalUsers"), value: fmtNum(lang, data.totalUsers) },
    { label: t("activeUsers"), value: fmtNum(lang, data.activeUsers) },
    { label: t("totalComplaints"), value: fmtNum(lang, data.totalComplaints) },
    { label: t("pendingComplaints"), value: fmtNum(lang, data.pendingComplaints) },
    { label: t("totalPackages"), value: fmtNum(lang, data.totalPackages) },
    { label: t("totalTransactions"), value: fmtNum(lang, data.totalTransactions) },
    { label: t("transactionVolume"), value: fmtMoney(lang, data.transactionVolumeDa) },
  ];
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stats.map(({ label, value }) => (
          <div key={label} className="card px-4 py-5 text-center">
            <p className="text-2xl font-black text-[var(--accent-deep)]">{value}</p>
            <p className="mt-1 text-sm font-bold text-[var(--dim)]">{label}</p>
          </div>
        ))}
      </div>
      <SectionTitle>{t("recentTransactions")}</SectionTitle>
      <div className="card divide-y divide-[var(--border)]">
        {data.recentTransactions.map((tx) => (
          <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="truncate font-bold">
                {lang === "ar" ? tx.titleAr : lang === "fr" ? tx.titleFr : tx.titleEn}
              </p>
              <p className="text-xs font-semibold text-[var(--dim)]">
                {fmtDateTime(lang, tx.createdAt)} · <span dir="ltr">{tx.reference}</span>
              </p>
            </div>
            <p className="shrink-0 font-black" style={{ color: tx.amountDa >= 0 ? "var(--accent)" : "var(--text)" }}>
              {tx.amountDa >= 0 ? "+" : "−"}{fmtMoney(lang, Math.abs(tx.amountDa))}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminAnalytics({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const query = useOverview(ctx);
  const data = query.data;
  if (query.isPending) return <p className="py-10 text-center font-bold text-[var(--dim)]">{t("loading")}</p>;
  if (!data) return <EmptyState icon={<ChartColumn size={26} />} text={errorText(lang, query.error)} />;

  const statusData = data.complaintsByStatus.map((row) => ({
    label: t(complaintStatusKey(row.status as AdminComplaint["status"])),
    value: row.count,
  }));
  const categoryLabels: Record<string, DictKey> = {
    internet: "catInternet", daily: "catDaily", weekly: "catWeekly",
    monthly: "catMonthly", calls: "catCalls", sms: "catSms", combined: "catCombined",
  };
  const categoryData = data.packagesByCategory.map((row) => ({
    label: categoryLabels[row.category] ? t(categoryLabels[row.category] as DictKey) : row.category,
    value: row.count,
  }));
  const dayData = data.transactionsByDay.map((row) => ({
    label: row.day.slice(5), value: row.count, volume: row.volumeDa,
  }));

  const chart = (title: string, rows: { label: string; value: number }[], unit: string) => (
    <section className="card mt-4 p-4">
      <h2 className="font-black">{title}</h2>
      <div dir="ltr" className="mt-2">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={rows} margin={{ top: 8, right: 6, bottom: 0, left: -18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--dim)" }}
              interval="preserveStartEnd" tickLine={false} axisLine={{ stroke: "var(--border)" }} />
            <YAxis domain={[0, "auto"]} allowDecimals={false}
              tick={{ fontSize: 11, fill: "var(--dim)" }} tickLine={false} axisLine={false} />
            <Tooltip
              formatter={(value: number) => [`${fmtNum(lang, value)} ${unit}`, ""]}
              contentStyle={{
                background: "var(--surface)", border: "1px solid var(--border)",
                borderRadius: 14, fontFamily: "inherit", fontWeight: 700,
              }} />
            <Bar dataKey="value" radius={[6, 6, 0, 0]}>
              {rows.map((row, i) => (
                <Cell key={`${row.label}-${i}`} fill={i % 2 === 0 ? "#009444" : "#7ac74f"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );

  return (
    <div>
      {chart(t("transactionsLast14"), dayData, t("totalTransactions"))}
      {chart(t("complaintsByStatus"), statusData, t("totalComplaints"))}
      {chart(t("packagesByCategory"), categoryData, t("totalPackages"))}
    </div>
  );
}

function AdminUsers({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const invalidate = useInvalidate();
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["admin-users", ctx.token, search],
    queryFn: () => api.adminListUsers({ token: ctx.token, search }),
  });
  const setStatus = useMutation({
    mutationFn: (args: { userId: number; status: "active" | "suspended" }) =>
      api.adminSetUserStatus({ token: ctx.token, ...args }),
    onSuccess: () => { ctx.toast(t("userUpdated")); invalidate(); void query.refetch(); },
    onError: (error) => ctx.toast(errorText(lang, error), "error"),
  });
  const setRole = useMutation({
    mutationFn: (args: { userId: number; role: "customer" | "admin" }) =>
      api.adminSetUserRole({ token: ctx.token, ...args }),
    onSuccess: () => { ctx.toast(t("userUpdated")); invalidate(); void query.refetch(); },
    onError: (error) => ctx.toast(errorText(lang, error), "error"),
  });

  const users: AdminUser[] = query.data?.users ?? [];
  return (
    <div>
      <div className="relative">
        <Search size={19} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input className="field ps-11" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchUsers")} aria-label={t("searchUsers")} {...FIELDS.adminListUsers.search} />
      </div>
      <div className="mt-4 flex flex-col gap-3">
        {users.map((user) => (
          <article key={user.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-black">{user.name}</h2>
                <p className="text-sm font-semibold text-[var(--dim)]" dir="ltr">
                  {user.phone}{user.email ? ` · ${user.email}` : ""}
                </p>
              </div>
              <div className="flex gap-1.5">
                <span className="rounded-full bg-[var(--surface-2)] border border-[var(--border)] px-2.5 py-1 text-xs font-black">
                  {user.role === "admin" ? t("roleAdmin") : t("roleCustomer")}
                </span>
                <span className="rounded-full px-2.5 py-1 text-xs font-black"
                  style={{
                    background: user.status === "active" ? "color-mix(in srgb, var(--accent) 16%, transparent)" : "color-mix(in srgb, var(--danger) 16%, transparent)",
                  }}>
                  {user.status === "active" ? t("active") : t("suspended")}
                </span>
              </div>
            </div>
            <p className="mt-2 text-sm font-bold text-[var(--dim)]">
              {t("balance")}: {fmtMoney(lang, user.balanceDa)} · {user.simType} ·{" "}
              {user.accountType === "prepaid" ? t("prepaid") : t("postpaid")}
            </p>
            <div className="mt-3.5 flex flex-wrap gap-2">
              {user.status === "active" ? (
                <button type="button" className="btn-ghost px-3.5 py-2 text-sm"
                  disabled={setStatus.isPending}
                  onClick={() => setStatus.mutate({ userId: user.id, status: "suspended" })}>
                  {t("suspend")}
                </button>
              ) : (
                <button type="button" className="btn-primary px-3.5 py-2 text-sm"
                  disabled={setStatus.isPending}
                  onClick={() => setStatus.mutate({ userId: user.id, status: "active" })}>
                  {t("reactivate")}
                </button>
              )}
              {user.role === "customer" ? (
                <button type="button" className="btn-ghost px-3.5 py-2 text-sm"
                  disabled={setRole.isPending}
                  onClick={() => setRole.mutate({ userId: user.id, role: "admin" })}>
                  {t("makeAdmin")}
                </button>
              ) : (
                <button type="button" className="btn-ghost px-3.5 py-2 text-sm"
                  disabled={setRole.isPending}
                  onClick={() => setRole.mutate({ userId: user.id, role: "customer" })}>
                  {t("removeAdmin")}
                </button>
              )}
            </div>
          </article>
        ))}
        {users.length === 0 && !query.isPending && (
          <EmptyState icon={<Users size={26} />} text={t("noNotifications")} />
        )}
      </div>
    </div>
  );
}

interface PackageForm {
  id?: number;
  category: Pkg["category"];
  nameAr: string; nameFr: string; nameEn: string;
  descAr: string; descFr: string; descEn: string;
  priceDa: string; dataGb: string; callMin: string; smsCount: string;
  validityDays: string; published: boolean; popular: boolean;
}

const EMPTY_FORM: PackageForm = {
  category: "internet", nameAr: "", nameFr: "", nameEn: "",
  descAr: "", descFr: "", descEn: "",
  priceDa: "1000", dataGb: "10", callMin: "0", smsCount: "0",
  validityDays: "30", published: true, popular: false,
};

function AdminPackages({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const invalidate = useInvalidate();
  const [form, setForm] = useState<PackageForm | null>(null);
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["admin-packages", ctx.token],
    queryFn: () => api.adminListPackages({ token: ctx.token }),
  });
  const save = useMutation({
    mutationFn: (f: PackageForm) => api.adminSavePackage({
      token: ctx.token, id: f.id, category: f.category,
      nameAr: f.nameAr.trim(), nameFr: f.nameFr.trim(), nameEn: f.nameEn.trim(),
      descAr: f.descAr, descFr: f.descFr, descEn: f.descEn,
      priceDa: Number(f.priceDa), dataGb: Number(f.dataGb),
      callMin: Number(f.callMin), smsCount: Number(f.smsCount),
      validityDays: Number(f.validityDays),
      published: f.published, popular: f.popular,
    }),
    onSuccess: () => {
      setForm(null);
      ctx.toast(t("packageSaved"));
      invalidate(); ctx.refresh(); void query.refetch();
    },
    onError: (err) => { setError(errorText(lang, err)); ctx.toast(errorText(lang, err), "error"); },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.adminDeletePackage({ token: ctx.token, id }),
    onSuccess: () => { ctx.toast(t("packageDeleted")); invalidate(); ctx.refresh(); void query.refetch(); },
    onError: (err) => ctx.toast(errorText(lang, err), "error"),
  });
  const togglePublish = useMutation({
    mutationFn: (pkg: Pkg) => api.adminSavePackage({
      token: ctx.token, id: pkg.id, category: pkg.category,
      nameAr: pkg.nameAr, nameFr: pkg.nameFr, nameEn: pkg.nameEn,
      descAr: pkg.descAr, descFr: pkg.descFr, descEn: pkg.descEn,
      priceDa: pkg.priceDa, dataGb: pkg.dataGb, callMin: pkg.callMin,
      smsCount: pkg.smsCount, validityDays: pkg.validityDays,
      published: !pkg.published, popular: pkg.popular,
    }),
    onSuccess: () => { ctx.toast(t("packageSaved")); invalidate(); ctx.refresh(); void query.refetch(); },
    onError: (err) => ctx.toast(errorText(lang, err), "error"),
  });

  const packages = query.data?.packages ?? [];
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setError("");
    if (!form.nameAr.trim() || !form.nameFr.trim() || !form.nameEn.trim()) {
      setError(t("requiredField"));
      return;
    }
    save.mutate(form);
  };

  return (
    <div>
      <button type="button" className="btn-primary flex items-center gap-2"
        onClick={() => { setForm({ ...EMPTY_FORM }); setError(""); }}>
        <Plus size={18} /> {t("newPackage")}
      </button>
      <div className="mt-4 flex flex-col gap-3">
        {packages.map((pkg) => (
          <article key={pkg.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-black leading-snug">
                  {lang === "ar" ? pkg.nameAr : lang === "fr" ? pkg.nameFr : pkg.nameEn}
                </h2>
                <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
                  {fmtMoney(lang, pkg.priceDa)} · {fmtNum(lang, pkg.dataGb, 1)} {t("gb")} ·{" "}
                  {fmtNum(lang, pkg.validityDays)} {t("days")}
                </p>
              </div>
              <span className="rounded-full px-2.5 py-1 text-xs font-black"
                style={{
                  background: pkg.published ? "color-mix(in srgb, var(--accent) 16%, transparent)" : "var(--surface-2)",
                  color: pkg.published ? "var(--accent-deep)" : "var(--dim)",
                }}>
                {pkg.published ? t("published") : t("unpublished")}
              </span>
            </div>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <button type="button" className="btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-sm"
                onClick={() => {
                  setError("");
                  setForm({
                    id: pkg.id, category: pkg.category,
                    nameAr: pkg.nameAr, nameFr: pkg.nameFr, nameEn: pkg.nameEn,
                    descAr: pkg.descAr, descFr: pkg.descFr, descEn: pkg.descEn,
                    priceDa: String(pkg.priceDa), dataGb: String(pkg.dataGb),
                    callMin: String(pkg.callMin), smsCount: String(pkg.smsCount),
                    validityDays: String(pkg.validityDays),
                    published: pkg.published, popular: pkg.popular,
                  });
                }}>
                <Pencil size={15} /> {t("editPackage")}
              </button>
              <button type="button" className="btn-ghost px-3.5 py-2 text-sm"
                disabled={togglePublish.isPending} onClick={() => togglePublish.mutate(pkg)}>
                {pkg.published ? t("unpublish") : t("publish")}
              </button>
              <button type="button" aria-label={`${t("delete")}: ${pkg.nameEn}`}
                className="flex items-center gap-1.5 rounded-2xl border border-[var(--danger)]/50 bg-[var(--danger)]/10 px-3.5 py-2 text-sm font-extrabold text-[var(--danger)]"
                disabled={remove.isPending} onClick={() => remove.mutate(pkg.id)}>
                <Trash2 size={15} /> {t("delete")}
              </button>
            </div>
          </article>
        ))}
      </div>

      <Sheet open={form !== null} title={form?.id ? t("editPackage") : t("newPackage")}
        closeLabel={t("cancel")} onClose={() => setForm(null)}>
        {form && (
          <form onSubmit={submitForm} className="flex flex-col gap-3.5" noValidate>
            <div>
              <label htmlFor="pkg-category" className="mb-1.5 block text-sm font-extrabold">{t("category")}</label>
              <select id="pkg-category" className="field" value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as Pkg["category"] })}>
                {(["internet", "daily", "weekly", "monthly", "calls", "sms", "combined"] as const).map((c) => (
                  <option key={c} value={c}>
                    {t((c === "internet" ? "catInternet" : c === "daily" ? "catDaily" : c === "weekly" ? "catWeekly"
                      : c === "monthly" ? "catMonthly" : c === "calls" ? "catCalls" : c === "sms" ? "catSms" : "catCombined") as DictKey)}
                  </option>
                ))}
              </select>
            </div>
            {([
              { key: "nameAr", label: t("nameAr") },
              { key: "nameFr", label: t("nameFr") },
              { key: "nameEn", label: t("nameEn") },
            ] as const).map(({ key, label }) => (
              <div key={key}>
                <label htmlFor={`pkg-${key}`} className="mb-1.5 block text-sm font-extrabold">{label}</label>
                <input id={`pkg-${key}`} className="field" value={form[key]} {...FIELDS.adminSavePackage[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-3">
              {([
                { key: "priceDa", label: `${t("price")} (${t("da")})` },
                { key: "dataGb", label: `${t("dataAllowance")} (${t("gb")})` },
                { key: "callMin", label: `${t("callAllowance")} (${t("min")}, -1 = ∞)` },
                { key: "smsCount", label: `${t("smsAllowance")} (-1 = ∞)` },
                { key: "validityDays", label: `${t("validity")} (${t("days")})` },
              ] as const).map(({ key, label }) => (
                <div key={key}>
                  <label htmlFor={`pkg-${key}`} className="mb-1.5 block text-sm font-extrabold">{label}</label>
                  <input id={`pkg-${key}`} className="field" type="number" inputMode="decimal" {...FIELDS.adminSavePackage[key]}
                    value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-5">
              <label className="flex cursor-pointer items-center gap-2 font-bold">
                <input type="checkbox" checked={form.published}
                  onChange={(e) => setForm({ ...form, published: e.target.checked })}
                  className="h-5 w-5 accent-[#009444]" />
                {t("published")}
              </label>
              <label className="flex cursor-pointer items-center gap-2 font-bold">
                <input type="checkbox" checked={form.popular}
                  onChange={(e) => setForm({ ...form, popular: e.target.checked })}
                  className="h-5 w-5 accent-[#009444]" />
                {t("popular")}
              </label>
            </div>
            <FieldError message={error} />
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="btn-ghost" onClick={() => setForm(null)}>{t("cancel")}</button>
              <button type="submit" className="btn-primary" disabled={save.isPending}>
                {save.isPending ? t("loading") : t("save")}
              </button>
            </div>
          </form>
        )}
      </Sheet>
    </div>
  );
}

function AdminComplaints({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const invalidate = useInvalidate();
  const [search, setSearch] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const query = useQuery({
    queryKey: ["admin-complaints", ctx.token, search],
    queryFn: () => api.adminListComplaints({ token: ctx.token, search }),
  });
  const setStatus = useMutation({
    mutationFn: (args: { complaintId: number; status: AdminComplaint["status"] }) =>
      api.adminSetComplaintStatus({ token: ctx.token, ...args }),
    onSuccess: () => { ctx.toast(t("statusUpdated")); invalidate(); void query.refetch(); },
    onError: (error) => ctx.toast(errorText(lang, error), "error"),
  });
  const reply = useMutation({
    mutationFn: (complaintId: number) => api.adminReplyComplaint({
      token: ctx.token, complaintId, body: (replyDrafts[complaintId] ?? "").trim(),
    }),
    onSuccess: (_data, complaintId) => {
      setReplyDrafts((d) => ({ ...d, [complaintId]: "" }));
      ctx.toast(t("complaintReplySent"));
      invalidate(); void query.refetch();
    },
    onError: (error) => ctx.toast(errorText(lang, error), "error"),
  });

  const complaints = query.data?.complaints ?? [];
  const statuses: AdminComplaint["status"][] = [
    "submitted", "under_review", "in_progress", "resolved", "closed",
  ];

  return (
    <div>
      <div className="relative">
        <Search size={19} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input className="field ps-11" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchComplaints")} aria-label={t("searchComplaints")} {...FIELDS.adminListComplaints.search} />
      </div>
      <div className="mt-4 flex flex-col gap-4">
        {complaints.map((complaint) => (
          <div key={complaint.id}>
            <ComplaintCard ctx={ctx} complaint={complaint} showCustomer
              replyDraft={replyDrafts[complaint.id] ?? ""}
              onReplyDraft={(value: string) => setReplyDrafts((d) => ({ ...d, [complaint.id]: value }))}
              onReply={() => reply.mutate(complaint.id)}
              replyBusy={reply.isPending} />
            <div className="mt-2 flex items-center gap-2.5 px-1">
              <label htmlFor={`complaint-status-${complaint.id}`} className="text-sm font-extrabold">
                {t("changeStatus")}
              </label>
              <select id={`complaint-status-${complaint.id}`} className="field w-auto py-2"
                value={complaint.status}
                onChange={(e) => setStatus.mutate({
                  complaintId: complaint.id,
                  status: e.target.value as AdminComplaint["status"],
                })}>
                {statuses.map((status) => (
                  <option key={status} value={status}>{t(complaintStatusKey(status))}</option>
                ))}
              </select>
            </div>
          </div>
        ))}
        {complaints.length === 0 && !query.isPending && (
          <EmptyState icon={<Headset size={26} />} text={t("noComplaints")} />
        )}
      </div>
    </div>
  );
}

function AdminAnnounce({ ctx }: { ctx: AppCtx }) {
  const { t, lang } = ctx;
  const invalidate = useInvalidate();
  const [category, setCategory] = useState<"announcement" | "offer" | "expiry" | "low_balance">("announcement");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");

  const send = useMutation({
    mutationFn: () => api.adminSendAnnouncement({
      token: ctx.token, category, title: title.trim(), body: body.trim(),
    }),
    onSuccess: (data) => {
      ctx.toast(`${t("announcementSent")} ${fmtNum(lang, data.sentTo)} ${t("customers")}`);
      setTitle(""); setBody(""); setError("");
      invalidate(); ctx.refresh();
    },
    onError: (err) => { setError(errorText(lang, err)); ctx.toast(errorText(lang, err), "error"); },
  });

  return (
    <form className="card flex flex-col gap-4 p-5" noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setError("");
        if (title.trim().length < 3 || body.trim().length < 3) {
          setError(t("requiredField"));
          return;
        }
        send.mutate();
      }}>
      <h2 className="flex items-center gap-2 text-lg font-black">
        <BellRing size={20} className="text-[var(--accent)]" /> {t("adminAnnounce")}
      </h2>
      <div>
        <label htmlFor="announce-category" className="mb-1.5 block text-sm font-extrabold">{t("category")}</label>
        <select id="announce-category" className="field" value={category}
          onChange={(e) => setCategory(e.target.value as typeof category)}>
          <option value="announcement">{t("adminAnnounce")}</option>
          <option value="offer">{t("offers")}</option>
          <option value="expiry">{t("expiresOn")}</option>
          <option value="low_balance">{t("currentBalance")}</option>
        </select>
      </div>
      <div>
        <label htmlFor="announce-title" className="mb-1.5 block text-sm font-extrabold">{t("announcementTitle")}</label>
        <input id="announce-title" className="field" value={title} {...FIELDS.adminSendAnnouncement.title}
          onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <label htmlFor="announce-body" className="mb-1.5 block text-sm font-extrabold">{t("announcementBody")}</label>
        <textarea id="announce-body" className="field min-h-28" value={body} {...FIELDS.adminSendAnnouncement.body}
          onChange={(e) => setBody(e.target.value)} />
      </div>
      <FieldError message={error} />
      <button type="submit" className="btn-primary flex w-full items-center justify-center gap-2"
        disabled={send.isPending}>
        <Megaphone size={18} /> {send.isPending ? t("loading") : t("sendAnnouncement")}
      </button>
    </form>
  );
}
