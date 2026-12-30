// Demo seed for DZ MobilisCare Experience.
//
// Everything here is explicitly requested demo data: the package catalog and
// offers are illustrative (not official Mobilis offers), accounts are demo
// accounts, and no real money, SMS, or network activation is involved.
// Agencies are the exception: a verified snapshot from the places graph
// (see agencies-seed.ts / DATA-PLAN.md).
//
// Seeding is insert-if-empty per table and never wipes user edits.

import type { Ctx } from "@hatch/space-sdk";
import { AGENCY_SEED } from "./agencies-seed";
import * as schema from "./schema";
import { DAY_MS, dayKey, hashPassword, lcg, newReference, newSalt } from "./util";

// Demo seed passwords come from the environment; the fallbacks are public
// placeholders for local demo use only. Set real values before any public
// deployment (see .env.example) and disable demo accounts in production.
const DEMO_CUSTOMER_PASSWORD = process.env.DEMO_CUSTOMER_PASSWORD ?? "change-me-demo";
const DEMO_ADMIN_PASSWORD = process.env.DEMO_ADMIN_PASSWORD ?? "change-me-admin";

type PkgSeed = typeof schema.packages.$inferInsert;
type OfferSeed = typeof schema.offers.$inferInsert;

const PACKAGE_SEED: PkgSeed[] = [
  { slug: "daily-net-1", category: "daily", nameAr: "إنترنت يومي 1 جيغا", nameFr: "Internet Jour 1 Go", nameEn: "Daily Internet 1 GB", descAr: "جيغا واحدة ليوم كامل من التصفح والتواصل.", descFr: "1 Go pour une journée complète de navigation.", descEn: "1 GB for a full day of browsing and messaging.", priceDa: 100, dataGb: 1, callMin: 0, smsCount: 0, validityDays: 1 },
  { slug: "daily-combo", category: "daily", nameAr: "باقة اليوم الشاملة", nameFr: "Pack Jour Complet", nameEn: "Daily Combo Pack", descAr: "إنترنت ومكالمات ورسائل ليوم واحد.", descFr: "Internet, appels et SMS pour une journée.", descEn: "Internet, calls and SMS for one day.", priceDa: 150, dataGb: 0.5, callMin: 60, smsCount: 50, validityDays: 1 },
  { slug: "weekly-net-5", category: "weekly", nameAr: "إنترنت أسبوعي 5 جيغا", nameFr: "Internet Semaine 5 Go", nameEn: "Weekly Internet 5 GB", descAr: "خمس جيغا لأسبوع من الفيديو والموسيقى.", descFr: "5 Go pour une semaine de vidéo et de musique.", descEn: "5 GB for a week of video and music.", priceDa: 400, dataGb: 5, callMin: 0, smsCount: 0, validityDays: 7 },
  { slug: "weekly-combo", category: "weekly", nameAr: "باقة الأسبوع الشاملة", nameFr: "Pack Semaine Complet", nameEn: "Weekly Combo Pack", descAr: "توازن مثالي بين الإنترنت والمكالمات والرسائل.", descFr: "L'équilibre idéal entre internet, appels et SMS.", descEn: "The ideal balance of internet, calls and SMS.", priceDa: 500, dataGb: 3, callMin: 300, smsCount: 100, validityDays: 7, popular: 1 },
  { slug: "weekly-calls", category: "calls", nameAr: "مكالمات أسبوعية 200 دقيقة", nameFr: "Appels Semaine 200 min", nameEn: "Weekly Calls 200 min", descAr: "200 دقيقة نحو كل الشبكات الوطنية.", descFr: "200 minutes vers tous les réseaux nationaux.", descEn: "200 minutes to all national networks.", priceDa: 300, dataGb: 0, callMin: 200, smsCount: 0, validityDays: 7 },
  { slug: "monthly-net-15", category: "internet", nameAr: "إنترنت شهري 15 جيغا", nameFr: "Internet Mois 15 Go", nameEn: "Monthly Internet 15 GB", descAr: "15 جيغا لشهر كامل بسعر اقتصادي.", descFr: "15 Go pour un mois complet à petit prix.", descEn: "15 GB for a full month at a friendly price.", priceDa: 1000, dataGb: 15, callMin: 0, smsCount: 0, validityDays: 30 },
  { slug: "monthly-net-30", category: "internet", nameAr: "إنترنت شهري 30 جيغا", nameFr: "Internet Mois 30 Go", nameEn: "Monthly Internet 30 GB", descAr: "30 جيغا بسرعة عالية للبث والعمل.", descFr: "30 Go en haut débit pour le streaming et le travail.", descEn: "30 GB of high-speed data for streaming and work.", priceDa: 1500, dataGb: 30, callMin: 0, smsCount: 0, validityDays: 30, popular: 1 },
  { slug: "monthly-net-60", category: "internet", nameAr: "إنترنت شهري 60 جيغا", nameFr: "Internet Mois 60 Go", nameEn: "Monthly Internet 60 GB", descAr: "60 جيغا لعشاق الفيديو عالي الجودة.", descFr: "60 Go pour les amateurs de vidéo haute qualité.", descEn: "60 GB for high-quality video lovers.", priceDa: 2500, dataGb: 60, callMin: 0, smsCount: 0, validityDays: 30 },
  { slug: "night-owl", category: "internet", nameAr: "باقة الليل 10 جيغا", nameFr: "Pack Nuit 10 Go", nameEn: "Night Pack 10 GB", descAr: "10 جيغا صالحة من منتصف الليل إلى السادسة صباحًا.", descFr: "10 Go valables de minuit à 6h du matin.", descEn: "10 GB valid from midnight to 6 a.m.", priceDa: 500, dataGb: 10, callMin: 0, smsCount: 0, validityDays: 30 },
  { slug: "monthly-combo-20", category: "combined", nameAr: "الشاملة 20 جيغا + مكالمات غير محدودة", nameFr: "Tout-en-un 20 Go + appels illimités", nameEn: "All-in-One 20 GB + Unlimited Calls", descAr: "20 جيغا ومكالمات غير محدودة و500 رسالة.", descFr: "20 Go, appels illimités et 500 SMS.", descEn: "20 GB, unlimited calls and 500 SMS.", priceDa: 2000, dataGb: 20, callMin: -1, smsCount: 500, validityDays: 30, popular: 1 },
  { slug: "monthly-combo-40", category: "combined", nameAr: "الشاملة بريميوم 40 جيغا", nameFr: "Tout-en-un Premium 40 Go", nameEn: "Premium All-in-One 40 GB", descAr: "40 جيغا ومكالمات ورسائل غير محدودة.", descFr: "40 Go, appels et SMS illimités.", descEn: "40 GB with unlimited calls and SMS.", priceDa: 3000, dataGb: 40, callMin: -1, smsCount: -1, validityDays: 30 },
  { slug: "student-pack", category: "combined", nameAr: "باقة الطالب", nameFr: "Pack Étudiant", nameEn: "Student Pack", descAr: "10 جيغا و200 دقيقة و200 رسالة بسعر خاص بالطلبة.", descFr: "10 Go, 200 minutes et 200 SMS au tarif étudiant.", descEn: "10 GB, 200 minutes and 200 SMS at a student price.", priceDa: 800, dataGb: 10, callMin: 200, smsCount: 200, validityDays: 30 },
  { slug: "calls-500", category: "calls", nameAr: "مكالمات شهرية 500 دقيقة", nameFr: "Appels Mois 500 min", nameEn: "Monthly Calls 500 min", descAr: "500 دقيقة نحو كل الشبكات الوطنية.", descFr: "500 minutes vers tous les réseaux nationaux.", descEn: "500 minutes to all national networks.", priceDa: 600, dataGb: 0, callMin: 500, smsCount: 0, validityDays: 30 },
  { slug: "calls-unlimited", category: "calls", nameAr: "مكالمات غير محدودة", nameFr: "Appels Illimités", nameEn: "Unlimited Calls", descAr: "تحدث بلا حدود طوال الشهر.", descFr: "Parlez sans limite tout le mois.", descEn: "Talk without limits all month.", priceDa: 1200, dataGb: 0, callMin: -1, smsCount: 0, validityDays: 30 },
  { slug: "sms-500", category: "sms", nameAr: "رسائل شهرية 500", nameFr: "SMS Mois 500", nameEn: "Monthly SMS 500", descAr: "500 رسالة قصيرة نحو كل الشبكات.", descFr: "500 SMS vers tous les réseaux.", descEn: "500 text messages to all networks.", priceDa: 200, dataGb: 0, callMin: 0, smsCount: 500, validityDays: 30 },
  { slug: "sms-unlimited", category: "sms", nameAr: "رسائل غير محدودة", nameFr: "SMS Illimités", nameEn: "Unlimited SMS", descAr: "رسائل قصيرة بلا حدود طوال الشهر.", descFr: "Des SMS sans limite tout le mois.", descEn: "Unlimited text messages all month.", priceDa: 400, dataGb: 0, callMin: 0, smsCount: -1, validityDays: 30 },
  { slug: "monthly-net-5", category: "monthly", nameAr: "إنترنت شهري 5 جيغا", nameFr: "Internet Mois 5 Go", nameEn: "Monthly Internet 5 GB", descAr: "5 جيغا للاستعمال الخفيف طوال الشهر.", descFr: "5 Go pour un usage léger tout le mois.", descEn: "5 GB for light use all month.", priceDa: 500, dataGb: 5, callMin: 0, smsCount: 0, validityDays: 30 },
];

