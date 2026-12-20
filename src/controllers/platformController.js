import connection from "../config/connectDB.js";
import {
  getClientIp,
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginAttempts,
  createAdminSession,
  getAdminSessionFromReq,
  destroyAdminSession,
  setAdminSessionCookie,
  clearAdminSessionCookie,
  verifySameOriginRequest,
  sanitizeRedirectPath,
} from "../utils/adminAuth.js";
import {
  NOTIFICATION_CATEGORIES,
  getAdminCredentialStatus,
  claimFirstRunAdmin,
  verifyAdminLogin,
  updateAdminPassword,
  logAdminAction,
  listAuditLogs,
  getNotificationCategories,
  setNotificationCategoryEnabled,
  listNotificationTemplates,
  updateNotificationTemplate,
  createNotification,
  sendTemplateNotification,
  listAdminNotifications,
  getUserNotifications,
  markUserNotification,
  markAllUserNotificationsRead,
  listPromotions,
  createPromotion,
  togglePromotionStatus,
  createSupportTicket,
  listSupportTickets,
  getSupportTicketDetail,
  addSupportReply,
  updateSupportTicketStatus,
} from "../utils/platformStore.js";

// Resolve current user key/role from existing `auth` cookie (non-destructive)
const resolveCurrentUser = async (req) => {
  const auth = req.cookies?.auth;
  if (!auth) return { userKey: "guest", userName: "Guest Member", userRole: 0, authenticated: false };
  try {
    const [rows] = await connection.query(
      "SELECT id, id_user, phone, name_user, level, status FROM users WHERE token = ? LIMIT 1",
      [auth],
    );
    const u = rows?.[0];
    if (!u) return { userKey: "guest", userName: "Guest Member", userRole: 0, authenticated: false };
    return {
      userKey: String(u.phone || u.id_user || u.id),
      userName: String(u.name_user || u.phone || "Member"),
      userRole: Number(u.level || 0),
      authenticated: true,
    };
  } catch {
    return { userKey: "guest", userName: "Guest Member", userRole: 0, authenticated: false };
  }
};

// ---------------- Admin Auth Pages & Endpoints ----------------
export const adminLoginPage = async (req, res) => {
  const session = getAdminSessionFromReq(req);
  if (session) return res.redirect("/admin");
  const status = await getAdminCredentialStatus();
  const nextPath = sanitizeRedirectPath(req.query.next, "/admin");
  return res.render("manage/login.ejs", {
    needsSetup: !status.configured,
    adminEmail: status.email || "admin@drakonmaxx.local",
    nextPath,
  });
};

export const adminAuthStatus = async (req, res) => {
  const session = getAdminSessionFromReq(req);
  const status = await getAdminCredentialStatus();
  return res.status(200).json({
    status: true,
    authenticated: Boolean(session),
    needsSetup: !status.configured,
    source: status.source,
    admin: session ? { email: session.email, displayName: session.displayName, role: session.role } : null,
  });
};

export const adminSetupSubmit = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const ip = getClientIp(req);
  const rate = checkLoginRateLimit(ip);
  if (!rate.allowed) {
    return res.status(429).json({ status: false, message: `Too many attempts. Try again in ${rate.retryAfterSec}s.` });
  }
  const { email, displayName, password, confirmPassword } = req.body || {};
  const cleanEmail = String(email || "admin@drakonmaxx.local").trim().toLowerCase();
  if (!cleanEmail.includes("@") || cleanEmail.length > 191) {
    return res.status(400).json({ status: false, message: "Enter a valid administrator email address." });
  }
  if (String(password || "").length < 8) {
    return res.status(400).json({ status: false, message: "Password must be at least 8 characters." });
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return res.status(400).json({ status: false, message: "Passwords do not match." });
  }

  const claimed = await claimFirstRunAdmin({ email: cleanEmail, displayName, password });
  if (!claimed.ok) {
    return res.status(409).json({ status: false, message: "Administrator account is already configured. Please sign in." });
  }

  clearLoginAttempts(ip);
  const { token, session } = createAdminSession({
    email: claimed.email,
    displayName: claimed.displayName,
    role: claimed.role,
    ip,
  });
  setAdminSessionCookie(res, token);
  await logAdminAction({
    actor: session.email,
    actorRole: session.role,
    action: "admin_setup_claimed",
    target: session.email,
    details: "Initial administrator password claimed.",
    ip,
  });

  return res.status(200).json({
    status: true,
    message: "Administrator account created.",
    redirect: sanitizeRedirectPath(req.body?.next, "/admin"),
  });
};

