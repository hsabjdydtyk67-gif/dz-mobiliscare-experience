// Actions for DZ MobilisCare Experience — an unofficial demo telecom
// customer-care app. All operations are simulated inside this artifact's
// database: no real SMS, payment, or network activation ever happens.
// Business errors are thrown with stable codes (e.g. "insufficient_balance")
// that the client localizes.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";
import { ensureSeed, seedNewUser } from "./seed";
import { DAY_MS, hashPassword, newReference, newSalt, newToken, normalizePhone } from "./util";

// Demo OTP codes are returned in the API response (no SMS provider is
// connected), so login/recovery codes are issued ONLY for the seeded demo
// customer accounts — never for arbitrary registered numbers or the admin,
// otherwise anyone knowing a phone number could take over that account.
// Registration codes are safe to return: they only create a brand-new
// account for a number that is not registered yet.
const DEMO_OTP_PHONES = new Set(["0661234567", "0770987654", "0555123456", "0665987123"]);

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

const userShape = z.object({
  id: z.number(), phone: z.string(), name: z.string(), email: z.string(),
  role: z.enum(["customer", "admin"]), status: z.enum(["active", "suspended"]),
  balanceDa: z.number(), simType: z.string(),
  accountType: z.enum(["prepaid", "postpaid"]), createdAt: z.string(),
});
const packageShape = z.object({
  id: z.number(), slug: z.string(),
  category: z.enum(["internet", "daily", "weekly", "monthly", "calls", "sms", "combined"]),
  nameAr: z.string(), nameFr: z.string(), nameEn: z.string(),
  descAr: z.string(), descFr: z.string(), descEn: z.string(),
  priceDa: z.number(), dataGb: z.number(), callMin: z.number(), smsCount: z.number(),
  validityDays: z.number(), published: z.boolean(), popular: z.boolean(),
});
const offerShape = z.object({
  id: z.number(), slug: z.string(),
  titleAr: z.string(), titleFr: z.string(), titleEn: z.string(),
  descAr: z.string(), descFr: z.string(), descEn: z.string(),
  priceDa: z.number().nullable(),
  validityAr: z.string(), validityFr: z.string(), validityEn: z.string(),
  benefitsAr: z.string(), benefitsFr: z.string(), benefitsEn: z.string(),
  termsAr: z.string(), termsFr: z.string(), termsEn: z.string(),
  imageKey: z.string(), packageSlug: z.string().nullable(),
});
const agencyShape = z.object({
  id: z.number(), placeId: z.string(), name: z.string(), address: z.string(),
  locality: z.string(), region: z.string(), lat: z.number(), lng: z.number(),
  phone: z.string(), hours: z.array(z.string()),
});
const subscriptionShape = z.object({
  id: z.number(), packageId: z.number().nullable(),
  packageNameAr: z.string(), packageNameFr: z.string(), packageNameEn: z.string(),
  dataTotalGb: z.number(), dataUsedGb: z.number(),
  callTotalMin: z.number(), callUsedMin: z.number(),
  smsTotal: z.number(), smsUsed: z.number(),
  startsAt: z.string(), expiresAt: z.string(),
  status: z.enum(["active", "expired", "replaced"]),
});
const txShape = z.object({
  id: z.number(),
  type: z.enum(["recharge", "activation", "invoice_payment", "adjustment"]),
  titleAr: z.string(), titleFr: z.string(), titleEn: z.string(),
  amountDa: z.number(), method: z.string(),
  status: z.enum(["completed", "pending", "failed"]),
  reference: z.string(), targetPhone: z.string(), createdAt: z.string(),
});
const invoiceShape = z.object({
  id: z.number(), number: z.string(), periodLabel: z.string(),
  amountDa: z.number(), status: z.enum(["paid", "unpaid", "overdue"]),
  issuedAt: z.string(), dueAt: z.string(), paidAt: z.string().nullable(),
  details: z.array(z.object({
    labelAr: z.string(), labelFr: z.string(), labelEn: z.string(), amountDa: z.number(),
  })),
});
const notificationShape = z.object({
  id: z.number(), category: z.string(),
  titleAr: z.string(), titleFr: z.string(), titleEn: z.string(),
  bodyAr: z.string(), bodyFr: z.string(), bodyEn: z.string(),
  read: z.boolean(), createdAt: z.string(),
});
const complaintShape = z.object({
  id: z.number(), reference: z.string(), category: z.string(),
  subject: z.string(), details: z.string(),
  status: z.enum(["submitted", "under_review", "in_progress", "resolved", "closed"]),
  attachmentName: z.string().nullable(), attachmentUrl: z.string().nullable(),
  userName: z.string(), userPhone: z.string(),
  createdAt: z.string(), updatedAt: z.string(),
  replies: z.array(z.object({
    id: z.number(), authorRole: z.enum(["customer", "support"]),
    authorName: z.string(), body: z.string(), createdAt: z.string(),
  })),
});
const settingsShape = z.object({
  language: z.enum(["ar", "fr", "en"]),
  theme: z.enum(["light", "dark", "system"]),
  pushEnabled: z.boolean(),
});
const sessionShape = z.object({ token: z.string(), user: userShape, settings: settingsShape });
const okShape = z.object({ ok: z.boolean() });

type UserRow = typeof schema.users.$inferSelect;