const OFFER_SEED: OfferSeed[] = [
  {
    slug: "offer-5g-30", imageKey: "5g", packageSlug: "monthly-net-30", sort: 1, priceDa: 1500,
    titleAr: "سرعة 5G: 30 جيغا شهريًا", titleFr: "Vitesse 5G : 30 Go par mois", titleEn: "5G Speed: 30 GB a Month",
    descAr: "جرّب سرعات الجيل الخامس مع 30 جيغا صالحة 30 يومًا.", descFr: "Découvrez la 5G avec 30 Go valables 30 jours.", descEn: "Experience 5G speeds with 30 GB valid for 30 days.",
    validityAr: "30 يومًا", validityFr: "30 jours", validityEn: "30 days",
    benefitsAr: "30 جيغا إنترنت|سرعة عالية|تفعيل فوري (تجريبي)", benefitsFr: "30 Go d'internet|Haut débit|Activation immédiate (démo)", benefitsEn: "30 GB of data|High speed|Instant activation (demo)",
    termsAr: "عرض تجريبي توضيحي داخل هذا التطبيق غير الرسمي. التفعيل محاكاة ولا يغيّر شريحتك الحقيقية.", termsFr: "Offre de démonstration dans cette application non officielle. L'activation est simulée et ne modifie pas votre vraie SIM.", termsEn: "Demo offer inside this unofficial app. Activation is simulated and does not change your real SIM.",
  },
  {
    slug: "offer-stream-week", imageKey: "stream", packageSlug: "weekly-net-5", sort: 2, priceDa: 400,
    titleAr: "أسبوع البث: 5 جيغا", titleFr: "Semaine Streaming : 5 Go", titleEn: "Streaming Week: 5 GB",
    descAr: "فيديو وموسيقى طوال الأسبوع بـ5 جيغا.", descFr: "Vidéo et musique toute la semaine avec 5 Go.", descEn: "Video and music all week with 5 GB.",
    validityAr: "7 أيام", validityFr: "7 jours", validityEn: "7 days",
    benefitsAr: "5 جيغا إنترنت|مثالية للفيديو|سعر اقتصادي", benefitsFr: "5 Go d'internet|Idéal pour la vidéo|Petit prix", benefitsEn: "5 GB of data|Great for video|Budget friendly",
    termsAr: "عرض تجريبي توضيحي. التفعيل محاكاة داخل التطبيق فقط.", termsFr: "Offre de démonstration. Activation simulée dans l'application uniquement.", termsEn: "Demo offer. Activation is simulated inside the app only.",
  },
  {
    slug: "offer-family-40", imageKey: "family", packageSlug: "monthly-combo-40", sort: 3, priceDa: 3000,
    titleAr: "باقة العائلة بريميوم 40 جيغا", titleFr: "Pack Famille Premium 40 Go", titleEn: "Family Premium 40 GB",
    descAr: "40 جيغا ومكالمات ورسائل غير محدودة للعائلة كلها.", descFr: "40 Go, appels et SMS illimités pour toute la famille.", descEn: "40 GB with unlimited calls and SMS for the whole family.",
    validityAr: "30 يومًا", validityFr: "30 jours", validityEn: "30 days",
    benefitsAr: "40 جيغا إنترنت|مكالمات غير محدودة|رسائل غير محدودة", benefitsFr: "40 Go d'internet|Appels illimités|SMS illimités", benefitsEn: "40 GB of data|Unlimited calls|Unlimited SMS",
    termsAr: "عرض تجريبي توضيحي داخل تطبيق غير رسمي.", termsFr: "Offre de démonstration dans une application non officielle.", termsEn: "Demo offer inside an unofficial app.",
  },
  {
    slug: "offer-student", imageKey: "stream", packageSlug: "student-pack", sort: 4, priceDa: 800,
    titleAr: "عرض الطالب: كل شيء بـ800 دج", titleFr: "Offre Étudiant : tout à 800 DA", titleEn: "Student Offer: Everything for 800 DA",
    descAr: "10 جيغا و200 دقيقة و200 رسالة للطلبة.", descFr: "10 Go, 200 minutes et 200 SMS pour les étudiants.", descEn: "10 GB, 200 minutes and 200 SMS for students.",
    validityAr: "30 يومًا", validityFr: "30 jours", validityEn: "30 days",
    benefitsAr: "10 جيغا إنترنت|200 دقيقة مكالمات|200 رسالة", benefitsFr: "10 Go d'internet|200 minutes d'appels|200 SMS", benefitsEn: "10 GB of data|200 call minutes|200 SMS",
    termsAr: "عرض تجريبي توضيحي. لا يلزم إثبات صفة الطالب في وضع Demo.", termsFr: "Offre de démonstration. Aucun justificatif étudiant requis en mode démo.", termsEn: "Demo offer. No student proof required in demo mode.",
  },
];