export const adminLoginSubmit = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const ip = getClientIp(req);
  const rate = checkLoginRateLimit(ip);
  if (!rate.allowed) {
    return res.status(429).json({ status: false, message: `Too many failed attempts. Retry in ${rate.retryAfterSec}s.` });
  }

  const { email, password } = req.body || {};
  if (!password) {
    return res.status(400).json({ status: false, message: "Password is required." });
  }

  const result = await verifyAdminLogin({ email, password });
  if (result.needsSetup) {
    return res.status(400).json({ status: false, needsSetup: true, message: "Please set your administrator password first." });
  }
  if (!result.ok) {
    recordFailedLogin(ip);
    await logAdminAction({
      actor: String(email || "unknown"),
      actorRole: "anonymous",
      action: "admin_login_failed",
      target: "admin_portal",
      details: "Invalid credentials supplied.",
      ip,
    });
    return res.status(401).json({ status: false, message: "Invalid email or password." });
  }

  clearLoginAttempts(ip);
  const { token, session } = createAdminSession({
    email: result.email,
    displayName: result.displayName,
    role: result.role,
    ip,
  });
  setAdminSessionCookie(res, token);
  await logAdminAction({
    actor: session.email,
    actorRole: session.role,
    action: "admin_login",
    target: "admin_portal",
    details: "Administrator signed in.",
    ip,
  });

  return res.status(200).json({
    status: true,
    message: "Welcome back.",
    redirect: sanitizeRedirectPath(req.body?.next, "/admin"),
  });
};

export const adminLogout = async (req, res) => {
  const session = getAdminSessionFromReq(req);
  if (session) {
    await logAdminAction({
      actor: session.email,
      actorRole: session.role,
      action: "admin_logout",
      target: "admin_portal",
      details: "Administrator signed out.",
      ip: getClientIp(req),
    });
  }
  destroyAdminSession(req);
  clearAdminSessionCookie(res);
  if (String(req.headers.accept || "").includes("application/json")) {
    return res.status(200).json({ status: true, redirect: "/admin/login" });
  }
  return res.redirect("/admin/login");
};

export const adminUpdatePassword = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const session = getAdminSessionFromReq(req);
  const { currentPassword, newPassword, displayName } = req.body || {};
  if (String(newPassword || "").length < 8) {
    return res.status(400).json({ status: false, message: "New password must be at least 8 characters." });
  }
  const result = await updateAdminPassword({ currentPassword, newPassword, displayName });
  if (!result.ok) {
    return res.status(400).json({ status: false, message: result.message });
  }
  if (session) session.displayName = result.displayName;
  await logAdminAction({
    actor: session?.email || "admin",
    actorRole: session?.role || "admin",
    action: "admin_security_update",
    target: "admin_profile",
    details: "Updated administrator profile/password.",
    ip: getClientIp(req),
  });
  return res.status(200).json({ status: true, message: "Security settings updated." });
};

// ---------------- Admin Pages ----------------
export const adminNotificationsPage = async (req, res) => {
  const categories = await getNotificationCategories();
  return res.render("manage/notifications.ejs", { categories });
};

export const adminTransactionsPage = async (req, res) => {
  return res.render("manage/transactions.ejs");
};

export const adminGamesPage = async (req, res) => {
  return res.render("manage/games.ejs");
};

export const adminPromotionsPage = async (req, res) => {
  return res.render("manage/promotions.ejs");
};

export const adminReferralsPage = async (req, res) => {
  return res.render("manage/referrals.ejs");
};

