import crypto from "node:crypto";

const ADMIN_COOKIE_NAME = "drakon_admin_session";
const DEFAULT_ADMIN_ID = "9576211749";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_MAX_ATTEMPTS = 12;

export const getConfiguredAdminId = () =>
  String(process.env.ADMIN_ID || DEFAULT_ADMIN_ID).trim();

const resolveSessionSecret = () => {
  const explicit =
    process.env.ADMIN_SESSION_SECRET ||
    process.env.JWT_ACCESS_TOKEN ||
    "";
  if (explicit) {
    return crypto.createHmac("sha256", explicit).update("drakon-admin-session-v1").digest("hex");
  }
  const envPw = process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSCODE || "";
  if (envPw) {
    return crypto
      .createHmac("sha256", envPw)
      .update(`drakon-admin-session-v1:${getConfiguredAdminId()}`)
      .digest("hex");
  }
  return crypto.randomBytes(32).toString("hex");
};

const SESSION_SECRET = resolveSessionSecret();

// In-memory active session registry, revoked token IDs & login rate limiter
const activeSessions = new Map();
const revokedSessionIds = new Set();
const loginAttempts = new Map();

export const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
};

export const verifyPassword = (password, storedHash) => {
  if (!password || !storedHash || typeof storedHash !== "string") return false;
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(String(password), salt, 64);
    const original = Buffer.from(originalHex, "hex");
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
};

export const isScryptHash = (storedHash) =>
  typeof storedHash === "string" && storedHash.startsWith("scrypt:");

export const verifyLegacyOrScryptPassword = (password, storedHash) => {
  if (typeof password !== "string" || !password || typeof storedHash !== "string" || !storedHash) {
    return { ok: false, needsRehash: false };
  }
  if (isScryptHash(storedHash)) {
    return { ok: verifyPassword(password, storedHash), needsRehash: false };
  }
  // Legacy MD5 hash compatibility for pre-existing user rows; signals upgrade to scrypt on success.
  const md5Hex = crypto.createHash("md5").update(password).digest("hex");
  const ok = safeEqualString(md5Hex.toLowerCase(), storedHash.trim().toLowerCase());
  return { ok, needsRehash: ok };
};

export const safeEqualString = (a, b) => {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

export const isHttpsRequest = (req) => {
  if (!req) return true;
  if (req.secure) return true;
  const proto = String(req.get?.("x-forwarded-proto") || req.headers?.["x-forwarded-proto"] || "").toLowerCase();
  return proto.includes("https");
};

export const getClientIp = (req) => {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.ip || req.socket?.remoteAddress || "unknown";
};

export const checkLoginRateLimit = (ip) => {
  const now = Date.now();
  const entry = loginAttempts.get(ip) || { count: 0, resetAt: now + LOGIN_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + LOGIN_WINDOW_MS;
  }
  loginAttempts.set(ip, entry);
  return {
    allowed: entry.count < LOGIN_MAX_ATTEMPTS,
    remaining: Math.max(0, LOGIN_MAX_ATTEMPTS - entry.count),
    retryAfterSec: Math.ceil((entry.resetAt - now) / 1000),
  };
};

export const recordFailedLogin = (ip) => {
  const now = Date.now();
  const entry = loginAttempts.get(ip) || { count: 0, resetAt: now + LOGIN_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 1;
    entry.resetAt = now + LOGIN_WINDOW_MS;
  } else {
    entry.count += 1;
  }
  loginAttempts.set(ip, entry);
};

export const clearLoginAttempts = (ip) => {
  loginAttempts.delete(ip);
};

const signTokenPayload = (session) => {
  const payload = Buffer.from(
    JSON.stringify({
      id: session.id,
      adminId: session.adminId,
      email: session.email,
      displayName: session.displayName,
      role: session.role,
      iat: session.createdAt,
      exp: session.expiresAt,
    }),
    "utf8",
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
};

const verifySignedToken = (token) => {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.lastIndexOf(".");
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  if (!safeEqualString(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    if (revokedSessionIds.has(parsed.id)) return null;
    return {
      id: parsed.id,
      adminId: String(parsed.adminId || ""),
      email: String(parsed.email || parsed.adminId || ""),
      displayName: String(parsed.displayName || "Super Admin"),
      role: String(parsed.role || ""),
      createdAt: Number(parsed.iat || Date.now()),
      expiresAt: parsed.exp,
    };
  } catch {
    return null;
  }
};

export const createAdminSession = ({ adminId, email, displayName, role = "super_admin", ip = "" }) => {
  const sessionId = crypto.randomBytes(24).toString("hex");
  const now = Date.now();
  const normalizedId = String(adminId || getConfiguredAdminId()).trim();
  const session = {
    id: sessionId,
    adminId: normalizedId,
    email: String(email || normalizedId),
    displayName: String(displayName || "Super Admin"),
    role: String(role || "super_admin"),
    ip,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  activeSessions.set(sessionId, session);
  if (activeSessions.size > 200) {
    const oldestKey = activeSessions.keys().next().value;
    if (oldestKey) activeSessions.delete(oldestKey);
  }
  return { token: signTokenPayload(session), session };
};

export const getAdminSessionFromReq = (req) => {
  const cookieToken = req.cookies?.[ADMIN_COOKIE_NAME];
  const bearer = String(req.headers.authorization || "");
  const rawToken = cookieToken || (bearer.startsWith("Bearer ") ? bearer.slice(7).trim() : "");
  const verified = verifySignedToken(rawToken);
  if (!verified) return null;
  if (revokedSessionIds.has(verified.id)) return null;
  return activeSessions.get(verified.id) || verified;
};

export const destroyAdminSession = (req) => {
  const session = getAdminSessionFromReq(req);
  if (session) {
    activeSessions.delete(session.id);
    revokedSessionIds.add(session.id);
    if (revokedSessionIds.size > 500) {
      const oldestKey = revokedSessionIds.values().next().value;
      if (oldestKey) revokedSessionIds.delete(oldestKey);
    }
  }
};

export const setAdminSessionCookie = (res, token, req = null) => {
  const isHttps = isHttpsRequest(req);
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    ...(isHttps ? ["Secure", "SameSite=None", "Partitioned"] : ["SameSite=Lax"]),
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  res.append("Set-Cookie", parts.join("; "));
};

export const clearAdminSessionCookie = (res, req = null) => {
  const isHttps = isHttpsRequest(req);
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    ...(isHttps ? ["Secure", "SameSite=None", "Partitioned"] : ["SameSite=Lax"]),
    "Max-Age=0",
  ];
  res.append("Set-Cookie", parts.join("; "));
};

export const verifySameOriginRequest = (req) => {
  const method = String(req.method || "GET").toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;

  const customHeader = req.headers["x-requested-with"];
  if (customHeader) return true;

  const origin = req.headers.origin;
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!origin) return true; // Same-origin non-browser / fetch without Origin header
  try {
    const originHost = new URL(origin).host;
    return Boolean(host) && originHost === host;
  } catch {
    return false;
  }
};

export const hasRole = (session, allowedRoles = ["super_admin"]) => {
  if (!session) return false;
  return allowedRoles.includes(session.role);
};

export const isOnlyAuthorizedAdminSession = (session) => {
  if (!session || session.role !== "super_admin") return false;
  return safeEqualString(String(session.adminId || "").trim(), getConfiguredAdminId());
};

export const sanitizeRedirectPath = (value, fallback = "/admin") => {
  const path = String(value || "").trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return fallback;
  if (!path.startsWith("/admin")) return fallback;
  return path;
};

export { ADMIN_COOKIE_NAME, DEFAULT_ADMIN_ID };
