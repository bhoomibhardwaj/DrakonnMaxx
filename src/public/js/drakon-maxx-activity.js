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

  function formatInr(val, decimals) {
    var d = typeof decimals === 'number' ? decimals : 2;
    var num = Number(val || 0);
    if (!Number.isFinite(num)) num = 0;
    return '\u20B9' + num.toLocaleString('en-IN', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  }

  // Real backend game access check
  window.openControlledGame = async function (gameUrl) {
    try {
      var res = await fetch('/api/webapi/games/status', {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      var data = await res.json();
      if (res.ok && data.status === true && data.enabled === true) {
        window.location.href = gameUrl;
        return;
      }
      toast('Games are temporarily paused by administrator.');
    } catch (e) {
      toast('Unable to reach game server right now.');
    }
  };

  // Load real balance & bonus stats from /api/webapi/GetUserInfo
  function loadUserStats() {
    var pill = document.getElementById('dmBalancePill');
    var totalBonusEl = document.getElementById('daTotalBonus');
    fetch('/api/webapi/GetUserInfo', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) {
        if (payload && payload.status === true && payload.data) {
          if (pill) {
            pill.classList.remove('is-guest');
            pill.href = '/wallet';
            pill.textContent = '\u20B9 ' + Number(payload.data.money_user || 0).toLocaleString('en-IN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            });
          }
          if (totalBonusEl && typeof payload.freeBonus !== 'undefined') {
            totalBonusEl.textContent = formatInr(payload.freeBonus, 3);
          }
        } else if (pill) {
          pill.classList.add('is-guest');
          pill.href = '/login';
          pill.textContent = 'Login';
        }
      })
      .catch(function () {
        if (pill) {
          pill.classList.add('is-guest');
          pill.href = '/login';
          pill.textContent = 'Login';
        }
      });
  }

  // Real backend 7-day check-in / attendance status + claim handlers
  function initCheckInRewards() {
    var days = Array.from(document.querySelectorAll('.da-reward-day[data-dpr]'));
    if (!days.length) return;

    function markReceived(dayNum) {
      var el = document.querySelector('.da-reward-day[data-dpr="' + dayNum + '"]');
      if (!el) return;
      el.classList.add('is-received');
      el.disabled = true;
      var lbl = el.querySelector('.da-reward-label');
      if (lbl) lbl.textContent = 'Received';
    }

    // Fetch current check-in state safely (guarded against empty/unauthenticated response)
    fetch('/api/webapi/checkIn', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (response) {
        if (!response || !Array.isArray(response.datas) || !response.datas[0]) return;
        var row = response.datas[0];
        for (var i = 1; i <= 7; i++) {
          if (row['total' + i] == 0) markReceived(i);
        }
      })
      .catch(function () {
        // Silently ignore when unauthenticated
      });

    // Claim click handler
    days.forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.classList.contains('is-received')) return;
        var day = btn.getAttribute('data-dpr');
        btn.disabled = true;
        fetch('/api/webapi/checkIn', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
          body: 'data=' + encodeURIComponent(day),
        })
          .then(function (r) { return r.json(); })
          .then(function (response) {
            toast((response && response.message) ? response.message : 'Unable to claim reward.');
            if (response && response.status === true) {
              markReceived(day);
              loadUserStats();
            } else {
              btn.disabled = false;
            }
          })
          .catch(function () {
            btn.disabled = false;
            toast('Please log in to claim attendance rewards.');
          });
      });
    });
  }

  // Theme toggle synced with Home page preference
  function initTheme() {
    var btn = document.getElementById('dmThemeBtn');
    var icon = document.getElementById('dmThemeIcon');
    var key = 'drakon-maxx-theme';
    function apply(mode) {
      var isDark = mode === 'dark';
      document.body.classList.toggle('dm-dark', isDark);
      if (icon) icon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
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

  // Sync header bell with injected Socket.IO notification center
  function initBellSync() {
    var btn = document.getElementById('dmBellBtn');
    var badge = document.getElementById('dmBellBadge');
    if (btn) {
      btn.addEventListener('click', function () {
        var realBell = document.getElementById('dkNotifBell');
        if (realBell) realBell.click();
        else window.location.href = '/notifications';
      });
    }
    setInterval(function () {
      var realBadge = document.getElementById('dkNotifBadge');
      if (!badge || !realBadge) return;
      if (realBadge.hidden || !realBadge.textContent || realBadge.textContent === '0') {
        badge.hidden = true;
      } else {
        badge.hidden = false;
        badge.textContent = realBadge.textContent;
      }
    }, 800);
  }

  // Modals + Interactive Lucky Wheel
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
          var label = 'Demo spin landed on ' + prizes[winIdx] + '! Claim daily rewards in Attendance bonus.';
          if (resultEl) resultEl.textContent = label;
          toast(label);
        }, 3900);
      });
    }

    var deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
    });
    var desktopBtn = document.getElementById('dmDesktopBtn');
    if (desktopBtn) {
      desktopBtn.addEventListener('click', function () {
        if (deferredPrompt) {
          deferredPrompt.prompt();
          deferredPrompt = null;
        } else {
          openModal('dmDesktopModal');
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    initTheme();
    initBellSync();
    initModals();
    loadUserStats();
    initCheckInRewards();
  });
})();