let seeding: Promise<void> | null = null;

export function ensureSeed(ctx: Ctx): Promise<void> {
  if (!seeding) {
    seeding = seedAll(ctx).catch((error) => {
      seeding = null;
      throw error;
    });
  }
  return seeding;
}

async function seedAll(ctx: Ctx): Promise<void> {
  const db = ctx.db<typeof schema>();
  const now = new Date();

  const existingPackages = await db.select({ id: schema.packages.id }).from(schema.packages).limit(1);
  if (existingPackages.length === 0) {
    await db.insert(schema.packages).values(PACKAGE_SEED);
  }
  const existingOffers = await db.select({ id: schema.offers.id }).from(schema.offers).limit(1);
  if (existingOffers.length === 0) {
    await db.insert(schema.offers).values(OFFER_SEED);
  }
  const existingAgencies = await db.select({ id: schema.agencies.id }).from(schema.agencies).limit(1);
  if (existingAgencies.length === 0) {
    await db.insert(schema.agencies).values(AGENCY_SEED.map((a) => ({ ...a })));
  }

  const existingUsers = await db.select({ id: schema.users.id }).from(schema.users).limit(1);
  if (existingUsers.length > 0) return;

  // --- Demo accounts -------------------------------------------------------
  const mkUser = async (
    phone: string, name: string, email: string, password: string,
    role: "customer" | "admin", balanceDa: number, accountType: "prepaid" | "postpaid",
  ) => {
    const salt = newSalt();
    const [row] = await db.insert(schema.users).values({
      phone, name, email, salt,
      passwordHash: await hashPassword(password, salt),
      role, balanceDa, accountType,
      createdAt: new Date(now.getTime() - 200 * DAY_MS),
    }).returning();
    if (!row) throw new Error("seed: user insert failed");
    await db.insert(schema.userSettings).values({ userId: row.id, language: "ar", theme: "system", pushEnabled: 1 });
    return row;
  };

  // Admin credentials are provisioned server-side only and never shown in
  // the client; the owner receives them through the delivery report.
  const admin = await mkUser("0660000000", "مدير النظام", "admin@demo.dz", DEMO_ADMIN_PASSWORD, "admin", 0, "postpaid");
  void admin;
  const amine = await mkUser("0661234567", "أمين بن يوسف", "amine@demo.dz", DEMO_CUSTOMER_PASSWORD, "customer", 1450, "prepaid");
  const sara = await mkUser("0770987654", "سارة مرابط", "sara@demo.dz", DEMO_CUSTOMER_PASSWORD, "customer", 320, "prepaid");
  const yacine = await mkUser("0555123456", "ياسين حمداني", "yacine@demo.dz", DEMO_CUSTOMER_PASSWORD, "customer", 2750, "postpaid");
  const lina = await mkUser("0665987123", "لينا بوقرة", "lina@demo.dz", DEMO_CUSTOMER_PASSWORD, "customer", 95, "prepaid");

  // --- Demo customer's active subscription --------------------------------
  const combo = (await db.select().from(schema.packages)).find((p) => p.slug === "monthly-combo-20");
  await db.insert(schema.subscriptions).values({
    userId: amine.id,
    packageId: combo?.id ?? null,
    packageNameAr: combo?.nameAr ?? "الشاملة 20 جيغا",
    packageNameFr: combo?.nameFr ?? "Tout-en-un 20 Go",
    packageNameEn: combo?.nameEn ?? "All-in-One 20 GB",
    dataTotalGb: 20, dataUsedGb: 8.4,
    callTotalMin: -1, callUsedMin: 342,
    smsTotal: 500, smsUsed: 87,
    startsAt: new Date(now.getTime() - 18 * DAY_MS),
    expiresAt: new Date(now.getTime() + 12 * DAY_MS),
    status: "active",
  });
  // A previous, expired subscription for history.
  await db.insert(schema.subscriptions).values({
    userId: amine.id, packageId: null,
    packageNameAr: "إنترنت شهري 15 جيغا", packageNameFr: "Internet Mois 15 Go", packageNameEn: "Monthly Internet 15 GB",
    dataTotalGb: 15, dataUsedGb: 14.2, callTotalMin: 0, callUsedMin: 0, smsTotal: 0, smsUsed: 0,
    startsAt: new Date(now.getTime() - 49 * DAY_MS),
    expiresAt: new Date(now.getTime() - 19 * DAY_MS),
    status: "expired",
  });

  // --- Transactions ---------------------------------------------------------
  const tx = (
    userId: number, type: "recharge" | "activation" | "invoice_payment",
    titleAr: string, titleFr: string, titleEn: string,
    amountDa: number, method: string, daysAgo: number, targetPhone = "",
  ) => ({
    userId, type, titleAr, titleFr, titleEn, amountDa, method,
    status: "completed" as const,
    reference: newReference(type === "recharge" ? "RCH" : type === "activation" ? "ACT" : "INV"),
    targetPhone,
    createdAt: new Date(now.getTime() - daysAgo * DAY_MS),
  });
  await db.insert(schema.transactions).values([
    tx(amine.id, "recharge", "شحن الرصيد (تجريبي)", "Recharge du solde (démo)", "Balance recharge (demo)", 1000, "demo_card", 26, amine.phone),
    tx(amine.id, "activation", "تفعيل: الشاملة 20 جيغا (تجريبي)", "Activation : Tout-en-un 20 Go (démo)", "Activation: All-in-One 20 GB (demo)", -2000, "balance", 18),
    tx(amine.id, "recharge", "شحن الرصيد (تجريبي)", "Recharge du solde (démo)", "Balance recharge (demo)", 500, "demo_cib", 9, amine.phone),
    tx(amine.id, "invoice_payment", "دفع فاتورة (تجريبي)", "Paiement de facture (démo)", "Invoice payment (demo)", -1850, "demo_card", 35),
    tx(amine.id, "recharge", "شحن الرصيد (تجريبي)", "Recharge du solde (démo)", "Balance recharge (demo)", 1000, "demo_card", 2, amine.phone),
    tx(sara.id, "recharge", "شحن الرصيد (تجريبي)", "Recharge du solde (démo)", "Balance recharge (demo)", 500, "demo_card", 5, sara.phone),
    tx(yacine.id, "activation", "تفعيل: الشاملة بريميوم 40 جيغا (تجريبي)", "Activation : Premium 40 Go (démo)", "Activation: Premium 40 GB (demo)", -3000, "balance", 6),
    tx(lina.id, "recharge", "شحن الرصيد (تجريبي)", "Recharge du solde (démo)", "Balance recharge (demo)", 200, "demo_cib", 1, lina.phone),
  ]);

  // --- Invoices -------------------------------------------------------------
  const invoiceDetails = (base: number) => JSON.stringify([
    { labelAr: "الاشتراك الشهري", labelFr: "Abonnement mensuel", labelEn: "Monthly subscription", amountDa: base },
    { labelAr: "مكالمات خارج الباقة", labelFr: "Appels hors forfait", labelEn: "Out-of-bundle calls", amountDa: 240 },
    { labelAr: "إنترنت إضافي", labelFr: "Internet supplémentaire", labelEn: "Extra data", amountDa: 310 },
    { labelAr: "الرسوم والضرائب", labelFr: "Taxes et frais", labelEn: "Taxes and fees", amountDa: 100 },
  ]);
  const monthLabel = (monthsAgo: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  await db.insert(schema.invoices).values([
    { userId: amine.id, number: `INV-${monthLabel(3)}-1042`, periodLabel: monthLabel(3), amountDa: 1750, status: "paid", issuedAt: new Date(now.getTime() - 95 * DAY_MS), dueAt: new Date(now.getTime() - 80 * DAY_MS), paidAt: new Date(now.getTime() - 88 * DAY_MS), detailsJson: invoiceDetails(1100) },
    { userId: amine.id, number: `INV-${monthLabel(2)}-1187`, periodLabel: monthLabel(2), amountDa: 1850, status: "paid", issuedAt: new Date(now.getTime() - 65 * DAY_MS), dueAt: new Date(now.getTime() - 50 * DAY_MS), paidAt: new Date(now.getTime() - 35 * DAY_MS), detailsJson: invoiceDetails(1200) },
    { userId: amine.id, number: `INV-${monthLabel(1)}-1305`, periodLabel: monthLabel(1), amountDa: 1950, status: "paid", issuedAt: new Date(now.getTime() - 35 * DAY_MS), dueAt: new Date(now.getTime() - 20 * DAY_MS), paidAt: new Date(now.getTime() - 22 * DAY_MS), detailsJson: invoiceDetails(1300) },
    { userId: amine.id, number: `INV-${monthLabel(0)}-1419`, periodLabel: monthLabel(0), amountDa: 2050, status: "unpaid", issuedAt: new Date(now.getTime() - 5 * DAY_MS), dueAt: new Date(now.getTime() + 10 * DAY_MS), paidAt: null, detailsJson: invoiceDetails(1400) },
  ]);

  // --- Consumption history (deterministic demo series, 180 days) ----------
  const rand = lcg(20261230);
  const rows: (typeof schema.consumptionDays.$inferInsert)[] = [];
  for (let i = 179; i >= 0; i--) {
    const date = new Date(now.getTime() - i * DAY_MS);
    const dow = date.getDay();
    const weekendBoost = dow === 5 || dow === 6 ? 1.45 : 1;
    const trend = 1 + (179 - i) / 900;
    rows.push({
      userId: amine.id,
      day: dayKey(date),
      dataGb: Math.round((0.35 + rand() * 1.15) * weekendBoost * trend * 100) / 100,
      callMin: Math.round((6 + rand() * 38) * weekendBoost),
      smsCount: Math.round(rand() * 9),
    });
  }
  await db.insert(schema.consumptionDays).values(rows);

  // --- Notifications --------------------------------------------------------
  const notif = (
    userId: number, category: string,
    titleAr: string, titleFr: string, titleEn: string,
    bodyAr: string, bodyFr: string, bodyEn: string,
    daysAgo: number, read = 0,
  ) => ({
    userId, category, titleAr, titleFr, titleEn, bodyAr, bodyFr, bodyEn, read,
    createdAt: new Date(now.getTime() - daysAgo * DAY_MS),
  });
  await db.insert(schema.notifications).values([
    notif(amine.id, "announcement", "مرحبًا بك في DZ MobilisCare Experience", "Bienvenue sur DZ MobilisCare Experience", "Welcome to DZ MobilisCare Experience", "هذا تطبيق تجريبي غير رسمي. كل العمليات محاكاة ولا تمسّ شريحتك أو أموالك الحقيقية.", "Application de démonstration non officielle. Toutes les opérations sont simulées.", "Unofficial demo app. Every operation is simulated and never touches your real SIM or money.", 26, 1),
    notif(amine.id, "recharge", "تم شحن رصيدك (تجريبي)", "Recharge effectuée (démo)", "Recharge completed (demo)", "أُضيف 1000 دج إلى رصيدك التجريبي.", "1000 DA ajoutés à votre solde de démonstration.", "1000 DA added to your demo balance.", 2),
    notif(amine.id, "expiry", "اشتراكك ينتهي قريبًا", "Votre forfait expire bientôt", "Your bundle expires soon", "بقيت 12 يومًا على انتهاء باقة الشاملة 20 جيغا.", "Il reste 12 jours avant l'expiration de votre forfait 20 Go.", "12 days left before your 20 GB bundle expires.", 1),
    notif(amine.id, "offer", "عرض جديد: سرعة 5G", "Nouvelle offre : vitesse 5G", "New offer: 5G speed", "اكتشف باقة 30 جيغا بسرعة الجيل الخامس.", "Découvrez le forfait 30 Go en 5G.", "Discover the 30 GB 5G bundle.", 0),
    notif(amine.id, "payment", "فاتورة جديدة متاحة", "Nouvelle facture disponible", "New invoice available", "فاتورة هذا الشهر جاهزة في قسم الفواتير.", "Votre facture du mois est disponible dans la section Factures.", "This month's invoice is ready in the Billing section.", 5, 1),
    notif(sara.id, "announcement", "مرحبًا بك في النسخة التجريبية", "Bienvenue dans la démo", "Welcome to the demo", "كل العمليات داخل التطبيق محاكاة تجريبية.", "Toutes les opérations sont simulées.", "All operations in the app are simulated.", 5, 1),
  ]);

  // --- A sample complaint with a support reply ------------------------------
  const [complaint] = await db.insert(schema.complaints).values({
    userId: amine.id,
    reference: newReference("CMP"),
    category: "network",
    subject: "ضعف تغطية الإنترنت في الحي",
    details: "ألاحظ بطئًا في الإنترنت مساءً منذ أسبوع، خاصة بين الثامنة والعاشرة ليلًا.",
    status: "in_progress",
    createdAt: new Date(now.getTime() - 4 * DAY_MS),
    updatedAt: new Date(now.getTime() - 3 * DAY_MS),
  }).returning();
  if (complaint) {
    await db.insert(schema.complaintReplies).values({
      complaintId: complaint.id,
      authorRole: "support",
      authorName: "فريق الدعم (تجريبي)",
      body: "شكرًا لتواصلك. تم تسجيل ملاحظتك وجارٍ متابعتها في هذا العرض التجريبي.",
      createdAt: new Date(now.getTime() - 3 * DAY_MS),
    });
  }
}

/** Starter demo data for a freshly registered account. */
export async function seedNewUser(ctx: Ctx, userId: number): Promise<void> {
  const db = ctx.db<typeof schema>();
  const now = new Date();
  await db.insert(schema.userSettings).values({ userId, language: "ar", theme: "system", pushEnabled: 1 });
  await db.insert(schema.subscriptions).values({
    userId, packageId: null,
    packageNameAr: "هدية الترحيب 2 جيغا", packageNameFr: "Cadeau de bienvenue 2 Go", packageNameEn: "Welcome gift 2 GB",
    dataTotalGb: 2, dataUsedGb: 0, callTotalMin: 30, callUsedMin: 0, smsTotal: 30, smsUsed: 0,
    startsAt: now, expiresAt: new Date(now.getTime() + 7 * DAY_MS), status: "active",
  });
  const rand = lcg(userId * 7919 + 13);
  const rows: (typeof schema.consumptionDays.$inferInsert)[] = [];
  for (let i = 29; i >= 0; i--) {
    rows.push({
      userId,
      day: dayKey(new Date(now.getTime() - i * DAY_MS)),
      dataGb: Math.round(rand() * 60) / 100,
      callMin: Math.round(rand() * 20),
      smsCount: Math.round(rand() * 5),
    });
  }
  await db.insert(schema.consumptionDays).values(rows);
  await db.insert(schema.notifications).values({
    userId, category: "announcement",
    titleAr: "مرحبًا بك! حصلت على هدية ترحيب", titleFr: "Bienvenue ! Cadeau de bienvenue offert", titleEn: "Welcome! You received a welcome gift",
    bodyAr: "أُضيفت 2 جيغا و200 دج تجريبية إلى حسابك. كل العمليات محاكاة.", bodyFr: "2 Go et 200 DA de démonstration ajoutés à votre compte. Tout est simulé.", bodyEn: "2 GB and 200 demo DA added to your account. Everything is simulated.",
    read: 0,
  });
}
