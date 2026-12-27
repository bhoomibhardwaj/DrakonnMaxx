import "dotenv/config";

import express from "express";
import configViewEngine from "./config/configEngine.js";
import routes from "./routes/web.js";
import cronJobContronler from "./controllers/cronJobContronler.js";
import socketIoController from "./controllers/socketIoController.js";
import path from "path";
import { fileURLToPath } from "url";
import cookieParser from "cookie-parser";
import compression from "compression";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const publicPath = path.join(__dirname, "public");
const viewsPath = path.join(__dirname, "views");

// console.log("Setting up static files path:", publicPath);

const app = express();
app.disable("x-powered-by");
if (process.env.NODE_ENV === "production") {
  app.set("view cache", true);
}
import { createServer } from "http";

const server = createServer(app);
import { Server } from "socket.io";

const io = new Server(server);
app.set("io", io);

const port = process.env.PORT || 3000;

// Normalize SKIP_DB (connectDB defaults to "true" when no MySQL host is configured)
const _SKIP_DB = (process.env.SKIP_DB || "").toString().trim().toLowerCase();

app.use(compression({ level: 6, threshold: 1024 }));
app.use(cookieParser());
// app.use(express.static('public'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// setup viewEngine
configViewEngine(app);
// Response rewrite middleware: replace rupee sign with dollar, change language label IND -> US and set default phone dropdown to +1
const countryFlags = {
  "+1": "🇺🇸",
  "+66": "🇹🇭",
  "+62": "🇮🇩",
  "+95": "🇲🇲",
  "+971": "🇦🇪",
  "+54": "🇦🇷",
  "+880": "🇧🇩",
  "+975": "🇧🇹",
  "+267": "🇧🇼",
  "+235": "🇹🇩",
  "+269": "🇰🇲",
  "+20": "🇪🇬",
  "+251": "🇪🇹",
  "+33": "🇫🇷",
  "+995": "🇬🇪",
  "+233": "🇬🇭",
  "+91": "🇮🇳",
  "+39": "🇮🇹",
  "+7": "🇷🇺",
  "+254": "🇰🇪",
  "+231": "🇱🇷",
  "+218": "🇱🇾",
  "+212": "🇲🇦",
  "+977": "🇳🇵",
  "+234": "🇳🇬",
  "+92": "🇵🇰",
  "+51": "🇵🇪",
  "+250": "🇷🇼",
  "+27": "🇿🇦",
  "+94": "🇱🇰",
  "+249": "🇸🇩",
  "+255": "🇹🇿",
  "+90": "🇹🇷",
  "+260": "🇿🇲",
  "+263": "🇿🇼",
};

