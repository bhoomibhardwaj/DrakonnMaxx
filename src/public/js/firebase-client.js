import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  collection,
  query,
  orderBy,
  limit,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";

export const OperationType = Object.freeze({
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write",
});

export const ALLOWED_ADMIN_EMAILS = new Set([
  "bhoomibhardwaj835@gmail.com",
  "growwhite786@gmail.com",
]);

let cachedClientPromise = null;
let cachedAuth = null;
let cachedDb = null;
let cachedConfig = null;

export function handleFirestoreError(error, operationType, path) {
  const user = cachedAuth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function runStartupConnectionCheck(db) {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
    return { connected: true, offline: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
      return { connected: false, offline: true };
    }
    // Permission denied means server responded cleanly and rules are active.
    return { connected: true, offline: false };
  }
}

export async function initFirebaseClient() {
  if (!cachedClientPromise) {
    cachedClientPromise = (async () => {
      const cfg = await fetch("/firebase-applet-config.json", { cache: "no-store" }).then((res) => {
        if (!res.ok) throw new Error("Unable to load Firebase configuration.");
        return res.json();
      });
      const app = getApps().length ? getApp() : initializeApp(cfg);
      // Explicit database ID is required for AI Studio provisioned Enterprise Firestore databases.
      const db = getFirestore(app, cfg.firestoreDatabaseId);
      const auth = getAuth(app);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });

      cachedConfig = cfg;
      cachedAuth = auth;
      cachedDb = db;

      const connectivity = await runStartupConnectionCheck(db);
      return { app, db, auth, provider, config: cfg, connectivity };
    })();
  }
  return cachedClientPromise;
}

export function subscribeAuth(callback) {
  return initFirebaseClient().then(({ auth }) =>
    onAuthStateChanged(auth, (user) => callback(user)),
  );
}

