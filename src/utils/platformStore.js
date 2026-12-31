import connection from "../config/connectDB.js";
import { hashPassword, verifyPassword, safeEqualString, getConfiguredAdminId } from "./adminAuth.js";

const isMockDb = () => (process.env.SKIP_DB || "").toString().trim().toLowerCase() === "true";

export const NOTIFICATION_CATEGORIES = [
  { code: "deposit", label: "Deposits" },
  { code: "withdrawal", label: "Withdrawals" },
  { code: "transaction", label: "Transactions" },
  { code: "bonus", label: "Bonuses" },
  { code: "promotion", label: "Promotions" },
  { code: "referral", label: "Referral Rewards" },
  { code: "game", label: "Game Updates" },
  { code: "security", label: "Account Security" },
  { code: "support", label: "Customer Support" },
  { code: "announcement", label: "Announcements" },
];

const DEFAULT_TEMPLATES = [
  {
    code: "deposit_approved",
    name: "Deposit Approved",
    category: "deposit",
    title_template: "Deposit Approved",
    body_template: "Your deposit of ₹{{amount}} has been confirmed and credited to your wallet.",
    enabled: 1,
  },
  {
    code: "deposit_rejected",
    name: "Deposit Rejected",
    category: "deposit",
    title_template: "Deposit Request Rejected",
    body_template: "Your deposit request of ₹{{amount}} could not be verified. Please contact support if needed.",
    enabled: 1,
  },
  {
    code: "withdrawal_approved",
    name: "Withdrawal Processed",
    category: "withdrawal",
    title_template: "Withdrawal Processed",
    body_template: "Your withdrawal of ₹{{amount}} has been approved and processed.",
    enabled: 1,
  },
  {
    code: "withdrawal_rejected",
    name: "Withdrawal Rejected",
    category: "withdrawal",
    title_template: "Withdrawal Declined & Refunded",
    body_template: "Your withdrawal request of ₹{{amount}} was declined and returned to your balance.{{remark}}",
    enabled: 1,
  },
  {
    code: "support_reply",
    name: "Support Ticket Reply",
    category: "support",
    title_template: "New Reply from Support",
    body_template: "Support replied to your ticket \"{{subject}}\". Open Customer Support to view the message.",
    enabled: 1,
  },
  {
    code: "promo_launch",
    name: "Promotional Offer",
    category: "promotion",
    title_template: "{{title}}",
    body_template: "{{message}}",
    enabled: 1,
  },
];

// In-memory backing store (also mirrors schema for SKIP_DB=true preview mode)
const mem = {
  adminCreds: null, // { id, email, displayName, role, passwordHash, updatedAt }
  notifications: [
    {
      id: 1,
      title: "Welcome to Drakon Maxx",
      message: "Your luxury gaming dashboard, real-time notifications, and support centre are now active.",
      category: "announcement",
      priority: "high",
      target_type: "all",
      target_value: "",
      status: "sent",
      scheduled_at: null,
      created_by: "system",
      created_at: Date.now() - 3600 * 1000 * 2,
    },
    {
      id: 2,
      title: "Account Security Notice",
      message: "Never share your password or OTP with anyone. Official announcements appear only inside Drakon Maxx.",
      category: "security",
      priority: "normal",
      target_type: "all",
      target_value: "",
      status: "sent",
      scheduled_at: null,
      created_by: "system",
      created_at: Date.now() - 3600 * 1000,
    },
  ],
  userNotifications: [], // { id, notification_id, user_key, is_read, read_at, is_dismissed, created_at }
  categoryState: new Map(NOTIFICATION_CATEGORIES.map((c) => [c.code, true])),
  templates: DEFAULT_TEMPLATES.map((t, i) => ({ id: i + 1, ...t, updated_at: Date.now() })),
  promotions: [
    {
      id: 1,
      title: "Welcome Member Tier",
      subtitle: "Priority notification & support perks",
      description: "Active platform promotion visible to registered Drakon Maxx members. Configure bonus rules or deactivate at any time from the Admin Portal.",
      bonus_type: "deposit_match",
      bonus_value: 0,
      min_deposit: 500,
      code: "",
      status: "active",
      starts_at: new Date().toISOString().slice(0, 10),
      ends_at: "",
      created_at: Date.now() - 86400 * 1000,
    },
  ],
  tickets: [], // { id, user_key, user_name, subject, category, priority, status, created_at, updated_at }
  ticketMessages: [], // { id, ticket_id, sender_role, sender_name, body, created_at }
  auditLogs: [
    {
      id: 1,
      actor: "system",
      actor_role: "system",
      action: "platform_initialized",
      target: "Drakon Maxx",
      details: "Admin Portal and Notification Engine initialized.",
      ip_address: "127.0.0.1",
      created_at: Date.now() - 3600 * 1000 * 2,
    },
  ],
  nextIds: {
    notifications: 3,
    userNotifications: 1,
    templates: DEFAULT_TEMPLATES.length + 1,
    promotions: 2,
    tickets: 1,
    ticketMessages: 1,
    auditLogs: 2,
  },
};