const pubUser = (u: UserRow): z.infer<typeof userShape> => ({
  id: u.id, phone: u.phone, name: u.name, email: u.email, role: u.role,
  status: u.status, balanceDa: u.balanceDa, simType: u.simType,
  accountType: u.accountType, createdAt: u.createdAt.toISOString(),
});
const pubPackage = (p: typeof schema.packages.$inferSelect): z.infer<typeof packageShape> => ({
  ...p, published: p.published === 1, popular: p.popular === 1,
});
const pubOffer = (o: typeof schema.offers.$inferSelect): z.infer<typeof offerShape> => ({
  id: o.id, slug: o.slug, titleAr: o.titleAr, titleFr: o.titleFr, titleEn: o.titleEn,
  descAr: o.descAr, descFr: o.descFr, descEn: o.descEn, priceDa: o.priceDa,
  validityAr: o.validityAr, validityFr: o.validityFr, validityEn: o.validityEn,
  benefitsAr: o.benefitsAr, benefitsFr: o.benefitsFr, benefitsEn: o.benefitsEn,
  termsAr: o.termsAr, termsFr: o.termsFr, termsEn: o.termsEn,
  imageKey: o.imageKey, packageSlug: o.packageSlug,
});
const pubAgency = (a: typeof schema.agencies.$inferSelect): z.infer<typeof agencyShape> => ({
  id: a.id, placeId: a.placeId, name: a.name, address: a.address,
  locality: a.locality, region: a.region, lat: a.lat, lng: a.lng, phone: a.phone,
  hours: safeStringArray(a.hoursJson),
});
const pubSubscription = (s: typeof schema.subscriptions.$inferSelect): z.infer<typeof subscriptionShape> => ({
  id: s.id, packageId: s.packageId,
  packageNameAr: s.packageNameAr, packageNameFr: s.packageNameFr, packageNameEn: s.packageNameEn,
  dataTotalGb: s.dataTotalGb, dataUsedGb: s.dataUsedGb,
  callTotalMin: s.callTotalMin, callUsedMin: s.callUsedMin,
  smsTotal: s.smsTotal, smsUsed: s.smsUsed,
  startsAt: s.startsAt.toISOString(), expiresAt: s.expiresAt.toISOString(), status: s.status,
});
const pubTx = (t: typeof schema.transactions.$inferSelect): z.infer<typeof txShape> => ({
  id: t.id, type: t.type, titleAr: t.titleAr, titleFr: t.titleFr, titleEn: t.titleEn,
  amountDa: t.amountDa, method: t.method, status: t.status,
  reference: t.reference, targetPhone: t.targetPhone, createdAt: t.createdAt.toISOString(),
});
const pubInvoice = (i: typeof schema.invoices.$inferSelect): z.infer<typeof invoiceShape> => ({
  id: i.id, number: i.number, periodLabel: i.periodLabel, amountDa: i.amountDa,
  status: i.status, issuedAt: i.issuedAt.toISOString(), dueAt: i.dueAt.toISOString(),
  paidAt: i.paidAt ? i.paidAt.toISOString() : null,
  details: safeInvoiceDetails(i.detailsJson),
});
const pubNotification = (n: typeof schema.notifications.$inferSelect): z.infer<typeof notificationShape> => ({
  id: n.id, category: n.category,
  titleAr: n.titleAr, titleFr: n.titleFr, titleEn: n.titleEn,
  bodyAr: n.bodyAr, bodyFr: n.bodyFr, bodyEn: n.bodyEn,
  read: n.read === 1, createdAt: n.createdAt.toISOString(),
});

function safeStringArray(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
}
function safeInvoiceDetails(json: string): z.infer<typeof invoiceShape>["details"] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((row) => {
      if (typeof row !== "object" || row === null) return [];
      const r = row as Record<string, unknown>;
      return [{
        labelAr: String(r.labelAr ?? ""), labelFr: String(r.labelFr ?? ""),
        labelEn: String(r.labelEn ?? ""), amountDa: Number(r.amountDa ?? 0),
      }];
    });
  } catch { return []; }
}

// ---------------------------------------------------------------------------
// Auth helpers
// ---------------------------------------------------------------------------

async function userByPhone(ctx: Ctx, phone: string): Promise<UserRow | null> {
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
  return row ?? null;
}

async function requireUser(ctx: Ctx, token: string): Promise<UserRow> {
  const db = ctx.db<typeof schema>();
  const [session] = await db.select().from(schema.sessions)
    .where(eq(schema.sessions.token, token)).limit(1);
  if (!session || session.expiresAt.getTime() < Date.now()) throw new Error("invalid_session");
  const [user] = await db.select().from(schema.users)
    .where(eq(schema.users.id, session.userId)).limit(1);
  if (!user) throw new Error("invalid_session");
  if (user.status === "suspended") throw new Error("account_suspended");
  return user;
}

/** Admin = a session whose user has the admin role, or the artifact owner. */
async function requireAdmin(ctx: Ctx, token: string): Promise<{ id: number; name: string }> {
  if (ctx.viewer?.isOwner) return { id: 0, name: "Owner" };
  const user = await requireUser(ctx, token);
  if (user.role !== "admin") throw new Error("admin_required");
  return { id: user.id, name: user.name };
}

async function settingsFor(ctx: Ctx, userId: number): Promise<z.infer<typeof settingsShape>> {
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.userSettings)
    .where(eq(schema.userSettings.userId, userId)).limit(1);
  return {
    language: row?.language ?? "ar",
    theme: row?.theme ?? "system",
    pushEnabled: (row?.pushEnabled ?? 1) === 1,
  };
}

async function createSession(ctx: Ctx, user: UserRow): Promise<z.infer<typeof sessionShape>> {
  const db = ctx.db<typeof schema>();
  const token = newToken();
  await db.insert(schema.sessions).values({
    token, userId: user.id,
    expiresAt: new Date(Date.now() + 30 * DAY_MS),
  });
  return { token, user: pubUser(user), settings: await settingsFor(ctx, user.id) };
}

async function verifyOtp(ctx: Ctx, phone: string, purpose: string, code: string): Promise<void> {
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.otpCodes)
    .where(and(eq(schema.otpCodes.phone, phone), eq(schema.otpCodes.purpose, purpose)))
    .orderBy(desc(schema.otpCodes.id)).limit(1);
  if (!row || row.expiresAt.getTime() < Date.now() || row.code !== code) {
    throw new Error("invalid_otp");
  }
  await db.delete(schema.otpCodes).where(eq(schema.otpCodes.id, row.id));
}

async function notify(
  ctx: Ctx, userId: number, category: string,
  title: [string, string, string], body: [string, string, string],
): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db.insert(schema.notifications).values({
    userId, category,
    titleAr: title[0], titleFr: title[1], titleEn: title[2],
    bodyAr: body[0], bodyFr: body[1], bodyEn: body[2],
    read: 0,
  });
}