export const adminSupportPage = async (req, res) => {
  return res.render("manage/support.ejs");
};

export const adminLogsPage = async (req, res) => {
  return res.render("manage/logs.ejs");
};

// ---------------- User Pages ----------------
export const userNotificationsPage = async (req, res) => {
  return res.render("member/notifications.ejs");
};

export const userSupportPage = async (req, res) => {
  return res.render("member/support.ejs");
};

// ---------------- User Notification APIs ----------------
export const apiUserNotifications = async (req, res) => {
  const user = await resolveCurrentUser(req);
  const filter = ["all", "unread", "read"].includes(req.query.filter) ? req.query.filter : "all";
  const data = await getUserNotifications({ userKey: user.userKey, userRole: user.userRole, filter });
  return res.status(200).json({ status: true, ...data });
};

export const apiUserMarkNotificationRead = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const user = await resolveCurrentUser(req);
  const id = Number(req.params.id || req.body?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ status: false, message: "Invalid notification ID." });
  }
  await markUserNotification({ notificationId: id, userKey: user.userKey, read: true });
  return res.status(200).json({ status: true });
};

export const apiUserMarkAllRead = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const user = await resolveCurrentUser(req);
  const updated = await markAllUserNotificationsRead({ userKey: user.userKey, userRole: user.userRole });
  return res.status(200).json({ status: true, updated });
};

export const apiUserDismissNotification = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const user = await resolveCurrentUser(req);
  const id = Number(req.params.id || req.body?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ status: false, message: "Invalid notification ID." });
  }
  await markUserNotification({ notificationId: id, userKey: user.userKey, read: true, dismissed: true });
  return res.status(200).json({ status: true });
};

// ---------------- Admin Notification APIs ----------------
export const apiAdminNotificationsList = async (req, res) => {
  const [notifications, templates, categories] = await Promise.all([
    listAdminNotifications({ limit: req.query.limit || 120 }),
    listNotificationTemplates(),
    getNotificationCategories(),
  ]);
  return res.status(200).json({ status: true, notifications, templates, categories });
};

export const apiAdminCreateNotification = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  try {
    const session = getAdminSessionFromReq(req);
    const { title, message, category, priority, targetType, targetValue, scheduledAt } = req.body || {};
    const created = await createNotification({
      title,
      message,
      category,
      priority,
      targetType,
      targetValue,
      scheduledAt,
      createdBy: session?.email || "admin",
      io: req.app.get("io"),
    });
    if (created.skipped) {
      return res.status(400).json({ status: false, message: "That notification category is currently disabled." });
    }
    await logAdminAction({
      actor: session?.email || "admin",
      actorRole: session?.role || "admin",
      action: "notification_sent",
      target: `${created.target_type}:${created.target_value || "all"}`,
      details: `${created.status === "scheduled" ? "Scheduled" : "Sent"} "${created.title}" (${created.category}).`,
      ip: getClientIp(req),
    });
    return res.status(200).json({ status: true, notification: created });
  } catch (err) {
    return res.status(400).json({ status: false, message: err.message || "Could not create notification." });
  }
};

export const apiAdminUpdateTemplate = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const session = getAdminSessionFromReq(req);
  const updated = await updateNotificationTemplate(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ status: false, message: "Template not found." });
  }
  await logAdminAction({
    actor: session?.email || "admin",
    actorRole: session?.role || "admin",
    action: "template_updated",
    target: updated.code,
    details: `Updated template "${updated.name}".`,
    ip: getClientIp(req),
  });
  return res.status(200).json({ status: true, template: updated });
};

export const apiAdminToggleCategory = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const session = getAdminSessionFromReq(req);
  const code = String(req.params.code || req.body?.code || "");
  const enabled = Boolean(req.body?.enabled);
  const ok = await setNotificationCategoryEnabled(code, enabled);
  if (!ok) return res.status(400).json({ status: false, message: "Invalid category." });
  await logAdminAction({
    actor: session?.email || "admin",
    actorRole: session?.role || "admin",
    action: "notification_category_toggle",
    target: code,
    details: `Set category ${code} to ${enabled ? "enabled" : "disabled"}.`,
    ip: getClientIp(req),
  });
  return res.status(200).json({ status: true, code, enabled });
};