let schemaReadyPromise = null;

export const ensurePlatformSchema = async () => {
  if (isMockDb()) return;
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS dm_admin_credentials (
          id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
          email VARCHAR(191) NOT NULL,
          display_name VARCHAR(120) NOT NULL DEFAULT 'Administrator',
          role VARCHAR(32) NOT NULL DEFAULT 'super_admin',
          password_hash VARCHAR(255) NOT NULL,
          updated_at BIGINT NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS dm_notifications (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          title VARCHAR(180) NOT NULL,
          message TEXT NOT NULL,
          category VARCHAR(40) NOT NULL DEFAULT 'announcement',
          priority VARCHAR(20) NOT NULL DEFAULT 'normal',
          target_type VARCHAR(24) NOT NULL DEFAULT 'all',
          target_value VARCHAR(255) NOT NULL DEFAULT '',
          status VARCHAR(24) NOT NULL DEFAULT 'sent',
          scheduled_at BIGINT NULL,
          created_by VARCHAR(120) NOT NULL DEFAULT 'admin',
          created_at BIGINT NOT NULL,
          INDEX idx_dm_notif_status_time (status, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS dm_user_notifications (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          notification_id BIGINT UNSIGNED NOT NULL,
          user_key VARCHAR(64) NOT NULL,
          is_read TINYINT(1) NOT NULL DEFAULT 0,
          read_at BIGINT NULL,
          is_dismissed TINYINT(1) NOT NULL DEFAULT 0,
          created_at BIGINT NOT NULL,
          UNIQUE KEY uq_dm_unotif (notification_id, user_key),
          INDEX idx_dm_unotif_user (user_key, is_dismissed, is_read)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS dm_notification_templates (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          code VARCHAR(64) NOT NULL UNIQUE,
          name VARCHAR(120) NOT NULL,
          category VARCHAR(40) NOT NULL,
          title_template VARCHAR(180) NOT NULL,
          body_template TEXT NOT NULL,
          enabled TINYINT(1) NOT NULL DEFAULT 1,
          updated_at BIGINT NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS dm_notification_categories (
          code VARCHAR(40) NOT NULL PRIMARY KEY,
          label VARCHAR(80) NOT NULL,
          enabled TINYINT(1) NOT NULL DEFAULT 1
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS dm_promotions (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          title VARCHAR(160) NOT NULL,
          subtitle VARCHAR(200) NOT NULL DEFAULT '',
          description TEXT NOT NULL,
          bonus_type VARCHAR(40) NOT NULL DEFAULT 'deposit_match',
          bonus_value DECIMAL(12,2) NOT NULL DEFAULT 0,
          min_deposit DECIMAL(12,2) NOT NULL DEFAULT 0,
          code VARCHAR(64) NOT NULL DEFAULT '',
          status VARCHAR(24) NOT NULL DEFAULT 'active',
          starts_at VARCHAR(32) NOT NULL DEFAULT '',
          ends_at VARCHAR(32) NOT NULL DEFAULT '',
          created_at BIGINT NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS dm_support_tickets (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          user_key VARCHAR(64) NOT NULL,
          user_name VARCHAR(120) NOT NULL DEFAULT 'Member',
          subject VARCHAR(180) NOT NULL,
          category VARCHAR(60) NOT NULL DEFAULT 'general',
          priority VARCHAR(20) NOT NULL DEFAULT 'normal',
          status VARCHAR(24) NOT NULL DEFAULT 'open',
          created_at BIGINT NOT NULL,
          updated_at BIGINT NOT NULL,
          INDEX idx_dm_ticket_status (status, updated_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS dm_support_messages (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          ticket_id BIGINT UNSIGNED NOT NULL,
          sender_role VARCHAR(24) NOT NULL,
          sender_name VARCHAR(120) NOT NULL,
          body TEXT NOT NULL,
          created_at BIGINT NOT NULL,
          INDEX idx_dm_msg_ticket (ticket_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS dm_audit_logs (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          actor VARCHAR(120) NOT NULL,
          actor_role VARCHAR(40) NOT NULL DEFAULT 'admin',
          action VARCHAR(80) NOT NULL,
          target VARCHAR(160) NOT NULL DEFAULT '',
          details TEXT NOT NULL,
          ip_address VARCHAR(64) NOT NULL DEFAULT '',
          created_at BIGINT NOT NULL,
          INDEX idx_dm_audit_time (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);

      for (const cat of NOTIFICATION_CATEGORIES) {
        await connection.execute(
          `INSERT IGNORE INTO dm_notification_categories (code, label, enabled) VALUES (?, ?, 1)`,
          [cat.code, cat.label],
        );
      }
      for (const tpl of DEFAULT_TEMPLATES) {
        await connection.execute(
          `INSERT IGNORE INTO dm_notification_templates (code, name, category, title_template, body_template, enabled, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [tpl.code, tpl.name, tpl.category, tpl.title_template, tpl.body_template, tpl.enabled, Date.now()],
        );
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      console.warn("[platformStore] Schema init warning:", err?.message || err);
    });
  }
  return schemaReadyPromise;
};

// ---------------- Admin Credentials & Setup ----------------
const getConfiguredAdminPassword = () =>
  String(process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSCODE || "").trim();

export const getAdminCredentialStatus = async () => {
  const adminId = getConfiguredAdminId();
  const envPassword = getConfiguredAdminPassword();

  if (envPassword) {
    return {
      configured: true,
      source: "env",
      adminId,
      email: adminId,
      displayName: "Drakon Super Admin",
      role: "super_admin",
    };
  }

  if (isMockDb()) {
    const claimed = Boolean(mem.adminCreds?.passwordHash);
    return {
      configured: claimed,
      source: claimed ? "claimed" : "none",
      adminId,
      email: adminId,
      displayName: mem.adminCreds?.displayName || "Drakon Super Admin",
      role: "super_admin",
    };
  }

  await ensurePlatformSchema();
  const [rows] = await connection.execute(
    `SELECT email, display_name, role, password_hash FROM dm_admin_credentials WHERE id = 1 LIMIT 1`,
  );
  if (rows && rows[0]?.password_hash) {
    return {
      configured: true,
      source: "claimed",
      adminId,
      email: adminId,
      displayName: rows[0].display_name || "Drakon Super Admin",
      role: "super_admin",
    };
  }
  return {
    configured: false,
    source: "none",
    adminId,
    email: adminId,
    displayName: "Drakon Super Admin",
    role: "super_admin",
  };
};

export const claimFirstRunAdmin = async ({ adminId, displayName, password }) => {
  const expectedAdminId = getConfiguredAdminId();
  const submittedId = String(adminId || "").trim();
  if (!submittedId || !safeEqualString(submittedId, expectedAdminId)) {
    return { ok: false, reason: "invalid_admin_id" };
  }

  const status = await getAdminCredentialStatus();
  if (status.configured) {
    return { ok: false, reason: "already_configured" };
  }

  const cleanName = String(displayName || "Drakon Super Admin").trim().slice(0, 120) || "Drakon Super Admin";
  const passwordHash = hashPassword(password);
  const now = Date.now();

  if (isMockDb()) {
    if (mem.adminCreds?.passwordHash) return { ok: false, reason: "already_configured" };
    mem.adminCreds = {
      id: 1,
      adminId: expectedAdminId,
      email: expectedAdminId,
      displayName: cleanName,
      role: "super_admin",
      passwordHash,
      updatedAt: now,
    };
    return { ok: true, adminId: expectedAdminId, email: expectedAdminId, displayName: cleanName, role: "super_admin" };
  }

  await ensurePlatformSchema();
  const [res] = await connection.execute(
    `INSERT IGNORE INTO dm_admin_credentials (id, email, display_name, role, password_hash, updated_at) VALUES (1, ?, ?, 'super_admin', ?, ?)`,
    [expectedAdminId, cleanName, passwordHash, now],
  );
  if (!Number(res?.affectedRows || 0)) {
    return { ok: false, reason: "already_configured" };
  }
  return { ok: true, adminId: expectedAdminId, email: expectedAdminId, displayName: cleanName, role: "super_admin" };
};

export const verifyAdminLogin = async ({ adminId, email, password }) => {
  const expectedAdminId = getConfiguredAdminId();
  const submittedId = String(adminId ?? email ?? "").trim();
  const submittedPassword = String(password || "");

  // Reject any identifier that does not strictly match the single authorized Admin ID
  if (!submittedId || !safeEqualString(submittedId, expectedAdminId)) {
    return { ok: false };
  }

  // Configured ADMIN_PASSWORD (or legacy ADMIN_PASSCODE) always overrides any claimed fallback hash
  const envPassword = getConfiguredAdminPassword();
  if (envPassword) {
    if (!safeEqualString(submittedPassword, envPassword)) return { ok: false };
    return {
      ok: true,
      adminId: expectedAdminId,
      email: expectedAdminId,
      displayName: "Drakon Super Admin",
      role: "super_admin",
    };
  }

  if (isMockDb()) {
    if (!mem.adminCreds?.passwordHash) return { ok: false, needsSetup: true };
    if (!verifyPassword(submittedPassword, mem.adminCreds.passwordHash)) return { ok: false };
    return {
      ok: true,
      adminId: expectedAdminId,
      email: expectedAdminId,
      displayName: mem.adminCreds.displayName || "Drakon Super Admin",
      role: "super_admin",
    };
  }

  await ensurePlatformSchema();
  const [rows] = await connection.execute(
    `SELECT email, display_name, role, password_hash FROM dm_admin_credentials WHERE id = 1 LIMIT 1`,
  );
  if (!rows || !rows[0]?.password_hash) return { ok: false, needsSetup: true };
  if (!verifyPassword(submittedPassword, rows[0].password_hash)) return { ok: false };
  return {
    ok: true,
    adminId: expectedAdminId,
    email: expectedAdminId,
    displayName: rows[0].display_name || "Drakon Super Admin",
    role: "super_admin",
  };
};

export const updateAdminPassword = async ({ currentPassword, newPassword, displayName }) => {
  const status = await getAdminCredentialStatus();
  if (status.source === "env") {
    return { ok: false, message: "Password is managed via the ADMIN_PASSWORD environment secret." };
  }
  const verified = await verifyAdminLogin({ adminId: status.adminId, password: currentPassword });
  if (!verified.ok) {
    return { ok: false, message: "Current password is incorrect." };
  }
  const newHash = hashPassword(newPassword);
  const cleanName = String(displayName || status.displayName || "Drakon Super Admin").trim().slice(0, 120);
  const now = Date.now();

  if (isMockDb()) {
    mem.adminCreds = { ...mem.adminCreds, displayName: cleanName, passwordHash: newHash, updatedAt: now };
    return { ok: true, displayName: cleanName };
  }

  await ensurePlatformSchema();
  await connection.execute(
    `UPDATE dm_admin_credentials SET display_name = ?, password_hash = ?, updated_at = ? WHERE id = 1`,
    [cleanName, newHash, now],
  );
  return { ok: true, displayName: cleanName };
};

// ---------------- Audit Logs ----------------
export const logAdminAction = async ({ actor, actorRole = "admin", action, target = "", details = "", ip = "" }) => {
  const now = Date.now();
  const entry = {
    actor: String(actor || "admin").slice(0, 120),
    actor_role: String(actorRole || "admin").slice(0, 40),
    action: String(action || "unknown").slice(0, 80),
    target: String(target || "").slice(0, 160),
    details: String(details || "").slice(0, 1000),
    ip_address: String(ip || "").slice(0, 64),
    created_at: now,
  };
  if (isMockDb()) {
    const row = { id: mem.nextIds.auditLogs++, ...entry };
    mem.auditLogs.unshift(row);
    if (mem.auditLogs.length > 500) mem.auditLogs.pop();
    return row;
  }
  try {
    await ensurePlatformSchema();
    const [res] = await connection.execute(
      `INSERT INTO dm_audit_logs (actor, actor_role, action, target, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [entry.actor, entry.actor_role, entry.action, entry.target, entry.details, entry.ip_address, entry.created_at],
    );
    return { id: res?.insertId || 0, ...entry };
  } catch (err) {
    console.warn("[audit] log write skipped:", err?.message || err);
    return null;
  }
};

export const listAuditLogs = async ({ limit = 100, action = "", search = "" } = {}) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 300);
  if (isMockDb()) {
    let rows = [...mem.auditLogs];
    if (action) rows = rows.filter((r) => r.action === action);
    if (search) {
      const q = String(search).toLowerCase();
      rows = rows.filter((r) =>
        `${r.actor} ${r.action} ${r.target} ${r.details}`.toLowerCase().includes(q),
      );
    }
    return rows.slice(0, safeLimit);
  }
  await ensurePlatformSchema();
  const clauses = [];
  const params = [];
  if (action) {
    clauses.push("action = ?");
    params.push(String(action));
  }
  if (search) {
    clauses.push("(actor LIKE ? OR action LIKE ? OR target LIKE ? OR details LIKE ?)");
    const like = `%${String(search)}%`;
    params.push(like, like, like, like);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const [rows] = await connection.query(
    `SELECT * FROM dm_audit_logs ${where} ORDER BY created_at DESC LIMIT ?`,
    [...params, safeLimit],
  );
  return rows || [];
};

// ---------------- Notifications Engine ----------------
export const getNotificationCategories = async () => {
  if (isMockDb()) {
    return NOTIFICATION_CATEGORIES.map((c) => ({
      code: c.code,
      label: c.label,
      enabled: mem.categoryState.get(c.code) !== false,
    }));
  }
  await ensurePlatformSchema();
  const [rows] = await connection.execute(`SELECT code, label, enabled FROM dm_notification_categories`);
  if (!rows?.length) {
    return NOTIFICATION_CATEGORIES.map((c) => ({ ...c, enabled: true }));
  }
  return rows.map((r) => ({ code: r.code, label: r.label, enabled: Number(r.enabled) === 1 }));
};

export const setNotificationCategoryEnabled = async (code, enabled) => {
  const valid = NOTIFICATION_CATEGORIES.some((c) => c.code === code);
  if (!valid) return false;
  if (isMockDb()) {
    mem.categoryState.set(code, Boolean(enabled));
    return true;
  }
  await ensurePlatformSchema();
  await connection.execute(
    `UPDATE dm_notification_categories SET enabled = ? WHERE code = ?`,
    [enabled ? 1 : 0, code],
  );
  return true;
};

export const listNotificationTemplates = async () => {
  if (isMockDb()) return mem.templates.map((t) => ({ ...t }));
  await ensurePlatformSchema();
  const [rows] = await connection.execute(`SELECT * FROM dm_notification_templates ORDER BY id ASC`);
  return rows || [];
};

export const updateNotificationTemplate = async (id, { title_template, body_template, enabled }) => {
  const numId = Number(id);
  if (isMockDb()) {
    const idx = mem.templates.findIndex((t) => Number(t.id) === numId);
    if (idx < 0) return null;
    mem.templates[idx] = {
      ...mem.templates[idx],
      title_template: String(title_template || mem.templates[idx].title_template).slice(0, 180),
      body_template: String(body_template || mem.templates[idx].body_template).slice(0, 2000),
      enabled: enabled === undefined ? mem.templates[idx].enabled : enabled ? 1 : 0,
      updated_at: Date.now(),
    };
    return mem.templates[idx];
  }
  await ensurePlatformSchema();
  await connection.execute(
    `UPDATE dm_notification_templates SET title_template = ?, body_template = ?, enabled = ?, updated_at = ? WHERE id = ?`,
    [String(title_template).slice(0, 180), String(body_template).slice(0, 2000), enabled ? 1 : 0, Date.now(), numId],
  );
  const [rows] = await connection.execute(`SELECT * FROM dm_notification_templates WHERE id = ? LIMIT 1`, [numId]);
  return rows?.[0] || null;
};

const renderTemplate = (tpl, vars = {}) =>
  String(tpl || "").replace(/\{\{(\w+)\}\}/g, (_, key) => String(vars[key] ?? ""));

const dispatchDueScheduledNotifications = async () => {
  const now = Date.now();
  if (isMockDb()) {
    mem.notifications.forEach((n) => {
      if (n.status === "scheduled" && n.scheduled_at && n.scheduled_at <= now) {
        n.status = "sent";
      }
    });
    return;
  }
  try {
    await ensurePlatformSchema();
    await connection.execute(
      `UPDATE dm_notifications SET status = 'sent' WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?`,
      [now],
    );
  } catch {}
};

export const createNotification = async ({
  title,
  message,
  category = "announcement",
  priority = "normal",
  targetType = "all",
  targetValue = "",
  scheduledAt = null,
  createdBy = "admin",
  io = null,
}) => {
  const allowedCategories = new Set(NOTIFICATION_CATEGORIES.map((c) => c.code));
  const safeCat = allowedCategories.has(category) ? category : "announcement";
  const categories = await getNotificationCategories();
  const catEntry = categories.find((c) => c.code === safeCat);
  if (catEntry && !catEntry.enabled) {
    return { skipped: true, reason: "category_disabled" };
  }

  const safePriority = ["low", "normal", "high", "urgent"].includes(priority) ? priority : "normal";
  const safeTargetType = ["all", "user", "group"].includes(targetType) ? targetType : "all";
  const safeTargetValue = String(targetValue || "").trim().slice(0, 255);
  const now = Date.now();
  const parsedSchedule = scheduledAt ? Number(new Date(scheduledAt).getTime()) : null;
  const isScheduled = Number.isFinite(parsedSchedule) && parsedSchedule > now + 5000;
  const status = isScheduled ? "scheduled" : "sent";

  const record = {
    title: String(title || "").trim().slice(0, 180),
    message: String(message || "").trim().slice(0, 2000),
    category: safeCat,
    priority: safePriority,
    target_type: safeTargetType,
    target_value: safeTargetValue,
    status,
    scheduled_at: isScheduled ? parsedSchedule : null,
    created_by: String(createdBy || "admin").slice(0, 120),
    created_at: now,
  };

  if (!record.title || !record.message) {
    throw new Error("Notification title and message are required.");
  }

  let created;
  if (isMockDb()) {
    created = { id: mem.nextIds.notifications++, ...record };
    mem.notifications.unshift(created);
  } else {
    await ensurePlatformSchema();
    const [res] = await connection.execute(
      `INSERT INTO dm_notifications (title, message, category, priority, target_type, target_value, status, scheduled_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.title,
        record.message,
        record.category,
        record.priority,
        record.target_type,
        record.target_value,
        record.status,
        record.scheduled_at,
        record.created_by,
        record.created_at,
      ],
    );
    created = { id: Number(res?.insertId || 0), ...record };
  }

  // Real-time push via Socket.IO when immediately sent
  if (io && created.status === "sent") {
    try {
      if (created.target_type === "user" && created.target_value) {
        io.to(`user:${created.target_value}`).emit("notification:new", created);
      } else {
        io.emit("notification:new", created);
      }
    } catch {}
  }

  return created;
};

export const sendTemplateNotification = async ({ code, vars = {}, targetUserKey = "", io = null }) => {
  const templates = await listNotificationTemplates();
  const tpl = templates.find((t) => t.code === code);
  if (!tpl || !Number(tpl.enabled)) return null;
  return createNotification({
    title: renderTemplate(tpl.title_template, vars),
    message: renderTemplate(tpl.body_template, vars),
    category: tpl.category,
    priority: tpl.category === "security" ? "urgent" : "normal",
    targetType: targetUserKey ? "user" : "all",
    targetValue: targetUserKey,
    createdBy: "system",
    io,
  });
};

export const listAdminNotifications = async ({ limit = 100 } = {}) => {
  await dispatchDueScheduledNotifications();
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 250);
  if (isMockDb()) {
    return mem.notifications.slice(0, safeLimit).map((n) => {
      const states = mem.userNotifications.filter((u) => Number(u.notification_id) === Number(n.id));
      const readCount = states.filter((u) => u.is_read).length;
      return {
        ...n,
        read_count: readCount,
        dismissed_count: states.filter((u) => u.is_dismissed).length,
      };
    });
  }
  await ensurePlatformSchema();
  const [rows] = await connection.query(
    `SELECT n.*,
       COALESCE(SUM(CASE WHEN un.is_read = 1 THEN 1 ELSE 0 END), 0) AS read_count,
       COALESCE(SUM(CASE WHEN un.is_dismissed = 1 THEN 1 ELSE 0 END), 0) AS dismissed_count
     FROM dm_notifications n
     LEFT JOIN dm_user_notifications un ON un.notification_id = n.id
     GROUP BY n.id
     ORDER BY n.created_at DESC
     LIMIT ?`,
    [safeLimit],
  );
  return rows || [];
};

const matchesUserTarget = (notif, userKey, userRole = 0) => {
  if (notif.status !== "sent") return false;
  if (notif.target_type === "all") return true;
  if (notif.target_type === "user") {
    const targets = String(notif.target_value || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return targets.includes(String(userKey));
  }
  if (notif.target_type === "group") {
    const g = String(notif.target_value || "").toLowerCase();
    if (g === "collaborators" || g === "ctv") return Number(userRole) === 2;
    if (g === "admins") return Number(userRole) === 1;
    if (g === "members") return Number(userRole) === 0;
    return true;
  }
  return false;
};

export const getUserNotifications = async ({ userKey = "guest", userRole = 0, filter = "all" } = {}) => {
  await dispatchDueScheduledNotifications();
  const safeKey = String(userKey || "guest").slice(0, 64);

  if (isMockDb()) {
    const stateMap = new Map(
      mem.userNotifications
        .filter((u) => u.user_key === safeKey)
        .map((u) => [Number(u.notification_id), u]),
    );
    let items = mem.notifications
      .filter((n) => matchesUserTarget(n, safeKey, userRole))
      .map((n) => {
        const st = stateMap.get(Number(n.id));
        return {
          ...n,
          is_read: Boolean(st?.is_read),
          read_at: st?.read_at || null,
          is_dismissed: Boolean(st?.is_dismissed),
        };
      })
      .filter((n) => !n.is_dismissed);

    const unreadCount = items.filter((n) => !n.is_read).length;
    if (filter === "unread") items = items.filter((n) => !n.is_read);
    if (filter === "read") items = items.filter((n) => n.is_read);
    return { items, unreadCount, totalCount: items.length };
  }

  await ensurePlatformSchema();
  const [rows] = await connection.query(
    `SELECT n.*, COALESCE(un.is_read, 0) AS is_read, un.read_at, COALESCE(un.is_dismissed, 0) AS is_dismissed
     FROM dm_notifications n
     LEFT JOIN dm_user_notifications un ON un.notification_id = n.id AND un.user_key = ?
     WHERE n.status = 'sent'
     ORDER BY n.created_at DESC
     LIMIT 120`,
    [safeKey],
  );
  let items = (rows || [])
    .filter((n) => matchesUserTarget(n, safeKey, userRole))
    .filter((n) => !Number(n.is_dismissed))
    .map((n) => ({ ...n, is_read: Number(n.is_read) === 1, is_dismissed: false }));

  const unreadCount = items.filter((n) => !n.is_read).length;
  if (filter === "unread") items = items.filter((n) => !n.is_read);
  if (filter === "read") items = items.filter((n) => n.is_read);
  return { items, unreadCount, totalCount: items.length };
};

export const markUserNotification = async ({ notificationId, userKey, read = true, dismissed = false }) => {
  const numId = Number(notificationId);
  const safeKey = String(userKey || "guest").slice(0, 64);
  const now = Date.now();

  if (isMockDb()) {
    let entry = mem.userNotifications.find(
      (u) => Number(u.notification_id) === numId && u.user_key === safeKey,
    );
    if (!entry) {
      entry = {
        id: mem.nextIds.userNotifications++,
        notification_id: numId,
        user_key: safeKey,
        is_read: read ? 1 : 0,
        read_at: read ? now : null,
        is_dismissed: dismissed ? 1 : 0,
        created_at: now,
      };
      mem.userNotifications.push(entry);
    } else {
      if (read) {
        entry.is_read = 1;
        entry.read_at = entry.read_at || now;
      }
      if (dismissed) entry.is_dismissed = 1;
    }
    return true;
  }

  await ensurePlatformSchema();
  await connection.execute(
    `INSERT INTO dm_user_notifications (notification_id, user_key, is_read, read_at, is_dismissed, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       is_read = GREATEST(is_read, VALUES(is_read)),
       read_at = COALESCE(read_at, VALUES(read_at)),
       is_dismissed = GREATEST(is_dismissed, VALUES(is_dismissed))`,
    [numId, safeKey, read ? 1 : 0, read ? now : null, dismissed ? 1 : 0, now],
  );
  return true;
};

export const markAllUserNotificationsRead = async ({ userKey, userRole = 0 }) => {
  const { items } = await getUserNotifications({ userKey, userRole, filter: "unread" });
  for (const item of items) {
    await markUserNotification({ notificationId: item.id, userKey, read: true });
  }
  return items.length;
};

// ---------------- Promotions ----------------
export const listPromotions = async ({ onlyActive = false } = {}) => {
  if (isMockDb()) {
    return onlyActive
      ? mem.promotions.filter((p) => p.status === "active")
      : [...mem.promotions];
  }
  await ensurePlatformSchema();
  const [rows] = await connection.query(
    onlyActive
      ? `SELECT * FROM dm_promotions WHERE status = 'active' ORDER BY created_at DESC`
      : `SELECT * FROM dm_promotions ORDER BY created_at DESC`,
  );
  return rows || [];
};

export const createPromotion = async (payload) => {
  const record = {
    title: String(payload.title || "").trim().slice(0, 160),
    subtitle: String(payload.subtitle || "").trim().slice(0, 200),
    description: String(payload.description || "").trim().slice(0, 2000),
    bonus_type: ["deposit_match", "cashback", "referral_boost", "announcement"].includes(payload.bonus_type)
      ? payload.bonus_type
      : "deposit_match",
    bonus_value: Math.max(0, Number(payload.bonus_value || 0)),
    min_deposit: Math.max(0, Number(payload.min_deposit || 0)),
    code: String(payload.code || "").trim().slice(0, 64),
    status: payload.status === "inactive" ? "inactive" : "active",
    starts_at: String(payload.starts_at || "").slice(0, 32),
    ends_at: String(payload.ends_at || "").slice(0, 32),
    created_at: Date.now(),
  };
  if (!record.title) throw new Error("Promotion title is required.");

  if (isMockDb()) {
    const created = { id: mem.nextIds.promotions++, ...record };
    mem.promotions.unshift(created);
    return created;
  }
  await ensurePlatformSchema();
  const [res] = await connection.execute(
    `INSERT INTO dm_promotions (title, subtitle, description, bonus_type, bonus_value, min_deposit, code, status, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      record.title, record.subtitle, record.description, record.bonus_type,
      record.bonus_value, record.min_deposit, record.code, record.status,
      record.starts_at, record.ends_at, record.created_at,
    ],
  );
  return { id: Number(res?.insertId || 0), ...record };
};

export const togglePromotionStatus = async (id, status) => {
  const numId = Number(id);
  const safeStatus = status === "inactive" ? "inactive" : "active";
  if (isMockDb()) {
    const p = mem.promotions.find((x) => Number(x.id) === numId);
    if (!p) return null;
    p.status = safeStatus;
    return p;
  }
  await ensurePlatformSchema();
  await connection.execute(`UPDATE dm_promotions SET status = ? WHERE id = ?`, [safeStatus, numId]);
  const [rows] = await connection.execute(`SELECT * FROM dm_promotions WHERE id = ? LIMIT 1`, [numId]);
  return rows?.[0] || null;
};

// ---------------- Support Tickets ----------------
export const createSupportTicket = async ({ userKey, userName, subject, category, priority, message }) => {
  const now = Date.now();
  const ticket = {
    user_key: String(userKey || "guest").slice(0, 64),
    user_name: String(userName || "Member").slice(0, 120),
    subject: String(subject || "").trim().slice(0, 180),
    category: ["general", "deposit", "withdrawal", "account", "game", "referral"].includes(category)
      ? category
      : "general",
    priority: ["low", "normal", "high", "urgent"].includes(priority) ? priority : "normal",
    status: "open",
    created_at: now,
    updated_at: now,
  };
  const body = String(message || "").trim().slice(0, 2000);
  if (!ticket.subject || !body) throw new Error("Subject and message are required.");

  if (isMockDb()) {
    const createdTicket = { id: mem.nextIds.tickets++, ...ticket };
    mem.tickets.unshift(createdTicket);
    mem.ticketMessages.push({
      id: mem.nextIds.ticketMessages++,
      ticket_id: createdTicket.id,
      sender_role: "user",
      sender_name: ticket.user_name,
      body,
      created_at: now,
    });
    return createdTicket;
  }

  await ensurePlatformSchema();
  const [res] = await connection.execute(
    `INSERT INTO dm_support_tickets (user_key, user_name, subject, category, priority, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [ticket.user_key, ticket.user_name, ticket.subject, ticket.category, ticket.priority, ticket.status, now, now],
  );
  const ticketId = Number(res?.insertId || 0);
  await connection.execute(
    `INSERT INTO dm_support_messages (ticket_id, sender_role, sender_name, body, created_at) VALUES (?, 'user', ?, ?, ?)`,
    [ticketId, ticket.user_name, body, now],
  );
  return { id: ticketId, ...ticket };
};

export const listSupportTickets = async ({ status = "", userKey = "" } = {}) => {
  if (isMockDb()) {
    let rows = [...mem.tickets];
    if (status) rows = rows.filter((t) => t.status === status);
    if (userKey) rows = rows.filter((t) => t.user_key === userKey);
    return rows.map((t) => ({
      ...t,
      message_count: mem.ticketMessages.filter((m) => Number(m.ticket_id) === Number(t.id)).length,
    }));
  }
  await ensurePlatformSchema();
  const clauses = [];
  const params = [];
  if (status) {
    clauses.push("t.status = ?");
    params.push(status);
  }
  if (userKey) {
    clauses.push("t.user_key = ?");
    params.push(userKey);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const [rows] = await connection.query(
    `SELECT t.*, COUNT(m.id) AS message_count
     FROM dm_support_tickets t
     LEFT JOIN dm_support_messages m ON m.ticket_id = t.id
     ${where}
     GROUP BY t.id
     ORDER BY t.updated_at DESC
     LIMIT 150`,
    params,
  );
  return rows || [];
};

export const getSupportTicketDetail = async (id) => {
  const numId = Number(id);
  if (isMockDb()) {
    const ticket = mem.tickets.find((t) => Number(t.id) === numId);
    if (!ticket) return null;
    const messages = mem.ticketMessages
      .filter((m) => Number(m.ticket_id) === numId)
      .sort((a, b) => a.created_at - b.created_at);
    return { ticket, messages };
  }
  await ensurePlatformSchema();
  const [tRows] = await connection.execute(`SELECT * FROM dm_support_tickets WHERE id = ? LIMIT 1`, [numId]);
  if (!tRows?.[0]) return null;
  const [mRows] = await connection.execute(
    `SELECT * FROM dm_support_messages WHERE ticket_id = ? ORDER BY created_at ASC`,
    [numId],
  );
  return { ticket: tRows[0], messages: mRows || [] };
};

export const addSupportReply = async ({ ticketId, senderRole, senderName, body, nextStatus = "" }) => {
  const numId = Number(ticketId);
  const cleanBody = String(body || "").trim().slice(0, 2000);
  if (!cleanBody) throw new Error("Reply message cannot be empty.");
  const now = Date.now();
  const safeStatus = ["open", "pending", "resolved", "closed"].includes(nextStatus) ? nextStatus : "";

  if (isMockDb()) {
    const ticket = mem.tickets.find((t) => Number(t.id) === numId);
    if (!ticket) return null;
    const msg = {
      id: mem.nextIds.ticketMessages++,
      ticket_id: numId,
      sender_role: senderRole === "admin" ? "admin" : "user",
      sender_name: String(senderName || (senderRole === "admin" ? "Support" : "Member")).slice(0, 120),
      body: cleanBody,
      created_at: now,
    };
    mem.ticketMessages.push(msg);
    ticket.updated_at = now;
    if (safeStatus) ticket.status = safeStatus;
    return { ticket, message: msg };
  }

  await ensurePlatformSchema();
  const [tRows] = await connection.execute(`SELECT * FROM dm_support_tickets WHERE id = ? LIMIT 1`, [numId]);
  if (!tRows?.[0]) return null;
  const [res] = await connection.execute(
    `INSERT INTO dm_support_messages (ticket_id, sender_role, sender_name, body, created_at) VALUES (?, ?, ?, ?, ?)`,
    [numId, senderRole === "admin" ? "admin" : "user", String(senderName || "Support").slice(0, 120), cleanBody, now],
  );
  if (safeStatus) {
    await connection.execute(`UPDATE dm_support_tickets SET status = ?, updated_at = ? WHERE id = ?`, [safeStatus, now, numId]);
  } else {
    await connection.execute(`UPDATE dm_support_tickets SET updated_at = ? WHERE id = ?`, [now, numId]);
  }
  const [updated] = await connection.execute(`SELECT * FROM dm_support_tickets WHERE id = ? LIMIT 1`, [numId]);
  return {
    ticket: updated[0],
    message: { id: Number(res?.insertId || 0), ticket_id: numId, sender_role: senderRole, sender_name: senderName, body: cleanBody, created_at: now },
  };
};

export const updateSupportTicketStatus = async (ticketId, status) => {
  const numId = Number(ticketId);
  if (!["open", "pending", "resolved", "closed"].includes(status)) return null;
  const now = Date.now();
  if (isMockDb()) {
    const ticket = mem.tickets.find((t) => Number(t.id) === numId);
    if (!ticket) return null;
    ticket.status = status;
    ticket.updated_at = now;
    return ticket;
  }
  await ensurePlatformSchema();
  await connection.execute(`UPDATE dm_support_tickets SET status = ?, updated_at = ? WHERE id = ?`, [status, now, numId]);
  const [rows] = await connection.execute(`SELECT * FROM dm_support_tickets WHERE id = ? LIMIT 1`, [numId]);
  return rows?.[0] || null;
};