app.use((req, res, next) => {
  const _send = res.send;
  res.send = function (body) {
    try {
      const isHtmlResponse =
        typeof res.get === "function" &&
        ((res.get("Content-Type") || "").includes("text/html") ||
          (res.get("Content-Type") || "").includes("application/xhtml+xml"));

      if (Buffer.isBuffer(body) && isHtmlResponse) {
        body = body.toString("utf8");
      }

      if (typeof body === "string") {
        const isAdminOrManagerRoute = /^\/(?:admin|manager)(?:$|\/|-)/.test(req.path || "");
        const isAdminAuthRoute = /^\/admin\/(?:login|setup)(?:$|\/)/.test(req.path || "");
        if (body.includes("</head>")) {
          const headTags = [];
          if (isAdminOrManagerRoute && !isAdminAuthRoute) {
            if (!body.includes("/css/admin-modern.css")) {
              headTags.push('  <link rel="stylesheet" href="/css/admin-modern.css">');
            }
          } else if (!isAdminAuthRoute) {
            if (!body.includes("fonts.googleapis.com/css2?family=DM+Sans")) {
              headTags.push(
                '  <link rel="preconnect" href="https://fonts.googleapis.com">',
                '  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
                '  <link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" onload="this.onload=null;this.rel=\'stylesheet\'">',
                '  <noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"></noscript>',
              );
            }
            if (!body.includes("/css/drakon-luxury.css")) {
              headTags.push('  <link rel="stylesheet" href="/css/drakon-luxury.css">');
            }
          }
          if (headTags.length) {
            body = body.replace("</head>", headTags.join("\n") + "\n</head>");
          }
        }

        if (body.indexOf("â‚¹") !== -1) body = body.replace(/â‚¹/g, "₹");

        if (body.includes("</body>") && !isAdminOrManagerRoute && !body.includes("data-drakon-notif-client")) {
          const hasSocketIo = /socket\.io(?:\.min)?\.js/.test(body);
          const socketTag = hasSocketIo ? "" : '<script src="/socket.io/socket.io.js" defer></script>\n';
          body = body.replace(
            "</body>",
            `${socketTag}<script src="/js/notification-client.js" data-drakon-notif-client defer></script>\n</body>`,
          );
        }

        if (body.includes("</body>") && !body.includes("data-drakon-currency-normalizer")) {
          body = body.replace(
            "</body>",
            `<script data-drakon-currency-normalizer>
(function () {
  var p = window.location.pathname;
  if (/^\\/wallet\\/(?:recharge|withdrawal)(?:$|\\/)/.test(p) || /^\\/wallet\\/paynow\\/manual_usdt(?:$|\\/)/.test(p)) return;
  var rupee = "\\u20B9";
  var garbled = "\\u00e2\\u201a\\u00b9";
  var skipSelector = "script,style,textarea,input,code,pre";
  var hasTarget = function (s) { return s && (s.indexOf("$") !== -1 || s.indexOf(garbled) !== -1); };
  var normalizeTextNode = function (node) {
    if (!node || node.nodeType !== 3 || !hasTarget(node.nodeValue)) return;
    if (node.parentElement && node.parentElement.closest(skipSelector)) return;
    var nextValue = node.nodeValue.replace(/\\u00e2\\u201a\\u00b9/g, rupee).replace(/\\$/g, rupee);
    if (nextValue !== node.nodeValue) node.nodeValue = nextValue;
  };
  var normalizeRoot = function (root) {
    if (!root) return;
    if (root.nodeType === 3) { normalizeTextNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (!hasTarget(root.textContent)) return;
    var walker = document.createTreeWalker(root, 4, null);
    var node;
    while ((node = walker.nextNode())) normalizeTextNode(node);
  };
  if (document.body) normalizeRoot(document.body);
  var pending = [];
  var rafId = 0;
  var flush = function () {
    rafId = 0;
    var batch = pending;
    pending = [];
    for (var i = 0; i < batch.length; i++) normalizeRoot(batch[i]);
  };
  new MutationObserver(function (mutations) {
    for (var i = 0; i < mutations.length; i++) {
      var m = mutations[i];
      if (m.type === "characterData") {
        if (hasTarget(m.target.nodeValue)) pending.push(m.target);
      } else if (m.addedNodes && m.addedNodes.length) {
        for (var j = 0; j < m.addedNodes.length; j++) {
          var n = m.addedNodes[j];
          if ((n.nodeType === 3 || n.nodeType === 1) && hasTarget(n.textContent)) pending.push(n);
        }
      }
    }
    if (pending.length && !rafId) {
      rafId = window.requestAnimationFrame ? window.requestAnimationFrame(flush) : setTimeout(flush, 16);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
})();
</script>
</body>`,
          );
        }

        // Guard legacy HTML regex passes behind fast substring checks
        if (body.indexOf("🇮🇳") !== -1) {
          body = body.replace(/🇮🇳/g, "🇺🇸");
        }
        if (body.indexOf(">IND<") !== -1) {
          body = body.replace(
            /<span[^>]*class=["'][^"']*lang-text[^"']*["'][^>]*>IND<\/span>/g,
            '<span class="lang-text">US</span>',
          );
        }
        if (body.indexOf("dropdown__value") !== -1 && body.indexOf("+91") !== -1) {
          body = body.replace(
            /(<div[^>]*class=["'][^"']*dropdown__value[^"']*["'][^>]*>\s*<span[^>]*>)(\+91)(<\/span>)/g,
            "$1+1$3",
          );
        }
        if (body.indexOf("dropdown__list-item") !== -1) {
          if (body.indexOf("+91") !== -1) {
            body = body.replace(
              /(<div[^>]*class=["']dropdown__list-item active["'][^>]*>\s*<span[^>]*>\+91<\/span>)/g,
              (m) => m.replace(" active", ""),
            );
          }
          body = body.replace(
            /(<div[^>]*class=["']dropdown__list-item["'][^>]*>\s*<span[^>]*>\+1<\/span>\s*(?:USA|Canada)[^<]*<\/div>)/,
            (m) => m.replace("<div", '<div class="dropdown__list-item active"'),
          );
          Object.entries(countryFlags).forEach(([code, flag]) => {
            if (body.indexOf(code) === -1) return;
            const pattern = new RegExp(
              `(<div[^>]*class=["']dropdown__list-item[^"']*["'][^>]*>\\s*<span[^>]*>)${code.replace(/\+/g, "\\+")}(<\\/span>)`,
              "g",
            );
            body = body.replace(pattern, `$1${flag} ${code}$2`);
          });
        }
      }
    } catch (e) {}
    return _send.call(this, body);
  };
  next();
});

// init Web Routes
routes.initWebRouter(app);

if (!process.env.VERCEL && _SKIP_DB !== "true") {
  cronJobContronler.cronJobGame1p(io);
  socketIoController.sendMessageAdmin(io);
} else if (_SKIP_DB === "true") {
  socketIoController.sendMessageAdmin(io);
  console.warn(
    "[dev] SKIP_DB=true — cron jobs skipped; real-time notification sockets active",
  );
}

// Rendering the portal selector view as fallback
app.get("/", (req, res) => {
  res.render("portal/index");
});

app.get("/__health", (_req, res) => {
  res.status(200).json({ ok: true, isVercel: !!process.env.VERCEL, mockDb: _SKIP_DB === "true" });
});

if (!process.env.VERCEL) {
  server.listen(port, "0.0.0.0", () => {
    console.log("Connected success port: " + port);
  });
}

export default app;