// ---------------- Promotions APIs ----------------
export const apiAdminListPromotions = async (req, res) => {
  const promotions = await listPromotions();
  return res.status(200).json({ status: true, promotions });
};

export const apiPublicPromotions = async (req, res) => {
  const promotions = await listPromotions({ onlyActive: true });
  return res.status(200).json({ status: true, promotions });
};

export const apiAdminCreatePromotion = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  try {
    const session = getAdminSessionFromReq(req);
    const created = await createPromotion(req.body || {});
    if (req.body?.broadcast === true) {
      await createNotification({
        title: created.title,
        message: created.subtitle || created.description || "A new promotion is now available on Drakon Maxx.",
        category: "promotion",
        priority: "normal",
        targetType: "all",
        createdBy: session?.email || "admin",
        io: req.app.get("io"),
      });
    }
    await logAdminAction({
      actor: session?.email || "admin",
      actorRole: session?.role || "admin",
      action: "promotion_created",
      target: created.title,
      details: `Created promotion (${created.bonus_type}, ${created.status}).`,
      ip: getClientIp(req),
    });
    return res.status(200).json({ status: true, promotion: created });
  } catch (err) {
    return res.status(400).json({ status: false, message: err.message || "Could not create promotion." });
  }
};

export const apiAdminTogglePromotion = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const session = getAdminSessionFromReq(req);
  const updated = await togglePromotionStatus(req.params.id, req.body?.status);
  if (!updated) return res.status(404).json({ status: false, message: "Promotion not found." });
  await logAdminAction({
    actor: session?.email || "admin",
    actorRole: session?.role || "admin",
    action: "promotion_status",
    target: updated.title,
    details: `Status set to ${updated.status}.`,
    ip: getClientIp(req),
  });
  return res.status(200).json({ status: true, promotion: updated });
};

// ---------------- Customer Support APIs ----------------
export const apiUserListTickets = async (req, res) => {
  const user = await resolveCurrentUser(req);
  const tickets = await listSupportTickets({ userKey: user.userKey });
  return res.status(200).json({ status: true, tickets });
};

export const apiUserCreateTicket = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  try {
    const user = await resolveCurrentUser(req);
    const ticket = await createSupportTicket({
      userKey: user.userKey,
      userName: req.body?.userName || user.userName,
      subject: req.body?.subject,
      category: req.body?.category,
      priority: req.body?.priority,
      message: req.body?.message,
    });
    return res.status(200).json({ status: true, ticket });
  } catch (err) {
    return res.status(400).json({ status: false, message: err.message || "Unable to create ticket." });
  }
};

export const apiUserTicketDetail = async (req, res) => {
  const user = await resolveCurrentUser(req);
  const detail = await getSupportTicketDetail(req.params.id);
  if (!detail) return res.status(404).json({ status: false, message: "Ticket not found." });
  if (detail.ticket.user_key !== user.userKey) {
    return res.status(403).json({ status: false, message: "Access denied." });
  }
  return res.status(200).json({ status: true, ...detail });
};

export const apiUserReplyTicket = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const user = await resolveCurrentUser(req);
  const detail = await getSupportTicketDetail(req.params.id);
  if (!detail) return res.status(404).json({ status: false, message: "Ticket not found." });
  if (detail.ticket.user_key !== user.userKey) {
    return res.status(403).json({ status: false, message: "Access denied." });
  }
  const result = await addSupportReply({
    ticketId: req.params.id,
    senderRole: "user",
    senderName: user.userName,
    body: req.body?.body,
    nextStatus: "open",
  });
  return res.status(200).json({ status: true, ...result });
};

export const apiAdminListTickets = async (req, res) => {
  const status = String(req.query.status || "");
  const tickets = await listSupportTickets({ status });
  return res.status(200).json({ status: true, tickets });
};