const tokenField = z.string().min(1).max(200);
const phoneField = z.string().trim().min(9).max(20);
const passwordField = z.string().min(6).max(72);

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export const Actions = {
  seedDemo: defineAction({
    description: "Seeds the demo catalog, verified agencies and demo accounts if the database is empty; never wipes existing data.",
    request: z.object({}),
    response: okShape,
    async handler(ctx) {
      await ensureSeed(ctx);
      return { ok: true };
    },
  }),

  getCatalog: defineAction({
    description: "Returns published demo packages, offers and the verified agency directory.",
    request: z.object({}),
    response: z.object({
      packages: z.array(packageShape),
      offers: z.array(offerShape),
      agencies: z.array(agencyShape),
    }),
    async handler(ctx) {
      await ensureSeed(ctx);
      const db = ctx.db<typeof schema>();
      const pkgs = await db.select().from(schema.packages)
        .where(eq(schema.packages.published, 1)).orderBy(asc(schema.packages.priceDa));
      const offers = await db.select().from(schema.offers)
        .where(eq(schema.offers.published, 1)).orderBy(asc(schema.offers.sort));
      const agencies = await db.select().from(schema.agencies)
        .orderBy(asc(schema.agencies.locality), asc(schema.agencies.name));
      return {
        packages: pkgs.map(pubPackage),
        offers: offers.map(pubOffer),
        agencies: agencies.map(pubAgency),
      };
    },
  }),

  requestOtp: defineAction({
    description: "Issues a demo OTP code for a phone number (no real SMS is sent; the code is returned for the clearly labeled demo mode).",
    request: z.object({
      phone: phoneField,
      purpose: z.enum(["login", "register", "recover"]),
    }),
    response: z.object({ demoCode: z.string(), phone: z.string() }),
    async handler(ctx, args) {
      await ensureSeed(ctx);
      const phone = normalizePhone(args.phone);
      if (!phone) throw new Error("invalid_phone");
      const existing = await userByPhone(ctx, phone);
      if (args.purpose === "register" && existing) throw new Error("phone_taken");
      if (args.purpose !== "register" && !existing) throw new Error("not_registered");
      if (args.purpose !== "register" && !DEMO_OTP_PHONES.has(phone)) {
        throw new Error("demo_otp_unavailable");
      }
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const db = ctx.db<typeof schema>();
      await db.insert(schema.otpCodes).values({
        phone, code, purpose: args.purpose,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });
      return { demoCode: code, phone };
    },
  }),

  loginWithOtp: defineAction({
    description: "Logs a demo account in with phone + demo OTP code and returns a session.",
    request: z.object({ phone: phoneField, code: z.string().trim().length(6) }),
    response: sessionShape,
    async handler(ctx, args) {
      await ensureSeed(ctx);
      const phone = normalizePhone(args.phone);
      if (!phone) throw new Error("invalid_phone");
      const user = await userByPhone(ctx, phone);
      if (!user) throw new Error("not_registered");
      if (!DEMO_OTP_PHONES.has(phone)) throw new Error("demo_otp_unavailable");
      if (user.status === "suspended") throw new Error("account_suspended");
      await verifyOtp(ctx, phone, "login", args.code);
      return createSession(ctx, user);
    },
  }),

  loginWithPassword: defineAction({
    description: "Logs a demo account in with phone + password and returns a session.",
    request: z.object({ phone: phoneField, password: passwordField }),
    response: sessionShape,
    async handler(ctx, args) {
      await ensureSeed(ctx);
      const phone = normalizePhone(args.phone);
      if (!phone) throw new Error("invalid_phone");
      const user = await userByPhone(ctx, phone);
      if (!user) throw new Error("not_registered");
      if (user.status === "suspended") throw new Error("account_suspended");
      const hash = await hashPassword(args.password, user.salt);
      if (hash !== user.passwordHash) throw new Error("wrong_password");
      return createSession(ctx, user);
    },
  }),

  register: defineAction({
    description: "Registers a new demo account after demo OTP verification and grants starter demo balance/data.",
    request: z.object({
      name: z.string().trim().min(2).max(80),
      phone: phoneField,
      email: z.string().trim().max(120).default(""),
      password: passwordField,
      code: z.string().trim().length(6),
    }),
    response: sessionShape,
    async handler(ctx, args) {
      await ensureSeed(ctx);
      const phone = normalizePhone(args.phone);
      if (!phone) throw new Error("invalid_phone");
      if (args.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.email)) throw new Error("invalid_email");
      if (await userByPhone(ctx, phone)) throw new Error("phone_taken");
      await verifyOtp(ctx, phone, "register", args.code);
      const db = ctx.db<typeof schema>();
      const salt = newSalt();
      const [user] = await db.insert(schema.users).values({
        phone, name: args.name, email: args.email, salt,
        passwordHash: await hashPassword(args.password, salt),
        role: "customer", balanceDa: 200, accountType: "prepaid",
      }).returning();
      if (!user) throw new Error("register_failed");
      await seedNewUser(ctx, user.id);
      ctx.invalidateQueries();
      return createSession(ctx, user);
    },
  }),

  recoverPassword: defineAction({
    description: "Resets a demo account password after demo OTP verification.",
    request: z.object({
      phone: phoneField, code: z.string().trim().length(6), newPassword: passwordField,
    }),
    response: okShape,
    async handler(ctx, args) {
      await ensureSeed(ctx);
      const phone = normalizePhone(args.phone);
      if (!phone) throw new Error("invalid_phone");
      const user = await userByPhone(ctx, phone);
      if (!user) throw new Error("not_registered");
      if (!DEMO_OTP_PHONES.has(phone)) throw new Error("demo_otp_unavailable");
      await verifyOtp(ctx, phone, "recover", args.code);
      const db = ctx.db<typeof schema>();
      const salt = newSalt();
      await db.update(schema.users)
        .set({ salt, passwordHash: await hashPassword(args.newPassword, salt) })
        .where(eq(schema.users.id, user.id));
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
      return { ok: true };
    },
  }),

  logout: defineAction({
    description: "Ends the current demo session.",
    request: z.object({ token: tokenField }),
    response: okShape,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.sessions).where(eq(schema.sessions.token, args.token));
      return { ok: true };
    },
  }),

  getDashboard: defineAction({
    description: "Returns the signed-in demo user's profile, active subscription, recent transactions and notifications.",
    request: z.object({ token: tokenField }),
    response: z.object({
      user: userShape,
      settings: settingsShape,
      subscription: subscriptionShape.nullable(),
      subscriptions: z.array(subscriptionShape),
      transactions: z.array(txShape),
      notifications: z.array(notificationShape),
      unreadCount: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const subs = await db.select().from(schema.subscriptions)
        .where(eq(schema.subscriptions.userId, user.id))
        .orderBy(desc(schema.subscriptions.id));
      const active = subs.find((s) => s.status === "active" && s.expiresAt.getTime() > Date.now()) ?? null;
      const txs = await db.select().from(schema.transactions)
        .where(eq(schema.transactions.userId, user.id))
        .orderBy(desc(schema.transactions.id)).limit(10);
      const notifs = await db.select().from(schema.notifications)
        .where(eq(schema.notifications.userId, user.id))
        .orderBy(desc(schema.notifications.id)).limit(8);
      const allNotifs = await db.select({ read: schema.notifications.read })
        .from(schema.notifications).where(eq(schema.notifications.userId, user.id));
      return {
        user: pubUser(user),
        settings: await settingsFor(ctx, user.id),
        subscription: active ? pubSubscription(active) : null,
        subscriptions: subs.map(pubSubscription),
        transactions: txs.map(pubTx),
        notifications: notifs.map(pubNotification),
        unreadCount: allNotifs.filter((n) => n.read === 0).length,
      };
    },
  }),

  activatePackage: defineAction({
    description: "Simulates activating a demo package: deducts demo balance, replaces the active subscription, records a transaction and notifies the user.",
    request: z.object({ token: tokenField, packageId: z.number().int().positive() }),
    response: z.object({
      subscription: subscriptionShape, balanceDa: z.number(), reference: z.string(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [pkg] = await db.select().from(schema.packages)
        .where(eq(schema.packages.id, args.packageId)).limit(1);
      if (!pkg || pkg.published !== 1) throw new Error("package_unavailable");
      if (user.balanceDa < pkg.priceDa) throw new Error("insufficient_balance");
      const now = new Date();
      const newBalance = Math.round((user.balanceDa - pkg.priceDa) * 100) / 100;
      await db.update(schema.users).set({ balanceDa: newBalance })
        .where(eq(schema.users.id, user.id));
      await db.update(schema.subscriptions).set({ status: "replaced" })
        .where(and(eq(schema.subscriptions.userId, user.id), eq(schema.subscriptions.status, "active")));
      const [sub] = await db.insert(schema.subscriptions).values({
        userId: user.id, packageId: pkg.id,
        packageNameAr: pkg.nameAr, packageNameFr: pkg.nameFr, packageNameEn: pkg.nameEn,
        dataTotalGb: pkg.dataGb, dataUsedGb: 0,
        callTotalMin: pkg.callMin, callUsedMin: 0,
        smsTotal: pkg.smsCount, smsUsed: 0,
        startsAt: now, expiresAt: new Date(now.getTime() + pkg.validityDays * DAY_MS),
        status: "active",
      }).returning();
      if (!sub) throw new Error("activation_failed");
      const reference = newReference("ACT");
      await db.insert(schema.transactions).values({
        userId: user.id, type: "activation",
        titleAr: `تفعيل: ${pkg.nameAr} (تجريبي)`,
        titleFr: `Activation : ${pkg.nameFr} (démo)`,
        titleEn: `Activation: ${pkg.nameEn} (demo)`,
        amountDa: -pkg.priceDa, method: "balance", status: "completed", reference,
      });
      await notify(ctx, user.id, "offer",
        ["تم تفعيل الباقة (تجريبي)", "Forfait activé (démo)", "Bundle activated (demo)"],
        [`${pkg.nameAr} — صالحة ${pkg.validityDays} يومًا. تفعيل محاكاة داخل التطبيق.`,
         `${pkg.nameFr} — valable ${pkg.validityDays} jours. Activation simulée.`,
         `${pkg.nameEn} — valid ${pkg.validityDays} days. Simulated activation.`]);
      ctx.invalidateQueries();
      return { subscription: pubSubscription(sub), balanceDa: newBalance, reference };
    },
  }),

  recharge: defineAction({
    description: "Simulates a demo balance recharge for the user or another demo number; no real money moves.",
    request: z.object({
      token: tokenField,
      targetPhone: phoneField,
      amountDa: z.number().min(50).max(10000),
      method: z.enum(["demo_card", "demo_cib", "demo_edahabia", "demo_scratch"]),
    }),
    response: z.object({ transaction: txShape, balanceDa: z.number() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const target = normalizePhone(args.targetPhone);
      if (!target) throw new Error("invalid_phone");
      const db = ctx.db<typeof schema>();
      const amount = Math.round(args.amountDa * 100) / 100;
      let balanceDa = user.balanceDa;
      if (target === user.phone) {
        balanceDa = Math.round((user.balanceDa + amount) * 100) / 100;
        await db.update(schema.users).set({ balanceDa }).where(eq(schema.users.id, user.id));
      } else {
        const other = await userByPhone(ctx, target);
        if (other) {
          await db.update(schema.users)
            .set({ balanceDa: Math.round((other.balanceDa + amount) * 100) / 100 })
            .where(eq(schema.users.id, other.id));
          await notify(ctx, other.id, "recharge",
            ["وصلك شحن تجريبي", "Recharge démo reçue", "Demo recharge received"],
            [`أُضيف ${amount} دج تجريبية إلى رصيدك.`, `${amount} DA de démonstration ajoutés à votre solde.`, `${amount} demo DA added to your balance.`]);
        }
      }
      const [tx] = await db.insert(schema.transactions).values({
        userId: user.id, type: "recharge",
        titleAr: "شحن الرصيد (تجريبي)", titleFr: "Recharge du solde (démo)", titleEn: "Balance recharge (demo)",
        amountDa: amount, method: args.method, status: "completed",
        reference: newReference("RCH"), targetPhone: target,
      }).returning();
      if (!tx) throw new Error("recharge_failed");
      await notify(ctx, user.id, "recharge",
        ["تم الشحن بنجاح (تجريبي)", "Recharge réussie (démo)", "Recharge successful (demo)"],
        [`شُحن ${amount} دج تجريبية للرقم ${target}. لم يتحرك أي مال حقيقي.`,
         `${amount} DA de démonstration rechargés pour le ${target}. Aucun argent réel.`,
         `${amount} demo DA recharged for ${target}. No real money moved.`]);
      ctx.invalidateQueries();
      return { transaction: pubTx(tx), balanceDa };
    },
  }),

  getConsumption: defineAction({
    description: "Returns the demo user's stored daily consumption series (up to 180 days) and active subscription.",
    request: z.object({ token: tokenField }),
    response: z.object({
      days: z.array(z.object({
        day: z.string(), dataGb: z.number(), callMin: z.number(), smsCount: z.number(),
      })),
      subscription: subscriptionShape.nullable(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.consumptionDays)
        .where(eq(schema.consumptionDays.userId, user.id))
        .orderBy(asc(schema.consumptionDays.day));
      const subs = await db.select().from(schema.subscriptions)
        .where(eq(schema.subscriptions.userId, user.id))
        .orderBy(desc(schema.subscriptions.id));
      const active = subs.find((s) => s.status === "active" && s.expiresAt.getTime() > Date.now()) ?? null;
      return {
        days: rows.slice(-180).map((r) => ({
          day: r.day, dataGb: r.dataGb, callMin: r.callMin, smsCount: r.smsCount,
        })),
        subscription: active ? pubSubscription(active) : null,
      };
    },
  }),

  listTransactions: defineAction({
    description: "Lists the demo user's transactions, newest first.",
    request: z.object({ token: tokenField }),
    response: z.object({ transactions: z.array(txShape) }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.transactions)
        .where(eq(schema.transactions.userId, user.id))
        .orderBy(desc(schema.transactions.id)).limit(100);
      return { transactions: rows.map(pubTx) };
    },
  }),

  listInvoices: defineAction({
    description: "Lists the demo user's invoices, newest first.",
    request: z.object({ token: tokenField }),
    response: z.object({ invoices: z.array(invoiceShape) }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.invoices)
        .where(eq(schema.invoices.userId, user.id))
        .orderBy(desc(schema.invoices.id));
      return { invoices: rows.map(pubInvoice) };
    },
  }),

  payInvoice: defineAction({
    description: "Simulates paying a demo invoice by demo card or demo balance.",
    request: z.object({
      token: tokenField, invoiceId: z.number().int().positive(),
      method: z.enum(["demo_card", "demo_cib", "balance"]),
    }),
    response: z.object({ invoice: invoiceShape, balanceDa: z.number(), reference: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [invoice] = await db.select().from(schema.invoices)
        .where(and(eq(schema.invoices.id, args.invoiceId), eq(schema.invoices.userId, user.id)))
        .limit(1);
      if (!invoice) throw new Error("invoice_not_found");
      if (invoice.status === "paid") throw new Error("invoice_already_paid");
      let balanceDa = user.balanceDa;
      if (args.method === "balance") {
        if (user.balanceDa < invoice.amountDa) throw new Error("insufficient_balance");
        balanceDa = Math.round((user.balanceDa - invoice.amountDa) * 100) / 100;
        await db.update(schema.users).set({ balanceDa }).where(eq(schema.users.id, user.id));
      }
      const [updated] = await db.update(schema.invoices)
        .set({ status: "paid", paidAt: new Date() })
        .where(eq(schema.invoices.id, invoice.id)).returning();
      if (!updated) throw new Error("payment_failed");
      const reference = newReference("INV");
      await db.insert(schema.transactions).values({
        userId: user.id, type: "invoice_payment",
        titleAr: `دفع فاتورة ${invoice.number} (تجريبي)`,
        titleFr: `Paiement facture ${invoice.number} (démo)`,
        titleEn: `Invoice payment ${invoice.number} (demo)`,
        amountDa: -invoice.amountDa, method: args.method, status: "completed", reference,
      });
      await notify(ctx, user.id, "payment",
        ["تم دفع الفاتورة (تجريبي)", "Facture payée (démo)", "Invoice paid (demo)"],
        [`الفاتورة ${invoice.number} بقيمة ${invoice.amountDa} دج. دفع محاكاة.`,
         `Facture ${invoice.number} de ${invoice.amountDa} DA. Paiement simulé.`,
         `Invoice ${invoice.number} for ${invoice.amountDa} DA. Simulated payment.`]);
      ctx.invalidateQueries();
      return { invoice: pubInvoice(updated), balanceDa, reference };
    },
  }),

  createComplaint: defineAction({
    description: "Creates a support complaint with a reference number and optional attachment stored as a blob.",
    request: z.object({
      token: tokenField,
      category: z.enum(["network", "billing", "package", "sim", "app", "other"]),
      subject: z.string().trim().min(3).max(120),
      details: z.string().trim().min(10).max(2000),
      attachment: z.object({
        name: z.string().trim().min(1).max(160),
        mimeType: z.string().max(120),
        dataBase64: z.string().max(4_500_000),
      }).optional(),
    }),
    response: z.object({ complaint: complaintShape }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      let attachmentKey: string | null = null;
      let attachmentName: string | null = null;
      if (args.attachment) {
        const bytes = Uint8Array.from(atob(args.attachment.dataBase64), (c) => c.charCodeAt(0));
        if (bytes.byteLength > 3_500_000) throw new Error("attachment_too_large");
        attachmentKey = `complaints/${user.id}/${Date.now()}-${args.attachment.name.replace(/[^\w.\-]+/g, "_")}`;
        attachmentName = args.attachment.name;
        await ctx.blobs.put(attachmentKey, bytes, { contentType: args.attachment.mimeType || "application/octet-stream" });
      }
      const [row] = await db.insert(schema.complaints).values({
        userId: user.id, reference: newReference("CMP"),
        category: args.category, subject: args.subject, details: args.details,
        status: "submitted", attachmentKey, attachmentName,
      }).returning();
      if (!row) throw new Error("complaint_failed");
      await notify(ctx, user.id, "complaint",
        ["تم استلام شكواك", "Réclamation reçue", "Complaint received"],
        [`رقم المرجع ${row.reference}. يمكنك متابعة حالتها في مركز الدعم.`,
         `Référence ${row.reference}. Suivez son statut dans le centre d'assistance.`,
         `Reference ${row.reference}. Track its status in the support center.`]);
      ctx.invalidateQueries();
      return { complaint: await pubComplaint(ctx, row, user.name, user.phone) };
    },
  }),

  listComplaints: defineAction({
    description: "Lists the demo user's complaints with support replies.",
    request: z.object({ token: tokenField }),
    response: z.object({ complaints: z.array(complaintShape) }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.complaints)
        .where(eq(schema.complaints.userId, user.id))
        .orderBy(desc(schema.complaints.id));
      const complaints = await Promise.all(rows.map((r) => pubComplaint(ctx, r, user.name, user.phone)));
      return { complaints };
    },
  }),

  replyComplaint: defineAction({
    description: "Adds the customer's reply to their own complaint thread.",
    request: z.object({
      token: tokenField, complaintId: z.number().int().positive(),
      body: z.string().trim().min(1).max(1000),
    }),
    response: okShape,
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.complaints)
        .where(and(eq(schema.complaints.id, args.complaintId), eq(schema.complaints.userId, user.id)))
        .limit(1);
      if (!row) throw new Error("complaint_not_found");
      await db.insert(schema.complaintReplies).values({
        complaintId: row.id, authorRole: "customer", authorName: user.name, body: args.body,
      });
      await db.update(schema.complaints).set({ updatedAt: new Date() })
        .where(eq(schema.complaints.id, row.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listNotifications: defineAction({
    description: "Lists the demo user's notifications, newest first.",
    request: z.object({ token: tokenField }),
    response: z.object({ notifications: z.array(notificationShape), unreadCount: z.number() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.notifications)
        .where(eq(schema.notifications.userId, user.id))
        .orderBy(desc(schema.notifications.id)).limit(100);
      return {
        notifications: rows.map(pubNotification),
        unreadCount: rows.filter((r) => r.read === 0).length,
      };
    },
  }),

  markNotificationRead: defineAction({
    description: "Marks one of the user's notifications as read.",
    request: z.object({ token: tokenField, id: z.number().int().positive() }),
    response: okShape,
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db.update(schema.notifications).set({ read: 1 })
        .where(and(eq(schema.notifications.id, args.id), eq(schema.notifications.userId, user.id)));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  markAllNotificationsRead: defineAction({
    description: "Marks all of the user's notifications as read.",
    request: z.object({ token: tokenField }),
    response: okShape,
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db.update(schema.notifications).set({ read: 1 })
        .where(eq(schema.notifications.userId, user.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteNotification: defineAction({
    description: "Deletes one of the user's notifications.",
    request: z.object({ token: tokenField, id: z.number().int().positive() }),
    response: okShape,
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.notifications)
        .where(and(eq(schema.notifications.id, args.id), eq(schema.notifications.userId, user.id)));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateProfile: defineAction({
    description: "Updates the demo user's display name and email.",
    request: z.object({
      token: tokenField,
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().max(120),
    }),
    response: z.object({ user: userShape }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      if (args.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.email)) throw new Error("invalid_email");
      const db = ctx.db<typeof schema>();
      const [updated] = await db.update(schema.users)
        .set({ name: args.name, email: args.email })
        .where(eq(schema.users.id, user.id)).returning();
      if (!updated) throw new Error("update_failed");
      ctx.invalidateQueries();
      return { user: pubUser(updated) };
    },
  }),

  changePassword: defineAction({
    description: "Changes the demo user's password after verifying the current one.",
    request: z.object({
      token: tokenField, currentPassword: passwordField, newPassword: passwordField,
    }),
    response: okShape,
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const hash = await hashPassword(args.currentPassword, user.salt);
      if (hash !== user.passwordHash) throw new Error("wrong_password");
      const db = ctx.db<typeof schema>();
      const salt = newSalt();
      await db.update(schema.users)
        .set({ salt, passwordHash: await hashPassword(args.newPassword, salt) })
        .where(eq(schema.users.id, user.id));
      return { ok: true };
    },
  }),

  updateSettings: defineAction({
    description: "Updates the demo user's language, theme and notification preferences.",
    request: z.object({
      token: tokenField,
      language: z.enum(["ar", "fr", "en"]).optional(),
      theme: z.enum(["light", "dark", "system"]).optional(),
      pushEnabled: z.boolean().optional(),
    }),
    response: z.object({ settings: settingsShape }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const current = await settingsFor(ctx, user.id);
      const next = {
        language: args.language ?? current.language,
        theme: args.theme ?? current.theme,
        pushEnabled: args.pushEnabled ?? current.pushEnabled,
      };
      const [existing] = await db.select().from(schema.userSettings)
        .where(eq(schema.userSettings.userId, user.id)).limit(1);
      if (existing) {
        await db.update(schema.userSettings)
          .set({ language: next.language, theme: next.theme, pushEnabled: next.pushEnabled ? 1 : 0 })
          .where(eq(schema.userSettings.userId, user.id));
      } else {
        await db.insert(schema.userSettings).values({
          userId: user.id, language: next.language, theme: next.theme,
          pushEnabled: next.pushEnabled ? 1 : 0,
        });
      }
      return { settings: next };
    },
  }),

  // -------------------------------------------------------------------------
  // Admin (role-protected server-side)
  // -------------------------------------------------------------------------

  adminOverview: defineAction({
    description: "Admin statistics and analytics computed from the demo database.",
    request: z.object({ token: tokenField }),
    response: z.object({
      totalUsers: z.number(), activeUsers: z.number(),
      totalComplaints: z.number(), pendingComplaints: z.number(),
      totalPackages: z.number(), totalTransactions: z.number(),
      transactionVolumeDa: z.number(),
      complaintsByStatus: z.array(z.object({ status: z.string(), count: z.number() })),
      packagesByCategory: z.array(z.object({ category: z.string(), count: z.number() })),
      transactionsByDay: z.array(z.object({ day: z.string(), count: z.number(), volumeDa: z.number() })),
      recentTransactions: z.array(txShape),
    }),
    async handler(ctx, args) {
      await ensureSeed(ctx);
      await requireAdmin(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const users = await db.select().from(schema.users);
      const complaints = await db.select().from(schema.complaints);
      const pkgs = await db.select().from(schema.packages);
      const txs = await db.select().from(schema.transactions).orderBy(desc(schema.transactions.id));
      const byStatus = new Map<string, number>();
      for (const c of complaints) byStatus.set(c.status, (byStatus.get(c.status) ?? 0) + 1);
      const byCategory = new Map<string, number>();
      for (const p of pkgs) byCategory.set(p.category, (byCategory.get(p.category) ?? 0) + 1);
      const byDay = new Map<string, { count: number; volumeDa: number }>();
      for (let i = 13; i >= 0; i--) {
        const key = new Date(Date.now() - i * DAY_MS).toISOString().slice(0, 10);
        byDay.set(key, { count: 0, volumeDa: 0 });
      }
      for (const t of txs) {
        const key = t.createdAt.toISOString().slice(0, 10);
        const bucket = byDay.get(key);
        if (bucket) { bucket.count += 1; bucket.volumeDa += Math.abs(t.amountDa); }
      }
      return {
        totalUsers: users.length,
        activeUsers: users.filter((u) => u.status === "active").length,
        totalComplaints: complaints.length,
        pendingComplaints: complaints.filter((c) => c.status !== "resolved" && c.status !== "closed").length,
        totalPackages: pkgs.length,
        totalTransactions: txs.length,
        transactionVolumeDa: txs.reduce((sum, t) => sum + Math.abs(t.amountDa), 0),
        complaintsByStatus: [...byStatus.entries()].map(([status, count]) => ({ status, count })),
        packagesByCategory: [...byCategory.entries()].map(([category, count]) => ({ category, count })),
        transactionsByDay: [...byDay.entries()].map(([day, v]) => ({ day, count: v.count, volumeDa: v.volumeDa })),
        recentTransactions: txs.slice(0, 10).map(pubTx),
      };
    },
  }),

  adminListUsers: defineAction({
    description: "Admin: lists demo users with optional search by name or phone.",
    request: z.object({ token: tokenField, search: z.string().max(80).default("") }),
    response: z.object({ users: z.array(userShape) }),
    async handler(ctx, args) {
      await ensureSeed(ctx);
      await requireAdmin(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.users).orderBy(asc(schema.users.id));
      const q = args.search.trim().toLowerCase();
      const filtered = q
        ? rows.filter((u) => u.name.toLowerCase().includes(q) || u.phone.includes(q))
        : rows;
      return { users: filtered.map(pubUser) };
    },
  }),

  adminSetUserStatus: defineAction({
    description: "Admin: suspends or reactivates a demo account.",
    request: z.object({
      token: tokenField, userId: z.number().int().positive(),
      status: z.enum(["active", "suspended"]),
    }),
    response: okShape,
    async handler(ctx, args) {
      const admin = await requireAdmin(ctx, args.token);
      if (admin.id === args.userId) throw new Error("cannot_modify_self");
      const db = ctx.db<typeof schema>();
      await db.update(schema.users).set({ status: args.status })
        .where(eq(schema.users.id, args.userId));
      if (args.status === "suspended") {
        await db.delete(schema.sessions).where(eq(schema.sessions.userId, args.userId));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminSetUserRole: defineAction({
    description: "Admin: grants or revokes the admin role for a demo account.",
    request: z.object({
      token: tokenField, userId: z.number().int().positive(),
      role: z.enum(["customer", "admin"]),
    }),
    response: okShape,
    async handler(ctx, args) {
      const admin = await requireAdmin(ctx, args.token);
      if (admin.id === args.userId) throw new Error("cannot_modify_self");
      const db = ctx.db<typeof schema>();
      await db.update(schema.users).set({ role: args.role })
        .where(eq(schema.users.id, args.userId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminListPackages: defineAction({
    description: "Admin: lists all demo packages including unpublished ones.",
    request: z.object({ token: tokenField }),
    response: z.object({ packages: z.array(packageShape) }),
    async handler(ctx, args) {
      await ensureSeed(ctx);
      await requireAdmin(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.packages).orderBy(asc(schema.packages.priceDa));
      return { packages: rows.map(pubPackage) };
    },
  }),

  adminSavePackage: defineAction({
    description: "Admin: creates or updates a demo package (price, validity, allowances, publish state).",
    request: z.object({
      token: tokenField,
      id: z.number().int().positive().optional(),
      category: z.enum(["internet", "daily", "weekly", "monthly", "calls", "sms", "combined"]),
      nameAr: z.string().trim().min(2).max(100),
      nameFr: z.string().trim().min(2).max(100),
      nameEn: z.string().trim().min(2).max(100),
      descAr: z.string().max(300).default(""),
      descFr: z.string().max(300).default(""),
      descEn: z.string().max(300).default(""),
      priceDa: z.number().min(0).max(100000),
      dataGb: z.number().min(0).max(1000),
      callMin: z.number().int().min(-1).max(100000),
      smsCount: z.number().int().min(-1).max(100000),
      validityDays: z.number().int().min(1).max(365),
      published: z.boolean(),
      popular: z.boolean(),
    }),
    response: z.object({ package: packageShape }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const values = {
        category: args.category,
        nameAr: args.nameAr, nameFr: args.nameFr, nameEn: args.nameEn,
        descAr: args.descAr, descFr: args.descFr, descEn: args.descEn,
        priceDa: args.priceDa, dataGb: args.dataGb,
        callMin: args.callMin, smsCount: args.smsCount,
        validityDays: args.validityDays,
        published: args.published ? 1 : 0, popular: args.popular ? 1 : 0,
      };
      let row: typeof schema.packages.$inferSelect | undefined;
      if (args.id) {
        [row] = await db.update(schema.packages).set(values)
          .where(eq(schema.packages.id, args.id)).returning();
      } else {
        const slug = args.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
          + `-${Date.now().toString(36)}`;
        [row] = await db.insert(schema.packages).values({ ...values, slug }).returning();
      }
      if (!row) throw new Error("package_save_failed");
      ctx.invalidateQueries();
      return { package: pubPackage(row) };
    },
  }),

  adminDeletePackage: defineAction({
    description: "Admin: deletes a demo package.",
    request: z.object({ token: tokenField, id: z.number().int().positive() }),
    response: okShape,
    async handler(ctx, args) {
      await requireAdmin(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.packages).where(eq(schema.packages.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminListComplaints: defineAction({
    description: "Admin: lists all complaints with replies and customer identity.",
    request: z.object({ token: tokenField, search: z.string().max(80).default("") }),
    response: z.object({ complaints: z.array(complaintShape) }),
    async handler(ctx, args) {
      await ensureSeed(ctx);
      await requireAdmin(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.complaints).orderBy(desc(schema.complaints.id));
      const users = await db.select().from(schema.users);
      const byId = new Map(users.map((u) => [u.id, u]));
      const q = args.search.trim().toLowerCase();
      const filtered = q
        ? rows.filter((r) =>
            r.subject.toLowerCase().includes(q) || r.reference.toLowerCase().includes(q)
            || (byId.get(r.userId)?.phone ?? "").includes(q))
        : rows;
      const complaints = await Promise.all(filtered.map((r) => {
        const owner = byId.get(r.userId);
        return pubComplaint(ctx, r, owner?.name ?? "—", owner?.phone ?? "—");
      }));
      return { complaints };
    },
  }),

  adminSetComplaintStatus: defineAction({
    description: "Admin: changes a complaint status and notifies the customer.",
    request: z.object({
      token: tokenField, complaintId: z.number().int().positive(),
      status: z.enum(["submitted", "under_review", "in_progress", "resolved", "closed"]),
    }),
    response: okShape,
    async handler(ctx, args) {
      await requireAdmin(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [row] = await db.update(schema.complaints)
        .set({ status: args.status, updatedAt: new Date() })
        .where(eq(schema.complaints.id, args.complaintId)).returning();
      if (!row) throw new Error("complaint_not_found");
      await notify(ctx, row.userId, "complaint",
        ["تحديث حالة شكواك", "Mise à jour de votre réclamation", "Complaint status updated"],
        [`الشكوى ${row.reference} أصبحت الآن في حالة جديدة. راجع مركز الدعم.`,
         `La réclamation ${row.reference} a changé de statut. Voir le centre d'assistance.`,
         `Complaint ${row.reference} changed status. See the support center.`]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminReplyComplaint: defineAction({
    description: "Admin: adds a support reply to a complaint and notifies the customer.",
    request: z.object({
      token: tokenField, complaintId: z.number().int().positive(),
      body: z.string().trim().min(1).max(1000),
    }),
    response: okShape,
    async handler(ctx, args) {
      const admin = await requireAdmin(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.complaints)
        .where(eq(schema.complaints.id, args.complaintId)).limit(1);
      if (!row) throw new Error("complaint_not_found");
      await db.insert(schema.complaintReplies).values({
        complaintId: row.id, authorRole: "support",
        authorName: admin.name, body: args.body,
      });
      await db.update(schema.complaints).set({ updatedAt: new Date() })
        .where(eq(schema.complaints.id, row.id));
      await notify(ctx, row.userId, "complaint",
        ["رد جديد على شكواك", "Nouvelle réponse à votre réclamation", "New reply to your complaint"],
        [`ردّ فريق الدعم على الشكوى ${row.reference}.`,
         `L'équipe d'assistance a répondu à la réclamation ${row.reference}.`,
         `Support replied to complaint ${row.reference}.`]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminSendAnnouncement: defineAction({
    description: "Admin: sends an announcement notification to every demo customer.",
    request: z.object({
      token: tokenField,
      category: z.enum(["announcement", "offer", "expiry", "low_balance"]),
      title: z.string().trim().min(3).max(120),
      body: z.string().trim().min(3).max(500),
    }),
    response: z.object({ sentTo: z.number() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const users = await db.select().from(schema.users)
        .where(eq(schema.users.role, "customer"));
      if (users.length > 0) {
        await db.insert(schema.notifications).values(users.map((u) => ({
          userId: u.id, category: args.category,
          titleAr: args.title, titleFr: args.title, titleEn: args.title,
          bodyAr: args.body, bodyFr: args.body, bodyEn: args.body,
          read: 0,
        })));
      }
      ctx.invalidateQueries();
      return { sentTo: users.length };
    },
  }),
} satisfies ActionsModule;

async function pubComplaint(
  ctx: Ctx,
  row: typeof schema.complaints.$inferSelect,
  userName: string,
  userPhone: string,
): Promise<z.infer<typeof complaintShape>> {
  const db = ctx.db<typeof schema>();
  const replies = await db.select().from(schema.complaintReplies)
    .where(eq(schema.complaintReplies.complaintId, row.id))
    .orderBy(asc(schema.complaintReplies.id));
  return {
    id: row.id, reference: row.reference, category: row.category,
    subject: row.subject, details: row.details, status: row.status,
    attachmentName: row.attachmentName,
    attachmentUrl: row.attachmentKey ? await ctx.blobs.getUrl(row.attachmentKey) : null,
    userName, userPhone,
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
    replies: replies.map((r) => ({
      id: r.id, authorRole: r.authorRole, authorName: r.authorName,
      body: r.body, createdAt: r.createdAt.toISOString(),
    })),
  };
}
