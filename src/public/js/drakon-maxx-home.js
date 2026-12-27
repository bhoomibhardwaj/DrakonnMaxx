(function () {
  'use strict';

  function toast(msg) {
    var old = document.querySelector('.dm-toast');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'dm-toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3200);
  }

  // Cached backend game status check for instant game launches (preserves backend contract)
  var gameStatusCache = { enabled: null, ts: 0, inflight: null };
  var GAME_STATUS_TTL_MS = 15000;
  var prefetchedRoutes = {};

  function fetchGameStatus(force) {
    var now = Date.now();
    if (!force && gameStatusCache.enabled !== null && now - gameStatusCache.ts < GAME_STATUS_TTL_MS) {
      return Promise.resolve({ ok: true, enabled: gameStatusCache.enabled });
    }
    if (gameStatusCache.inflight) return gameStatusCache.inflight;
    gameStatusCache.inflight = fetch('/api/webapi/games/status', {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
      .then(function (res) {
        return res.json().then(function (data) {
          var enabled = Boolean(res.ok && data && data.status === true && data.enabled === true);
          if (res.ok && data && data.status === true) {
            gameStatusCache.enabled = enabled;
            gameStatusCache.ts = Date.now();
          }
          return { ok: res.ok && data && data.status === true, enabled: enabled };
        });
      })
      .catch(function () {
        return { ok: false, enabled: false };
      })
      .finally(function () {
        gameStatusCache.inflight = null;
      });
    return gameStatusCache.inflight;
  }

  function prefetchRoute(url) {
    if (!url || prefetchedRoutes[url] || url.charAt(0) !== '/') return;
    prefetchedRoutes[url] = true;
    var link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = url;
    link.as = 'document';
    document.head.appendChild(link);
  }

  function initGamePrefetch() {
    var warm = function () {
      fetchGameStatus(false);
      ['/win', '/k3', '/5d', '/win/3'].forEach(prefetchRoute);
    };
    if (window.requestIdleCallback) {
      window.requestIdleCallback(warm, { timeout: 1500 });
    } else {
      setTimeout(warm, 900);
    }
    var handleIntent = function (e) {
      var target = e.target && e.target.closest ? e.target.closest('[onclick*="openControlledGame"]') : null;
      if (!target) return;
      var m = (target.getAttribute('onclick') || '').match(/openControlledGame\(['"]([^'"]+)['"]\)/);
      if (m && m[1]) {
        prefetchRoute(m[1]);
        fetchGameStatus(false);
      }
    };
    document.addEventListener('pointerenter', handleIntent, { capture: true, passive: true });
    document.addEventListener('touchstart', handleIntent, { capture: true, passive: true });
  }

  window.openControlledGame = async function (gameUrl) {
    var status = await fetchGameStatus(false);
    if (status.ok && status.enabled) {
      window.location.href = gameUrl;
      return;
    }
    if (status.ok && !status.enabled) {
      toast('Games are temporarily paused by administrator.');
      return;
    }
    toast('Unable to reach game server right now.');
  };

  // Format INR currency cleanly
  function formatInr(val) {
    var num = Number(val || 0);
    if (!Number.isFinite(num)) num = 0;
    return '\u20B9 ' + num.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  // Configure header #dmBalancePill as backend-connected Logout button
  function loadBalance() {
    var pill = document.getElementById('dmBalancePill');
    if (!pill) return;
    pill.href = '/logout';
    pill.textContent = 'Logout';
    pill.setAttribute('aria-label', 'Logout');
    if (pill.dataset.logoutBound === '1') return;
    pill.dataset.logoutBound = '1';
    pill.addEventListener('click', function (e) {
      e.preventDefault();
      if (pill.dataset.loggingOut === '1') return;
      pill.dataset.loggingOut = '1';
      pill.textContent = 'Logging out…';
      fetch('/api/webapi/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      })
        .catch(function () { return null; })
        .then(function () {
          var exp = 'expires=Thu, 01 Jan 1970 00:00:00 GMT';
          document.cookie = 'token=;' + exp + ';path=/';
          document.cookie = 'auth=;' + exp + ';path=/';
          window.location.replace('/login');
        });
    });
  }

  // Theme toggle (pastel light default matching reference screenshot)
  function initTheme() {
    var btn = document.getElementById('dmThemeBtn');
    var icon = document.getElementById('dmThemeIcon');
    var key = 'drakon-maxx-theme';
    function apply(mode) {
      var isDark = mode === 'dark';
      document.body.classList.toggle('dm-dark', isDark);
      if (icon) {
        icon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
      }
    }
    var saved = 'light';
    try { saved = localStorage.getItem(key) || 'light'; } catch (e) {}
    apply(saved);
    if (btn) {
      btn.addEventListener('click', function () {
        var next = document.body.classList.contains('dm-dark') ? 'light' : 'dark';
        apply(next);
        try { localStorage.setItem(key, next); } catch (e) {}
      });
    }
  }

  // Connect header bell button to injected real Socket.IO notification panel
  function initBellSync() {
    var btn = document.getElementById('dmBellBtn');
    var badge = document.getElementById('dmBellBadge');
    if (btn) {
      btn.addEventListener('click', function () {
        var realBell = document.getElementById('dkNotifBell');
        if (realBell) {
          realBell.click();
        } else {
          window.location.href = '/notifications';
        }
      });
    }
    function syncBadge() {
      var realBadge = document.getElementById('dkNotifBadge');
      if (!badge || !realBadge) return;
      if (realBadge.hidden || !realBadge.textContent || realBadge.textContent === '0') {
        badge.hidden = true;
      } else {
        badge.hidden = false;
        badge.textContent = realBadge.textContent;
      }
    }
    var badgeObserver = null;
    function attachBadgeObserver() {
      var realBadge = document.getElementById('dkNotifBadge');
      if (!realBadge || badgeObserver) return Boolean(realBadge);
      badgeObserver = new MutationObserver(syncBadge);
      badgeObserver.observe(realBadge, {
        attributes: true,
        attributeFilter: ['hidden'],
        characterData: true,
        childList: true,
        subtree: true,
      });
      syncBadge();
      return true;
    }
    if (!attachBadgeObserver()) {
      var bodyWait = new MutationObserver(function () {
        if (attachBadgeObserver()) bodyWait.disconnect();
      });
      bodyWait.observe(document.body, { childList: true, subtree: true });
      setTimeout(function () { bodyWait.disconnect(); }, 10000);
    }
  }

  // Hero Carousel
  function initCarousel() {
    var track = document.getElementById('dmHeroTrack');
    var dots = Array.from(document.querySelectorAll('.dm-hero-dot'));
    var prev = document.getElementById('dmHeroPrev');
    var next = document.getElementById('dmHeroNext');
    if (!track || !dots.length) return;
    var idx = 0;
    var total = dots.length;
    var timer = null;

    function go(i) {
      idx = (i + total) % total;
      track.style.transform = 'translateX(-' + idx * 100 + '%)';
      dots.forEach(function (d, di) {
        d.classList.toggle('is-active', di === idx);
      });
    }
    function reset() {
      if (timer) clearInterval(timer);
      timer = setInterval(function () {
        if (document.hidden) return;
        go(idx + 1);
      }, 5000);
    }
    if (prev) prev.addEventListener('click', function () { go(idx - 1); reset(); });
    if (next) next.addEventListener('click', function () { go(idx + 1); reset(); });
    dots.forEach(function (d, di) {
      d.addEventListener('click', function () { go(di); reset(); });
    });
    go(0);
    reset();
  }

  // Category Tabs filtering
  function initCategories() {
    var tabs = Array.from(document.querySelectorAll('.dm-cat[data-cat]'));
    var sections = Array.from(document.querySelectorAll('.dm-section[data-group]'));
    if (!tabs.length || !sections.length) return;

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var cat = tab.getAttribute('data-cat');
        tabs.forEach(function (t) { t.classList.toggle('is-active', t === tab); });
        sections.forEach(function (sec) {
          var groups = (sec.getAttribute('data-group') || '').split(' ');
          var show = cat === 'all' || groups.indexOf(cat) !== -1 || groups.indexOf('always') !== -1;
          sec.hidden = !show;
        });
        if (cat !== 'all') {
          var target = sections.find(function (s) {
            return (s.getAttribute('data-group') || '').split(' ').indexOf(cat) !== -1;
          });
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });

    // View all buttons expand back to Lobby smoothly
    document.querySelectorAll('[data-scroll-to]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        var sel = btn.getAttribute('data-scroll-to');
        var target = sel ? document.querySelector(sel) : null;
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
  }

  // Right Floating Quick Dock
  function initDock() {
    var dock = document.getElementById('dmDock');
    var toggle = document.getElementById('dmDockToggle');
    var icon = document.getElementById('dmDockToggleIcon');
    if (!dock || !toggle) return;
    toggle.addEventListener('click', function () {
      var collapsed = dock.classList.toggle('is-collapsed');
      if (icon) {
        icon.className = collapsed ? 'fa-solid fa-chevron-left' : 'fa-solid fa-chevron-right';
      }
    });
  }

  // Modals (Lucky Spin, Announcement, Add to Desktop)
  function initModals() {
    function openModal(id) {
      var el = document.getElementById(id);
      if (el) el.hidden = false;
    }
    function closeAll() {
      document.querySelectorAll('.dm-modal-backdrop').forEach(function (m) { m.hidden = true; });
    }
    document.querySelectorAll('[data-open-modal]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        openModal(btn.getAttribute('data-open-modal'));
      });
    });
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', closeAll);
    });
    document.querySelectorAll('.dm-modal-backdrop').forEach(function (back) {
      back.addEventListener('click', function (e) {
        if (e.target === back) closeAll();
      });
    });

    // Interactive Lucky Wheel spin
    var spinBtn = document.getElementById('dmSpinBtn');
    var disc = document.getElementById('dmWheelDisc');
    var resultEl = document.getElementById('dmSpinResult');
    var deg = 0;
    var spinning = false;
    var prizes = ['\u20B950', '\u20B9100', '\u20B925', '\u20B9500', '\u20B910', '\u20B9200', 'Bonus x2', '\u20B975'];
    if (spinBtn && disc) {
      spinBtn.addEventListener('click', function () {
        if (spinning) return;
        spinning = true;
        spinBtn.disabled = true;
        var winIdx = Math.floor(Math.random() * prizes.length);
        deg += 1440 + (360 - winIdx * 45) - (deg % 360);
        disc.style.transform = 'rotate(' + deg + 'deg)';
        if (resultEl) resultEl.textContent = 'Spinning...';
        setTimeout(function () {
          spinning = false;
          spinBtn.disabled = false;
          var label = 'Demo spin landed on ' + prizes[winIdx] + '! Open Activity to claim daily rewards.';
          if (resultEl) resultEl.textContent = label;
          toast(label);
        }, 3900);
      });
    }

    // Add to Desktop PWA prompt
    var deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
    });
    var desktopBtn = document.getElementById('dmDesktopBtn');
    if (desktopBtn) {
      desktopBtn.addEventListener('click', async function () {
        if (deferredPrompt) {
          deferredPrompt.prompt();
          deferredPrompt = null;
        } else {
          openModal('dmDesktopModal');
        }
      });
    }
  }

  // Generate vivid self-contained SVG poster artwork for each game card
  function buildPosterSvg(art, seed) {
    var palettes = {
      rocket: ['#0ea5e9', '#1d4ed8', '#0f172a', '#f97316', '#facc15'],
      joker: ['#f43f5e', '#9333ea', '#3b0764', '#fde047', '#38bdf8'],
      balloon: ['#38bdf8', '#22d3ee', '#0284c7', '#facc15', '#fb7185'],
      chicken: ['#fbbf24', '#f97316', '#7c2d12', '#fef08a', '#ef4444'],
      coin: ['#f59e0b', '#be185d', '#3b0764', '#fef08a', '#fb7185'],
      bonusChicken: ['#38bdf8', '#fb923c', '#0c4a6e', '#fde047', '#ef4444'],
      vegas: ['#ec4899', '#7e22ce', '#1e1b4b', '#facc15', '#22d3ee'],
      shoot: ['#f97316', '#0284c7', '#1e293b', '#fde047', '#ef4444'],
      zombie: ['#84cc16', '#7e22ce', '#1e1b4b', '#facc15', '#f43f5e'],
      bag: ['#f59e0b', '#b91c1c', '#450a0a', '#fef08a', '#38bdf8'],
      arrow: ['#22c55e', '#0369a1', '#052e16', '#facc15', '#fb923c'],
      goblin: ['#65a30d', '#581c87', '#14532d', '#fde047', '#a855f7'],
      hamster: ['#fb923c', '#ec4899', '#7c2d12', '#fef08a', '#38bdf8'],
      mines: ['#2563eb', '#7c3aed', '#0f172a', '#fde047', '#ef4444'],
      royal: ['#b45309', '#7e22ce', '#2e1065', '#fde047', '#fb7185'],
      crypto: ['#06b6d4', '#7c3aed', '#09090b', '#facc15', '#ec4899'],
      fruit: ['#22c55e', '#f43f5e', '#14532d', '#fde047', '#fb923c'],
      fish: ['#06b6d4', '#0284c7', '#082f49', '#fde047', '#fb923c'],
      frog: ['#4ade80', '#0ea5e9', '#064e3b', '#facc15', '#f43f5e'],
      shark: ['#0ea5e9', '#1d4ed8', '#082f49', '#fde047', '#94a3b8'],
      icefish: ['#67e8f9', '#0369a1', '#083344', '#ffffff', '#facc15'],
      moto: ['#ef4444', '#f97316', '#1e293b', '#facc15', '#38bdf8'],
      cricket: ['#22c55e', '#0f172a', '#1e3a8a', '#f97316', '#fde047'],
      football: ['#2563eb', '#16a34a', '#0f172a', '#facc15', '#ffffff'],
      plane: ['#3b82f6', '#ec4899', '#1e1b4b', '#fde047', '#f43f5e'],
      crash: ['#6366f1', '#1e1b4b', '#09090b', '#38bdf8', '#facc15'],
      cards: ['#dc2626', '#7e22ce', '#18181b', '#facc15', '#ffffff'],
    };
    var c = palettes[art] || palettes.rocket;
    var gid = 'dmg_' + seed;
    var rgid = 'dmr_' + seed;

    var rays = '';
    for (var i = 0; i < 12; i++) {
      var a = i * 30;
      rays += '<polygon points="60,64 52,0 68,0" fill="#ffffff" opacity="0.11" transform="rotate(' + a + ' 60 64)"/>';
    }

    var motif = '';
    switch (art) {
      case 'rocket':
        motif =
          '<path d="M22 108 Q50 78 78 46" stroke="' + c[4] + '" stroke-width="6" fill="none" stroke-linecap="round" opacity="0.8"/>' +
          '<g transform="rotate(-38 64 58)">' +
          '<path d="M64 16 C79 34 80 62 74 80 L54 80 C48 62 49 34 64 16Z" fill="#ef4444" stroke="#fff" stroke-width="2.5"/>' +
          '<path d="M64 16 C72 28 73 42 71 52 L57 52 C55 42 56 28 64 16Z" fill="#fef08a"/>' +
          '<circle cx="64" cy="48" r="9" fill="#38bdf8" stroke="#fff" stroke-width="2.5"/>' +
          '<path d="M54 68 L42 84 L55 80Z M74 68 L86 84 L73 80Z" fill="#facc15"/>' +
          '<path d="M57 82 Q64 106 71 82Z" fill="#fde047"/>' +
          '</g>' +
          '<circle cx="28" cy="36" r="8" fill="#facc15" stroke="#fff" stroke-width="1.5"/>' +
          '<circle cx="96" cy="96" r="6" fill="#facc15" stroke="#fff" stroke-width="1.2"/>';
        break;
      case 'joker':
      case 'cards':
        motif =
          '<rect x="18" y="34" width="38" height="54" rx="6" fill="#fff" transform="rotate(-18 37 61)" stroke="#fde047" stroke-width="2"/>' +
          '<text x="34" y="64" font-size="22" font-weight="900" fill="#dc2626" transform="rotate(-18 37 61)" text-anchor="middle">A</text>' +
          '<rect x="64" y="34" width="38" height="54" rx="6" fill="#fff" transform="rotate(18 83 61)" stroke="#fde047" stroke-width="2"/>' +
          '<text x="84" y="64" font-size="22" font-weight="900" fill="#1e1b4b" transform="rotate(18 83 61)" text-anchor="middle">K</text>' +
          '<path d="M36 42 L48 22 L60 38 L72 22 L84 42 Z" fill="' + c[3] + '" stroke="#7c2d12" stroke-width="2"/>' +
          '<circle cx="48" cy="20" r="4" fill="#fb7185"/><circle cx="72" cy="20" r="4" fill="#38bdf8"/><circle cx="60" cy="40" r="5" fill="#ef4444"/>' +
          '<circle cx="60" cy="70" r="22" fill="#fde047" stroke="#fff" stroke-width="2.5"/>' +
          '<text x="60" y="77" font-size="20" font-weight="900" fill="#7e22ce" text-anchor="middle">\u2660</text>';
        break;
      case 'balloon':
        motif =
          '<ellipse cx="60" cy="52" rx="31" ry="35" fill="#f97316" stroke="#fff" stroke-width="2.5"/>' +
          '<path d="M60 17 C74 30 74 72 60 87 C46 72 46 30 60 17Z" fill="#fde047"/>' +
          '<path d="M40 28 C50 40 50 66 40 78 M80 28 C70 40 70 66 80 78" stroke="#ef4444" stroke-width="4" fill="none"/>' +
          '<rect x="49" y="92" width="22" height="14" rx="3" fill="#92400e" stroke="#fde047" stroke-width="1.5"/>' +
          '<line x1="51" y1="84" x2="52" y2="92" stroke="#fff" stroke-width="2"/>' +
          '<line x1="69" y1="84" x2="68" y2="92" stroke="#fff" stroke-width="2"/>' +
          '<circle cx="24" cy="30" r="7" fill="#fff" opacity="0.7"/><circle cx="96" cy="40" r="9" fill="#fff" opacity="0.65"/>';
        break;
      case 'chicken':
      case 'bonusChicken':
      case 'vegas':
      case 'royal':
        motif =
          '<ellipse cx="60" cy="84" rx="32" ry="26" fill="#fff" stroke="#fde047" stroke-width="2.5"/>' +
          '<circle cx="60" cy="52" r="24" fill="#fff" stroke="#fed7aa" stroke-width="2"/>' +
          '<path d="M48 31 C45 14 57 12 60 27 C64 12 76 16 72 32Z" fill="#ef4444"/>' +
          '<circle cx="52" cy="50" r="4" fill="#1e1b4b"/><circle cx="68" cy="50" r="4" fill="#1e1b4b"/>' +
          '<circle cx="53" cy="49" r="1.4" fill="#fff"/><circle cx="69" cy="49" r="1.4" fill="#fff"/>' +
          '<polygon points="52,58 68,58 60,70" fill="#f59e0b" stroke="#92400e" stroke-width="1.5"/>' +
          '<circle cx="26" cy="96" r="11" fill="#facc15" stroke="#fff" stroke-width="2"/>' +
          '<circle cx="94" cy="92" r="11" fill="#facc15" stroke="#fff" stroke-width="2"/>';
        break;
      case 'coin':
      case 'bag':
      case 'crypto':
        motif =
          '<circle cx="60" cy="60" r="34" fill="url(#' + rgid + ')" stroke="#fff7ed" stroke-width="4"/>' +
          '<circle cx="60" cy="60" r="25" fill="none" stroke="#b45309" stroke-width="2.5" stroke-dasharray="5 3"/>' +
          '<text x="60" y="70" font-size="30" font-weight="900" fill="#7c2d12" text-anchor="middle">\u20B9</text>' +
          '<circle cx="24" cy="34" r="9" fill="#facc15" stroke="#fff" stroke-width="2"/>' +
          '<circle cx="96" cy="32" r="7" fill="#fde047" stroke="#fff" stroke-width="1.8"/>' +
          '<circle cx="92" cy="94" r="10" fill="#facc15" stroke="#fff" stroke-width="2"/>';
        break;
      case 'mines':
        motif =
          '<rect x="18" y="24" width="24" height="24" rx="5" fill="#facc15" stroke="#fff" stroke-width="2"/>' +
          '<rect x="48" y="24" width="24" height="24" rx="5" fill="#38bdf8" stroke="#fff" stroke-width="2"/>' +
          '<rect x="78" y="24" width="24" height="24" rx="5" fill="#ec4899" stroke="#fff" stroke-width="2"/>' +
          '<rect x="18" y="54" width="24" height="24" rx="5" fill="#22c55e" stroke="#fff" stroke-width="2"/>' +
          '<rect x="48" y="54" width="24" height="24" rx="5" fill="#ef4444" stroke="#fff" stroke-width="2"/>' +
          '<rect x="78" y="54" width="24" height="24" rx="5" fill="#a855f7" stroke="#fff" stroke-width="2"/>' +
          '<text x="30" y="42" font-size="16" font-weight="900" fill="#78350f" text-anchor="middle">?</text>' +
          '<text x="60" y="42" font-size="16" font-weight="900" fill="#fff" text-anchor="middle">?</text>' +
          '<text x="90" y="42" font-size="16" font-weight="900" fill="#fff" text-anchor="middle">?</text>' +
          '<circle cx="60" cy="66" r="8" fill="#18181b"/><circle cx="64" cy="59" r="3" fill="#fde047"/>' +
          '<circle cx="30" cy="66" r="6" fill="#fde047"/><text x="90" y="72" font-size="15" font-weight="900" fill="#fff" text-anchor="middle">\u2605</text>';
        break;
      case 'arrow':
        motif =
          '<circle cx="82" cy="56" r="26" fill="#fff" stroke="#ef4444" stroke-width="5"/>' +
          '<circle cx="82" cy="56" r="14" fill="#ef4444"/>' +
          '<circle cx="82" cy="56" r="5" fill="#facc15"/>' +
          '<path d="M26 26 Q54 60 26 94" stroke="#f59e0b" stroke-width="5" fill="none"/>' +
          '<line x1="20" y1="70" x2="82" y2="56" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>' +
          '<polygon points="82,56 71,52 74,62" fill="#fff"/>';
        break;
      case 'shoot':
        motif =
          '<circle cx="78" cy="48" r="25" fill="#fff" stroke="#ef4444" stroke-width="5"/>' +
          '<circle cx="78" cy="48" r="13" fill="#ef4444"/><circle cx="78" cy="48" r="5" fill="#facc15"/>' +
          '<path d="M18 76 L58 62 L64 78 L26 92 Z" fill="#f97316" stroke="#fff" stroke-width="2"/>' +
          '<circle cx="38" cy="60" r="14" fill="#fff" stroke="#fbbf24" stroke-width="2"/>' +
          '<circle cx="42" cy="58" r="2.5" fill="#1e1b4b"/>';
        break;
      case 'fish':
      case 'shark':
      case 'icefish':
        motif =
          '<ellipse cx="58" cy="62" rx="30" ry="20" fill="#fb923c" stroke="#fff" stroke-width="2.5"/>' +
          '<polygon points="86,62 108,44 106,80" fill="#facc15" stroke="#fff" stroke-width="2"/>' +
          '<path d="M44 43 Q60 28 74 44" fill="#fde047"/>' +
          '<circle cx="42" cy="58" r="5" fill="#fff"/><circle cx="41" cy="58" r="2.5" fill="#0f172a"/>' +
          '<path d="M56 44 Q62 62 56 80 M68 46 Q74 62 68 78" stroke="#fff" stroke-width="3.5" fill="none" opacity="0.8"/>' +
          '<circle cx="24" cy="36" r="6" fill="#fff" opacity="0.5"/><circle cx="34" cy="24" r="4" fill="#fff" opacity="0.4"/>';
        break;
      case 'frog':
        motif =
          '<ellipse cx="60" cy="68" rx="30" ry="22" fill="#22c55e" stroke="#fef08a" stroke-width="2.5"/>' +
          '<circle cx="42" cy="44" r="12" fill="#4ade80" stroke="#fef08a" stroke-width="2"/>' +
          '<circle cx="78" cy="44" r="12" fill="#4ade80" stroke="#fef08a" stroke-width="2"/>' +
          '<circle cx="42" cy="44" r="6" fill="#fff"/><circle cx="42" cy="44" r="3" fill="#0f172a"/>' +
          '<circle cx="78" cy="44" r="6" fill="#fff"/><circle cx="78" cy="44" r="3" fill="#0f172a"/>' +
          '<path d="M42 74 Q60 88 78 74" stroke="#14532d" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
          '<circle cx="94" cy="28" r="8" fill="#facc15" stroke="#fff" stroke-width="2"/>';
        break;
      case 'fruit':
        motif =
          '<circle cx="42" cy="56" r="20" fill="#ef4444" stroke="#fff" stroke-width="2"/>' +
          '<circle cx="78" cy="54" r="20" fill="#facc15" stroke="#fff" stroke-width="2"/>' +
          '<circle cx="60" cy="76" r="21" fill="#a855f7" stroke="#fff" stroke-width="2"/>' +
          '<path d="M52 38 Q60 18 70 34" stroke="#4ade80" stroke-width="5" fill="none" stroke-linecap="round"/>' +
          '<circle cx="38" cy="50" r="4" fill="#fff" opacity="0.6"/><circle cx="74" cy="48" r="4" fill="#fff" opacity="0.6"/>';
        break;
      case 'moto':
        motif =
          '<circle cx="32" cy="82" r="17" fill="#18181b" stroke="#facc15" stroke-width="4"/>' +
          '<circle cx="88" cy="82" r="17" fill="#18181b" stroke="#facc15" stroke-width="4"/>' +
          '<path d="M32 82 L54 56 L82 54 L94 68 L62 82 Z" fill="#ef4444" stroke="#fff" stroke-width="2.5"/>' +
          '<circle cx="58" cy="42" r="11" fill="#38bdf8" stroke="#fff" stroke-width="2"/>' +
          '<line x1="10" y1="98" x2="110" y2="98" stroke="#facc15" stroke-width="3" stroke-dasharray="10 6"/>';
        break;
      case 'cricket':
        motif =
          '<rect x="46" y="34" width="6" height="58" rx="3" fill="#fde047" stroke="#92400e" stroke-width="1.5"/>' +
          '<rect x="57" y="34" width="6" height="58" rx="3" fill="#fde047" stroke="#92400e" stroke-width="1.5"/>' +
          '<rect x="68" y="34" width="6" height="58" rx="3" fill="#fde047" stroke="#92400e" stroke-width="1.5"/>' +
          '<rect x="45" y="31" width="30" height="5" rx="2" fill="#f97316"/>' +
          '<circle cx="78" cy="70" r="14" fill="#dc2626" stroke="#fff" stroke-width="2.5"/>' +
          '<path d="M68 62 Q78 70 88 78" stroke="#fde047" stroke-width="2" fill="none" stroke-dasharray="3 2"/>';
        break;
      case 'football':
        motif =
          '<circle cx="60" cy="60" r="32" fill="#ffffff" stroke="#1e293b" stroke-width="3"/>' +
          '<polygon points="60,42 74,52 69,68 51,68 46,52" fill="#0f172a"/>' +
          '<path d="M60 42 L60 28 M74 52 L89 48 M69 68 L80 83 M51 68 L40 83 M46 52 L31 48" stroke="#0f172a" stroke-width="3"/>' +
          '<circle cx="28" cy="28" r="7" fill="#facc15" opacity="0.8"/>';
        break;
      case 'plane':
      case 'crash':
        motif =
          '<path d="M18 96 Q58 76 102 26" stroke="#facc15" stroke-width="5" fill="none" stroke-linecap="round"/>' +
          '<path d="M28 58 L98 34 L62 84 L54 66 Z" fill="#ef4444" stroke="#fff" stroke-width="2.5"/>' +
          '<circle cx="60" cy="54" r="6" fill="#fef08a"/>' +
          '<path d="M36 96 L44 96 L44 108 L36 108 Z M56 84 L64 84 L64 108 L56 108 Z M76 68 L84 68 L84 108 L76 108 Z" fill="#38bdf8" opacity="0.45"/>';
        break;
      default:
        motif =
          '<circle cx="60" cy="58" r="28" fill="' + c[3] + '" stroke="#fff" stroke-width="3"/>' +
          '<text x="60" y="68" font-size="28" font-weight="900" fill="' + c[2] + '" text-anchor="middle">\u2605</text>';
    }

    return (
      '<svg class="dm-poster-bg" viewBox="0 0 120 156" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
      '<linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="' + c[0] + '"/>' +
      '<stop offset="52%" stop-color="' + c[1] + '"/>' +
      '<stop offset="100%" stop-color="' + c[2] + '"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + rgid + '" cx="35%" cy="30%" r="70%">' +
      '<stop offset="0%" stop-color="#fef08a"/>' +
      '<stop offset="65%" stop-color="#f59e0b"/>' +
      '<stop offset="100%" stop-color="#b45309"/>' +
      '</radialGradient>' +
      '</defs>' +
      '<rect width="120" height="156" fill="url(#' + gid + ')"/>' +
      '<g>' + rays + '</g>' +
      '<circle cx="60" cy="60" r="46" fill="' + c[3] + '" opacity="0.18"/>' +
      '<g transform="translate(0, 8)">' + motif + '</g>' +
      '</svg>'
    );
  }

  function hydratePosters() {
    var cards = document.querySelectorAll('.dm-poster-card[data-art]');
    cards.forEach(function (card, idx) {
      if (card.querySelector('.dm-poster-bg')) return;
      var art = card.getAttribute('data-art') || 'rocket';
      var holder = document.createElement('div');
      holder.innerHTML = buildPosterSvg(art, idx);
      var svg = holder.firstChild;
      if (svg) card.insertBefore(svg, card.firstChild);
    });
  }

  // Winning information rotating strip
  function initWinners() {
    var slots = document.querySelectorAll('.dm-winner-card');
    if (!slots.length) return;
    var games = [
      { name: 'Moto Racing', badge: 'M', cls: 'amber' },
      { name: 'Win Go', badge: 'W', cls: 'rose' },
      { name: 'K3 Lottery', badge: 'K', cls: 'green' },
      { name: '5D Lottery', badge: '5', cls: 'amber' },
      { name: 'Trx Wingo', badge: 'T', cls: 'rose' },
    ];
    var colors = ['#f59e0b', '#e11d48', '#10b981', '#6366f1', '#ec4899'];
    function randName() {
      var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      var s = '';
      for (var i = 0; i < 3; i++) s += chars[Math.floor(Math.random() * chars.length)];
      return 'Mem***' + s;
    }
    function tick() {
      slots.forEach(function (card, idx) {
        var g = games[(Math.floor(Math.random() * games.length) + idx) % games.length];
        var amt = (Math.random() * 4800 + 220).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        var gEl = card.querySelector('.dm-winner-game');
        var chip = card.querySelector('.dm-winner-chip');
        var av = card.querySelector('.dm-winner-avatar');
        var name = card.querySelector('.dm-winner-name');
        var aEl = card.querySelector('.dm-winner-amt');
        if (gEl) gEl.textContent = g.name;
        if (chip) {
          chip.className = 'dm-winner-chip dm-winner-chip--' + g.cls;
          chip.textContent = g.badge;
        }
        if (av) {
          av.style.background = colors[Math.floor(Math.random() * colors.length)];
          av.textContent = g.badge;
        }
        if (name) name.textContent = randName();
        if (aEl) aEl.textContent = '\u20B9' + amt;
      });
    }
    setInterval(function () {
      if (!document.hidden) tick();
    }, 3200);
  }

  // Live animated Earnings Activity SVG Chart
  function initChart() {
    var line = document.getElementById('dmChartLine');
    var area = document.getElementById('dmChartArea');
    var dots = document.getElementById('dmChartDots');
    var valEl = document.getElementById('dmChartValue');
    if (!line || !area || !dots) return;

    var pts = [48, 56, 44, 62, 52, 68, 54, 72, 60, 50];
    function render() {
      var w = 320;
      var h = 84;
      var step = w / (pts.length - 1);
      var coords = pts.map(function (v, i) {
        return { x: i * step, y: h - (v / 100) * (h - 16) - 6 };
      });
      var d = 'M ' + coords[0].x + ' ' + coords[0].y;
      for (var i = 0; i < coords.length - 1; i++) {
        var cx = (coords[i].x + coords[i + 1].x) / 2;
        d += ' C ' + cx + ' ' + coords[i].y + ', ' + cx + ' ' + coords[i + 1].y + ', ' + coords[i + 1].x + ' ' + coords[i + 1].y;
      }
      line.setAttribute('d', d);
      area.setAttribute('d', d + ' L ' + w + ' ' + h + ' L 0 ' + h + ' Z');
      dots.innerHTML = coords.map(function (p, i) {
        var fill = i === coords.length - 1 ? '#fde047' : (i % 2 === 0 ? '#38bdf8' : '#a78bfa');
        return '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (i === coords.length - 1 ? 4.2 : 2.8) + '" fill="' + fill + '" stroke="#0f172a" stroke-width="1.4"/>';
      }).join('');
    }
    render();

    setInterval(function () {
      if (document.hidden) return;
      var last = pts[pts.length - 1];
      var next = Math.max(24, Math.min(88, Math.round(last + (Math.random() - 0.45) * 26)));
      pts.shift();
      pts.push(next);
      render();
      if (valEl) {
        var total = 4400 + next * 14 + Math.floor(Math.random() * 120);
        valEl.textContent = '\u20B9' + total.toLocaleString('en-IN');
      }
    }, 2600);
  }

  // Live Demo Leaderboard auto-updating rows
  function initLeaderboard() {
    var list = document.getElementById('dmBoardList');
    if (!list) return;
    var seed = [
      { rank: 47, name: 'Rud***4JP', amt: '41,97,240.31', bg: '#ea580c' },
      { rank: 48, name: 'Myra***6SX', amt: '42,94,571.48', bg: '#ec4899' },
      { rank: 49, name: 'Viv***9GK', amt: '43,91,902.65', bg: '#06b6d4' },
      { rank: 50, name: 'Arj***5NW', amt: '44,89,233.82', bg: '#8b5cf6' },
      { rank: 51, name: 'Ki***3BZ', amt: '45,86,564.99', bg: '#10b981' },
      { rank: 4, name: 'Kab***3QW', amt: '19,45,20,310.50', bg: '#f59e0b' },
    ];
    function paint() {
      list.innerHTML = seed.map(function (r) {
        return (
          '<div class="dm-board-row">' +
          '<span class="dm-board-rank">' + r.rank + '</span>' +
          '<span class="dm-board-avatar" style="background:' + r.bg + '"><i class="fa-solid fa-user"></i></span>' +
          '<span class="dm-board-name">' + r.name + '</span>' +
          '<span class="dm-board-amt">\u20B9' + r.amt + '</span>' +
          '</div>'
        );
      }).join('');
    }
    paint();
    setInterval(function () {
      if (document.hidden) return;
      var first = seed.shift();
      seed.push(first);
      paint();
    }, 3400);
  }

  document.addEventListener('visibilitychange', function () {
    document.body.classList.toggle('dm-tab-hidden', document.hidden);
  });

  document.addEventListener('DOMContentLoaded', function () {
    document.body.classList.toggle('dm-tab-hidden', document.hidden);
    hydratePosters();
    initTheme();
    initCarousel();
    initCategories();
    initDock();
    initModals();
    initBellSync();
    initWinners();
    initChart();
    initLeaderboard();
    loadBalance();
    initGamePrefetch();
  });
})();