export const apiAdminTicketDetail = async (req, res) => {
  const detail = await getSupportTicketDetail(req.params.id);
  if (!detail) return res.status(404).json({ status: false, message: "Ticket not found." });
  return res.status(200).json({ status: true, ...detail });
};

export const apiAdminReplyTicket = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  try {
    const session = getAdminSessionFromReq(req);
    const result = await addSupportReply({
      ticketId: req.params.id,
      senderRole: "admin",
      senderName: session?.displayName || "Drakon Support",
      body: req.body?.body,
      nextStatus: req.body?.nextStatus || "pending",
    });
    if (!result) return res.status(404).json({ status: false, message: "Ticket not found." });

    // Trigger real notification to the ticket owner
    await sendTemplateNotification({
      code: "support_reply",
      vars: { subject: result.ticket.subject },
      targetUserKey: result.ticket.user_key !== "guest" ? result.ticket.user_key : "",
      io: req.app.get("io"),
    });
    await logAdminAction({
      actor: session?.email || "admin",
      actorRole: session?.role || "admin",
      action: "support_reply",
      target: `ticket#${result.ticket.id}`,
      details: `Replied to "${result.ticket.subject}" (${result.ticket.status}).`,
      ip: getClientIp(req),
    });
    return res.status(200).json({ status: true, ...result });
  } catch (err) {
    return res.status(400).json({ status: false, message: err.message || "Could not send reply." });
  }
};

export const apiAdminTicketStatus = async (req, res) => {
  if (!verifySameOriginRequest(req)) {
    return res.status(403).json({ status: false, message: "Invalid request origin." });
  }
  const session = getAdminSessionFromReq(req);
  const ticket = await updateSupportTicketStatus(req.params.id, req.body?.status);
  if (!ticket) return res.status(400).json({ status: false, message: "Invalid ticket or status." });
  await logAdminAction({
    actor: session?.email || "admin",
    actorRole: session?.role || "admin",
    action: "support_status",
    target: `ticket#${ticket.id}`,
    details: `Status updated to ${ticket.status}.`,
    ip: getClientIp(req),
  });
  return res.status(200).json({ status: true, ticket });
};

// ---------------- Audit Logs, Transactions, Referrals, Game Overview ----------------
export const apiAdminAuditLogs = async (req, res) => {
  const logs = await listAuditLogs({
    limit: req.query.limit || 120,
    action: String(req.query.action || ""),
    search: String(req.query.search || ""),
  });
  return res.status(200).json({ status: true, logs });
};

