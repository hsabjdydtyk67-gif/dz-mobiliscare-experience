// Drizzle schema for DZ MobilisCare Experience (unofficial demo).
// All money amounts are Algerian dinars (DA). Demo balances live here and
// mutate through actions; nothing touches a real telecom or payment system.

import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const ts = (name: string) =>
  integer(name, { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date());

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  phone: text("phone").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  passwordHash: text("password_hash").notNull(),
  salt: text("salt").notNull(),
  role: text("role", { enum: ["customer", "admin"] }).notNull().default("customer"),
  status: text("status", { enum: ["active", "suspended"] }).notNull().default("active"),
  balanceDa: real("balance_da").notNull().default(0),
  simType: text("sim_type").notNull().default("eSIM · 5G ready"),
  accountType: text("account_type", { enum: ["prepaid", "postpaid"] }).notNull().default("prepaid"),
  createdAt: ts("created_at"),
});

export const sessions = sqliteTable("sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id").notNull(),
  createdAt: ts("created_at"),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const otpCodes = sqliteTable("otp_codes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  phone: text("phone").notNull(),
  code: text("code").notNull(),
  purpose: text("purpose").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: ts("created_at"),
});

export const packages = sqliteTable("packages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  category: text("category", {
    enum: ["internet", "daily", "weekly", "monthly", "calls", "sms", "combined"],
  }).notNull(),
  nameAr: text("name_ar").notNull(),
  nameFr: text("name_fr").notNull(),
  nameEn: text("name_en").notNull(),
  descAr: text("desc_ar").notNull().default(""),
  descFr: text("desc_fr").notNull().default(""),
  descEn: text("desc_en").notNull().default(""),
  priceDa: real("price_da").notNull(),
  dataGb: real("data_gb").notNull().default(0),
  callMin: integer("call_min").notNull().default(0), // -1 = unlimited
  smsCount: integer("sms_count").notNull().default(0), // -1 = unlimited
  validityDays: integer("validity_days").notNull(),
  published: integer("published").notNull().default(1),
  popular: integer("popular").notNull().default(0),
  createdAt: ts("created_at"),
});

export const subscriptions = sqliteTable("subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  packageId: integer("package_id"),
  packageNameAr: text("package_name_ar").notNull(),
  packageNameFr: text("package_name_fr").notNull(),
  packageNameEn: text("package_name_en").notNull(),
  dataTotalGb: real("data_total_gb").notNull().default(0),
  dataUsedGb: real("data_used_gb").notNull().default(0),
  callTotalMin: integer("call_total_min").notNull().default(0),
  callUsedMin: integer("call_used_min").notNull().default(0),
  smsTotal: integer("sms_total").notNull().default(0),
  smsUsed: integer("sms_used").notNull().default(0),
  startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  status: text("status", { enum: ["active", "expired", "replaced"] }).notNull().default("active"),
  createdAt: ts("created_at"),
});

export const transactions = sqliteTable("transactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  type: text("type", { enum: ["recharge", "activation", "invoice_payment", "adjustment"] }).notNull(),
  titleAr: text("title_ar").notNull(),
  titleFr: text("title_fr").notNull(),
  titleEn: text("title_en").notNull(),
  amountDa: real("amount_da").notNull(),
  method: text("method").notNull().default("demo_card"),
  status: text("status", { enum: ["completed", "pending", "failed"] }).notNull().default("completed"),
  reference: text("reference").notNull().unique(),
  targetPhone: text("target_phone").notNull().default(""),
  createdAt: ts("created_at"),
});

export const invoices = sqliteTable("invoices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  number: text("number").notNull().unique(),
  periodLabel: text("period_label").notNull(),
  amountDa: real("amount_da").notNull(),
  status: text("status", { enum: ["paid", "unpaid", "overdue"] }).notNull().default("unpaid"),
  issuedAt: integer("issued_at", { mode: "timestamp_ms" }).notNull(),
  dueAt: integer("due_at", { mode: "timestamp_ms" }).notNull(),
  paidAt: integer("paid_at", { mode: "timestamp_ms" }),
  detailsJson: text("details_json").notNull().default("[]"),
  createdAt: ts("created_at"),
});

export const complaints = sqliteTable("complaints", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  reference: text("reference").notNull().unique(),
  category: text("category").notNull(),
  subject: text("subject").notNull(),
  details: text("details").notNull(),
  status: text("status", {
    enum: ["submitted", "under_review", "in_progress", "resolved", "closed"],
  }).notNull().default("submitted"),
  attachmentKey: text("attachment_key"),
  attachmentName: text("attachment_name"),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
});

export const complaintReplies = sqliteTable("complaint_replies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  complaintId: integer("complaint_id").notNull(),
  authorRole: text("author_role", { enum: ["customer", "support"] }).notNull(),
  authorName: text("author_name").notNull(),
  body: text("body").notNull(),
  createdAt: ts("created_at"),
});

export const notifications = sqliteTable("notifications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  category: text("category").notNull().default("announcement"),
  titleAr: text("title_ar").notNull(),
  titleFr: text("title_fr").notNull().default(""),
  titleEn: text("title_en").notNull().default(""),
  bodyAr: text("body_ar").notNull().default(""),
  bodyFr: text("body_fr").notNull().default(""),
  bodyEn: text("body_en").notNull().default(""),
  read: integer("read").notNull().default(0),
  createdAt: ts("created_at"),
});

export const userSettings = sqliteTable("user_settings", {
  userId: integer("user_id").primaryKey(),
  language: text("language", { enum: ["ar", "fr", "en"] }).notNull().default("ar"),
  theme: text("theme", { enum: ["light", "dark", "system"] }).notNull().default("system"),
  pushEnabled: integer("push_enabled").notNull().default(1),
});

export const agencies = sqliteTable("agencies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  placeId: text("place_id").notNull().unique(),
  name: text("name").notNull(),
  address: text("address").notNull().default(""),
  locality: text("locality").notNull().default(""),
  region: text("region").notNull().default(""),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  phone: text("phone").notNull().default(""),
  hoursJson: text("hours_json").notNull().default("[]"),
});

export const offers = sqliteTable("offers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  titleAr: text("title_ar").notNull(),
  titleFr: text("title_fr").notNull(),
  titleEn: text("title_en").notNull(),
  descAr: text("desc_ar").notNull().default(""),
  descFr: text("desc_fr").notNull().default(""),
  descEn: text("desc_en").notNull().default(""),
  priceDa: real("price_da"),
  validityAr: text("validity_ar").notNull().default(""),
  validityFr: text("validity_fr").notNull().default(""),
  validityEn: text("validity_en").notNull().default(""),
  benefitsAr: text("benefits_ar").notNull().default(""),
  benefitsFr: text("benefits_fr").notNull().default(""),
  benefitsEn: text("benefits_en").notNull().default(""),
  termsAr: text("terms_ar").notNull().default(""),
  termsFr: text("terms_fr").notNull().default(""),
  termsEn: text("terms_en").notNull().default(""),
  imageKey: text("image_key").notNull().default("5g"),
  packageSlug: text("package_slug"),
  published: integer("published").notNull().default(1),
  sort: integer("sort").notNull().default(0),
});

export const consumptionDays = sqliteTable("consumption_days", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  day: text("day").notNull(), // YYYY-MM-DD (Africa/Algiers)
  dataGb: real("data_gb").notNull().default(0),
  callMin: integer("call_min").notNull().default(0),
  smsCount: integer("sms_count").notNull().default(0),
});
