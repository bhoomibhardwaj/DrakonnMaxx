import crypto from "node:crypto";

const DEFAULT_REPORT_EMAIL = "growwhite786@gmail.com";
const MAX_ITEMS = 500;

export const getReportRecipientEmail = () => {
  const configured = String(process.env.REPORT_RECIPIENT_EMAIL || "").trim().toLowerCase();
  return configured && configured.includes("@") ? configured : DEFAULT_REPORT_EMAIL;
};

export const isEmailProviderConfigured = () => Boolean(String(process.env.RESEND_API_KEY || "").trim());

const toSafeId = (prefix, raw = "") => {
  const clean = String(raw || "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 64);
  const hash = crypto.createHash("sha256").update(`${prefix}:${raw}:${Date.now()}`).digest("hex").slice(0, 12);
  const id = `${prefix}_${clean || "rec"}_${hash}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  return id;
};

const toDeterministicId = (prefix, key) => {
  const clean = String(key || "unknown")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 80);
  return `${prefix}_${clean}`.slice(0, 120);
};

// In-memory durable queue mirrored into Firestore when an authenticated admin opens/syncs the Admin Portal.
const portalUsers = new Map();
const portalActivity = [];
const emailReports = [];

const sanitizeText = (value, maxLen) => String(value ?? "").trim().slice(0, maxLen);

const ALLOWED_CATEGORIES = new Set([
  "registration",
  "login",
  "logout",
  "deposit",
  "withdrawal",
  "game",
  "support",
  "admin",
  "security",
  "report",
]);

const ALLOWED_REPORT_TYPES = new Set([
  "registration_alert",
  "login_alert",
  "activity_digest",
  "admin_alert",
  "manual_report",
]);

export const recordRegisteredUser = ({
  id_user,
  phone,
  email,
  name_user,
  code,
  invite,
  role = "member",
  status = "active",
  balance = 0,
  source = "user_portal",
  registeredAt,
}) => {
  const uid = sanitizeText(id_user || phone || email, 64) || `usr_${Date.now()}`;
  const userId = toDeterministicId("usr", phone || email || uid);
  const record = {
    userId,
    uid,
    displayName: sanitizeText(name_user || "Member", 120) || "Member",
    phone: sanitizeText(phone || "", 32),
    email: sanitizeText(email || "", 191).toLowerCase(),
    referralCode: sanitizeText(code || "", 64),
    invitedBy: sanitizeText(invite || "", 64),
    role: ["member", "collaborator", "admin"].includes(role) ? role : "member",
    status: status === "suspended" ? "suspended" : "active",
    balance: Number.isFinite(Number(balance)) ? Number(balance) : 0,
    source: sanitizeText(source || "user_portal", 40) || "user_portal",
    registeredAt: sanitizeText(registeredAt || new Date().toISOString(), 64),
  };
  portalUsers.set(userId, record);
  if (portalUsers.size > MAX_ITEMS) {
    const oldestKey = portalUsers.keys().next().value;
    if (oldestKey) portalUsers.delete(oldestKey);
  }
  return record;
};

export const recordPortalActivity = ({
  category = "admin",
  action = "event",
  actor = "system",
  actorRole = "user",
  target = "",
  details = "",
  ipAddress = "",
  eventId = "",
  occurredAt = "",
}) => {
  const safeCategory = ALLOWED_CATEGORIES.has(category) ? category : "admin";
  const record = {
    eventId: eventId ? sanitizeText(eventId, 120).replace(/[^a-zA-Z0-9_-]/g, "_") : toSafeId("evt", action),
    category: safeCategory,
    action: sanitizeText(action || "event", 80) || "event",
    actor: sanitizeText(actor || "system", 191) || "system",
    actorRole: sanitizeText(actorRole || "user", 40) || "user",
    target: sanitizeText(target || "", 160),
    details: sanitizeText(details || "", 1000),
    ipAddress: sanitizeText(ipAddress || "", 64),
    occurredAt: sanitizeText(occurredAt || new Date().toISOString(), 64),
  };
  portalActivity.unshift(record);
  if (portalActivity.length > MAX_ITEMS) portalActivity.pop();
  return record;
};

const escapeHtml = (str) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const dispatchEmailReport = async ({
  reportType = "manual_report",
  subject,
  summary,
  rows = [],
  recordCount,
  recipientEmail,
}) => {
  const recipient = sanitizeText(recipientEmail || getReportRecipientEmail(), 191).toLowerCase() || DEFAULT_REPORT_EMAIL;
  const safeType = ALLOWED_REPORT_TYPES.has(reportType) ? reportType : "manual_report";
  const safeSubject = sanitizeText(subject || "Drakon Maxx Admin Report", 200) || "Drakon Maxx Admin Report";
  const safeSummary = sanitizeText(summary || "Activity report generated from Drakon Maxx Admin Portal.", 2000);
  const count = Number.isFinite(Number(recordCount)) ? Math.max(0, Number(recordCount)) : rows.length;
  const reportId = toSafeId("rpt", safeType);
  const apiKey = String(process.env.RESEND_API_KEY || "").trim();
  const fromAddress = String(process.env.EMAIL_FROM || "Drakon Maxx Reports <onboarding@resend.dev>").trim();

  let deliveryStatus = "queued";
  let provider = "awaiting_email_provider";
  let deliveryNote = "Stored for Admin Portal & Firestore sync. Add RESEND_API_KEY in Secrets to enable automatic email delivery.";

  if (apiKey) {
    const htmlRows = rows
      .slice(0, 25)
      .map(
        (r) =>
          `<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;">${escapeHtml(r.label || r.action || "Event")}</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;">${escapeHtml(r.value || r.details || "")}</td></tr>`,
      )
      .join("");

    const html = `
      <div style="font-family:Arial,Helvetica,sans-serif;background:#0f1115;padding:24px;color:#f3f4f6;">
        <div style="max-width:600px;margin:0 auto;background:#171a21;border:1px solid #2b2f3a;border-radius:12px;padding:24px;">
          <h2 style="margin:0 0 8px;color:#f3ce74;font-size:20px;">Drakon Maxx Admin Report</h2>
          <p style="margin:0 0 16px;color:#d1d5db;font-size:14px;line-height:1.5;">${escapeHtml(safeSummary)}</p>
          ${htmlRows ? `<table style="width:100%;border-collapse:collapse;background:#ffffff;color:#111827;border-radius:8px;overflow:hidden;">${htmlRows}</table>` : ""}
          <p style="margin:18px 0 0;color:#9ca3af;font-size:12px;">Recipient: ${escapeHtml(recipient)} · Records: ${count} · Generated: ${escapeHtml(new Date().toISOString())}</p>
        </div>
      </div>`;

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [recipient],
          subject: safeSubject,
          text: `${safeSummary}\n\nRecords: ${count}\nGenerated: ${new Date().toISOString()}`,
          html,
        }),
      });
      if (response.ok) {
        deliveryStatus = "sent";
        provider = "resend";
        deliveryNote = "Delivered via Resend API.";
      } else {
        deliveryStatus = "failed";
        provider = "resend";
        deliveryNote = `Resend API returned HTTP ${response.status}.`;
      }
    } catch (err) {
      deliveryStatus = "failed";
      provider = "resend";
      deliveryNote = sanitizeText(err?.message || "Email dispatch network error", 240);
    }
  }

  const record = {
    reportId,
    recipientEmail: recipient,
    subject: safeSubject,
    reportType: safeType,
    summary: safeSummary,
    deliveryStatus,
    provider,
    recordCount: count,
    createdAtIso: new Date().toISOString(),
    deliveryNote,
  };

  emailReports.unshift(record);
  if (emailReports.length > MAX_ITEMS) emailReports.pop();

  recordPortalActivity({
    category: "report",
    action: deliveryStatus === "sent" ? "report_emailed" : "report_queued",
    actor: "system",
    actorRole: "system",
    target: recipient,
    details: `${safeSubject} (${deliveryStatus} via ${provider}).`,
  });

  return record;
};

export const sendPasswordResetOtpEmail = async ({
  toEmail,
  code,
  expiresMinutes = 10,
  userName = "Member",
}) => {
  const recipient = sanitizeText(toEmail, 191).toLowerCase();
  const safeCode = sanitizeText(code, 12);
  const safeName = sanitizeText(userName || "Member", 80) || "Member";
  const ttlMinutes = Math.max(1, Math.min(30, Number(expiresMinutes) || 10));
  const apiKey = String(process.env.RESEND_API_KEY || "").trim();
  const fromAddress = String(process.env.EMAIL_FROM || "Drakon Max <onboarding@resend.dev>").trim();

  if (!apiKey) {
    return {
      ok: false,
      configured: false,
      status: "provider_not_configured",
      message: "Email delivery is not configured yet. Please add RESEND_API_KEY in Settings -> Secrets to send verification codes.",
    };
  }

  const subject = "Your Drakon Max password reset code";
  const text = [
    `Hello ${safeName},`,
    "",
    `Your Drakon Max verification code is: ${safeCode}`,
    "",
    `This code expires in ${ttlMinutes} minutes.`,
    "If you did not request a password reset, you can safely ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family:Inter,Arial,Helvetica,sans-serif;background:#0c0a2a;padding:28px 16px;color:#f8fafc;">
      <div style="max-width:520px;margin:0 auto;background:linear-gradient(160deg,#1a1640 0%,#12102c 100%);border:1px solid rgba(255,214,102,0.32);border-radius:18px;padding:28px;box-shadow:0 20px 50px rgba(0,0,0,0.45);">
        <div style="text-align:center;margin-bottom:20px;">
          <div style="display:inline-block;padding:8px 18px;border-radius:999px;background:rgba(255,204,77,0.14);border:1px solid rgba(255,204,77,0.42);color:#ffd666;font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">Drakon Max</div>
          <h1 style="margin:14px 0 6px;font-size:22px;font-weight:700;color:#ffffff;">Password Reset Code</h1>
          <p style="margin:0;font-size:14px;color:rgba(241,245,249,0.78);">Hello ${escapeHtml(safeName)}, use the code below to reset your password.</p>
        </div>
        <div style="margin:22px 0;padding:18px 16px;border-radius:14px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,214,102,0.45);text-align:center;">
          <div style="font-size:34px;font-weight:800;letter-spacing:0.28em;color:#ffd666;font-family:'Courier New',monospace;padding-left:0.28em;">${escapeHtml(safeCode)}</div>
        </div>
        <p style="margin:0 0 10px;font-size:13px;line-height:1.55;color:rgba(226,232,240,0.82);text-align:center;">This verification code expires in <strong>${ttlMinutes} minutes</strong> and can only be used once.</p>
        <p style="margin:18px 0 0;padding-top:16px;border-top:1px solid rgba(255,255,255,0.12);font-size:12px;line-height:1.5;color:rgba(148,163,184,0.9);text-align:center;">If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.</p>
      </div>
    </div>`;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [recipient],
        subject,
        text,
        html,
      }),
    });

    if (response.ok) {
      return {
        ok: true,
        configured: true,
        status: "sent",
        message: "Verification code email sent.",
      };
    }

    let detail = `Email service returned HTTP ${response.status}.`;
    try {
      const errBody = await response.json();
      if (errBody?.message) {
        detail = sanitizeText(errBody.message, 220);
      }
    } catch {}

    return {
      ok: false,
      configured: true,
      status: "failed",
      message: detail,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      status: "failed",
      message: sanitizeText(err?.message || "Unable to reach email service.", 220),
    };
  }
};

export const listPortalUsers = () => Array.from(portalUsers.values());
export const listPortalActivity = (limit = 150) => portalActivity.slice(0, Math.min(Math.max(Number(limit) || 150, 1), MAX_ITEMS));
export const listEmailReports = (limit = 100) => emailReports.slice(0, Math.min(Math.max(Number(limit) || 100, 1), MAX_ITEMS));

export const buildDigestSummary = ({ users = [], activities = [] }) => {
  const regCount = activities.filter((a) => a.category === "registration").length;
  const loginCount = activities.filter((a) => a.category === "login").length;
  const adminCount = activities.filter((a) => a.category === "admin").length;
  return [
    `Drakon Maxx Status & Activity Report (${new Date().toISOString()})`,
    `Total tracked registered users: ${users.length}`,
    `Recorded activity events: ${activities.length}`,
    `Registrations: ${regCount} | Logins: ${loginCount} | Admin actions: ${adminCount}`,
    users.length
      ? `Latest member: ${users[users.length - 1].displayName} (${users[users.length - 1].email || users[users.length - 1].phone || "—"})`
      : "No new members recorded in this session yet.",
  ].join("\n");
};

export { DEFAULT_REPORT_EMAIL };