export const apiAdminTransactions = async (req, res) => {
  const safeQuery = async (sql, params = []) => {
    try {
      const [rows] = await connection.query(sql, params);
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  };
  const [recharges, withdraws, referrals] = await Promise.all([
    safeQuery("SELECT * FROM recharge"),
    safeQuery("SELECT * FROM withdraw"),
    safeQuery("SELECT * FROM referral_level_income"),
  ]);

  const txns = [
    ...recharges.map((r) => ({
      id: `DEP-${r.id || r.id_order || ""}`,
      kind: "deposit",
      phone: r.phone || "—",
      amount: Number(r.money || 0),
      status: Number(r.status) === 1 ? "completed" : Number(r.status) === 2 ? "rejected" : "pending",
      method: r.type || r.method || "Deposit",
      time: r.time || r.today || "",
    })),
    ...withdraws.map((w) => ({
      id: `WDR-${w.id || w.id_order || ""}`,
      kind: "withdrawal",
      phone: w.phone || "—",
      amount: Number(w.money || 0),
      status: Number(w.status) === 1 ? "completed" : Number(w.status) === 2 ? "rejected" : "pending",
      method: w.name_bank || w.type || "Withdrawal",
      time: w.time || w.today || "",
    })),
    ...referrals.map((ref) => ({
      id: `REF-${ref.id || ""}`,
      kind: "referral",
      phone: ref.to_phone || "—",
      amount: Number(ref.income_amount || 0),
      status: "completed",
      method: `Level ${ref.level_no || 1} Commission`,
      time: ref.created_at || "",
    })),
  ];

  const kindFilter = String(req.query.kind || "");
  const statusFilter = String(req.query.status || "");
  const q = String(req.query.q || "").toLowerCase();

  let filtered = txns;
  if (kindFilter) filtered = filtered.filter((t) => t.kind === kindFilter);
  if (statusFilter) filtered = filtered.filter((t) => t.status === statusFilter);
  if (q) {
    filtered = filtered.filter((t) =>
      `${t.id} ${t.phone} ${t.method}`.toLowerCase().includes(q),
    );
  }
  return res.status(200).json({ status: true, transactions: filtered.slice(0, 200), total: filtered.length });
};

export const apiAdminReferrals = async (req, res) => {
  const safeQuery = async (sql, params = []) => {
    try {
      const [rows] = await connection.query(sql, params);
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  };
  const [users, commissions] = await Promise.all([
    safeQuery("SELECT id, id_user, name_user, phone, code, invite, level, roses_f, roses_today FROM users"),
    safeQuery("SELECT * FROM referral_level_income"),
  ]);
  const counts = new Map();
  users.forEach((u) => {
    if (u.invite) counts.set(u.invite, (counts.get(u.invite) || 0) + 1);
  });
  const referrers = users
    .map((u) => ({
      id: u.id,
      uid: u.id_user || u.id,
      name: u.name_user || "Member",
      phone: u.phone || "—",
      code: u.code || "—",
      role: Number(u.level) === 2 ? "Collaborator" : Number(u.level) === 1 ? "Admin" : "Member",
      directReferrals: counts.get(u.code) || 0,
      totalCommission: Number(u.roses_f || 0),
      todayCommission: Number(u.roses_today || 0),
    }))
    .sort((a, b) => b.directReferrals - a.directReferrals || b.totalCommission - a.totalCommission);

  return res.status(200).json({
    status: true,
    referrers,
    commissions: commissions.slice(0, 100),
    totalCommissionPaid: commissions.reduce((sum, c) => sum + Number(c.income_amount || 0), 0),
  });
};

export const apiAdminGamesOverview = async (req, res) => {
  const safeCount = async (sql) => {
    try {
      const [rows] = await connection.query(sql);
      return Number(rows?.[0]?.total || 0);
    } catch {
      return 0;
    }
  };
  const [wingoRounds, k3Rounds, d5Rounds] = await Promise.all([
    safeCount("SELECT COUNT(*) AS total FROM minutes_1"),
    safeCount("SELECT COUNT(*) AS total FROM result_k3"),
    safeCount("SELECT COUNT(*) AS total FROM result_5d"),
  ]);
  return res.status(200).json({
    status: true,
    games: [
      { id: "wingo", name: "WinGo", modes: "1m · 3m · 5m · 10m", rounds: wingoRounds, consoleHref: "/admin/manager/index" },
      { id: "k3", name: "K3 Dice", modes: "1m · 3m · 5m · 10m", rounds: k3Rounds, consoleHref: "/admin/manager/k3" },
      { id: "5d", name: "5D Lottery", modes: "1m · 3m · 5m · 10m", rounds: d5Rounds, consoleHref: "/admin/manager/5d" },
      { id: "trx", name: "TRX WinGo", modes: "1m · 3m · 5m · 10m", rounds: 0, consoleHref: "/admin/manager/index" },
    ],
  });
};

export const apiAdminDashboardSummary = async (req, res) => {
  const [notifications, tickets, logs, promotions] = await Promise.all([
    listAdminNotifications({ limit: 6 }),
    listSupportTickets({}),
    listAuditLogs({ limit: 6 }),
    listPromotions({}),
  ]);
  return res.status(200).json({
    status: true,
    notifications,
    unreadTickets: tickets.filter((t) => t.status === "open" || t.status === "pending").length,
    totalTickets: tickets.length,
    activePromotions: promotions.filter((p) => p.status === "active").length,
    recentLogs: logs,
  });
};

export { NOTIFICATION_CATEGORIES };