const cleanId = (raw, prefix = "rec") => {
  const sanitized = String(raw || "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 110);
  return sanitized || `${prefix}_${Date.now()}`;
};

const clip = (val, maxLen) => String(val ?? "").trim().slice(0, maxLen);

export async function ensureAdminRecord(user) {
  if (!user || !user.emailVerified) return null;
  const { db } = await initFirebaseClient();
  const path = `admins/${user.uid}`;
  const adminRef = doc(db, "admins", user.uid);
  const email = clip(user.email, 191).toLowerCase();

  try {
    const existingSnap = await getDoc(adminRef);
    if (existingSnap.exists()) {
      return { id: existingSnap.id, ...existingSnap.data() };
    }
  } catch (error) {
    // Allow bootstrapped admin emails to proceed to create
    if (!ALLOWED_ADMIN_EMAILS.has(email)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (!ALLOWED_ADMIN_EMAILS.has(email)) {
    return null;
  }

  const payload = {
    uid: cleanId(user.uid, "adm"),
    email,
    displayName: clip(user.displayName || email.split("@")[0] || "Administrator", 120),
    role: "super_admin",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(adminRef, payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function signInAdminWithGoogle() {
  const { auth, provider } = await initFirebaseClient();
  const credential = await signInWithPopup(auth, provider);
  const user = credential.user;
  const idToken = await user.getIdToken(true);

  // Verify token and authorization on our Express server before issuing the admin session cookie.
  const res = await fetch("/api/admin/auth/firebase", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
    credentials: "same-origin",
    body: JSON.stringify({ idToken }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.status !== true) {
    await signOut(auth).catch(() => {});
    throw new Error(data.message || "This Google account is not authorized for the Admin Portal.");
  }

  try {
    await ensureAdminRecord(user);
  } catch (err) {
    console.warn("Admin Firestore profile check warning:", err?.message || err);
  }

  return { user, serverResult: data };
}

export async function signOutFirebase() {
  const { auth } = await initFirebaseClient();
  await signOut(auth);
}

export async function syncPortalDataToFirestore(bundle) {
  const { db, auth } = await initFirebaseClient();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error("Sign in with an authorized Google admin account to sync with Firestore.");
  }

  const ownerUid = cleanId(user.uid, "adm");
  const results = { usersSynced: 0, activitySynced: 0, reportsSynced: 0, skipped: 0 };

  const users = Array.isArray(bundle?.users) ? bundle.users.slice(0, 50) : [];
  for (const u of users) {
    const userId = cleanId(u.userId || u.phone || u.email || u.uid, "usr");
    const docRef = doc(db, "registeredUsers", userId);
    const path = `registeredUsers/${userId}`;
    try {
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        results.skipped += 1;
        continue;
      }
      await setDoc(docRef, {
        userId,
        uid: clip(u.uid || userId, 64) || userId,
        displayName: clip(u.displayName || "Member", 120) || "Member",
        phone: clip(u.phone || "", 32),
        email: clip(u.email || "", 191).toLowerCase(),
        referralCode: clip(u.referralCode || "", 64),
        invitedBy: clip(u.invitedBy || "", 64),
        role: ["member", "collaborator", "admin"].includes(u.role) ? u.role : "member",
        status: u.status === "suspended" ? "suspended" : "active",
        balance: Number.isFinite(Number(u.balance)) ? Number(u.balance) : 0,
        source: clip(u.source || "user_portal", 40) || "user_portal",
        registeredAt: clip(u.registeredAt || new Date().toISOString(), 64),
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      results.usersSynced += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  const activities = Array.isArray(bundle?.activities) ? bundle.activities.slice(0, 60) : [];
  for (const a of activities) {
    const eventId = cleanId(a.eventId, "evt");
    const docRef = doc(db, "activityLogs", eventId);
    const path = `activityLogs/${eventId}`;
    try {
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        results.skipped += 1;
        continue;
      }
      const validCategories = [
        "registration", "login", "logout", "deposit", "withdrawal",
        "game", "support", "admin", "security", "report",
      ];
      await setDoc(docRef, {
        eventId,
        category: validCategories.includes(a.category) ? a.category : "admin",
        action: clip(a.action || "event", 80) || "event",
        actor: clip(a.actor || "system", 191) || "system",
        actorRole: clip(a.actorRole || "user", 40) || "user",
        target: clip(a.target || "", 160),
        details: clip(a.details || "", 1000),
        ipAddress: clip(a.ipAddress || "", 64),
        ownerUid,
        occurredAt: clip(a.occurredAt || new Date().toISOString(), 64),
        createdAt: serverTimestamp(),
      });
      results.activitySynced += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  const reports = Array.isArray(bundle?.reports) ? bundle.reports.slice(0, 40) : [];
  for (const r of reports) {
    const reportId = cleanId(r.reportId, "rpt");
    const docRef = doc(db, "emailReports", reportId);
    const path = `emailReports/${reportId}`;
    try {
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        results.skipped += 1;
        continue;
      }
      const validTypes = [
        "registration_alert", "login_alert", "activity_digest",
        "admin_alert", "manual_report",
      ];
      await setDoc(docRef, {
        reportId,
        recipientEmail: clip(r.recipientEmail || "growwhite786@gmail.com", 191).toLowerCase(),
        subject: clip(r.subject || "Drakon Maxx Report", 200) || "Drakon Maxx Report",
        reportType: validTypes.includes(r.reportType) ? r.reportType : "manual_report",
        summary: clip(r.summary || "Report summary", 2000) || "Report summary",
        deliveryStatus: ["sent", "queued", "failed"].includes(r.deliveryStatus) ? r.deliveryStatus : "queued",
        provider: clip(r.provider || "awaiting_email_provider", 64) || "awaiting_email_provider",
        recordCount: Number.isFinite(Number(r.recordCount)) ? Math.max(0, Number(r.recordCount)) : 0,
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      results.reportsSynced += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  return results;
}

export async function loadFirestoreOverview() {
  const { db, auth } = await initFirebaseClient();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { authenticated: false, users: [], activities: [], reports: [], config: null };
  }

  const readList = async (colName, maxRows) => {
    try {
      const q = query(collection(db, colName), orderBy("createdAt", "desc"), limit(maxRows));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const [users, activities, reports] = await Promise.all([
    readList("registeredUsers", 50),
    readList("activityLogs", 60),
    readList("emailReports", 40),
  ]);

  let config = null;
  try {
    const cfgSnap = await getDoc(doc(db, "portalConfig", "default"));
    if (cfgSnap.exists()) config = cfgSnap.data();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, "portalConfig/default");
  }

  return {
    authenticated: true,
    databaseId: cachedConfig?.firestoreDatabaseId || "",
    projectId: cachedConfig?.projectId || "",
    userEmail: user.email || "",
    users,
    activities,
    reports,
    config,
  };
}

export async function savePortalConfigToFirestore(settings) {
  const { db, auth } = await initFirebaseClient();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error("Sign in with an authorized Google admin account first.");
  }

  const ref = doc(db, "portalConfig", "default");
  const payload = {
    configId: "default",
    reportRecipientEmail: clip(settings?.reportRecipientEmail || "growwhite786@gmail.com", 191).toLowerCase(),
    autoReportOnRegister: Boolean(settings?.autoReportOnRegister),
    autoReportOnActivity: Boolean(settings?.autoReportOnActivity),
    portalName: clip(settings?.portalName || "Drakon Maxx Admin Portal", 120),
    updatedBy: cleanId(user.uid, "adm"),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "portalConfig/default");
  }
}
