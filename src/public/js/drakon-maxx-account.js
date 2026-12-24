(function () {
  'use strict';

  var state = {
    uid: '',
    authenticated: false,
  };

  function toast(msg) {
    var old = document.querySelector('.dm-toast');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'dm-toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3000);
  }

  function formatMoney(val) {
    var n = Number(val || 0);
    if (!Number.isFinite(n)) n = 0;
    return '\u20B9' + n.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function clearAuthCookies() {
    if (typeof window.unsetCookie === 'function') {
      window.unsetCookie();
      return;
    }
    var exp = 'expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = 'token=;' + exp + ';path=/';
    document.cookie = 'auth=;' + exp + ';path=/';
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function loadUserProfile() {
    fetch('/api/webapi/GetUserInfo', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) {
        var pill = document.getElementById('dmBalancePill');
        var logoutLabel = document.getElementById('daLogoutLabel');
        if (payload && payload.status === true && payload.data) {
          var d = payload.data;
          state.authenticated = true;
          state.uid = String(d.id_user || '');
          var name = String(d.name_user || 'Member').trim();
          var initials = name.slice(0, 2).toUpperCase() || 'DM';
          setText('daUserName', name);
          setText('daAvatarInitials', initials);
          setText('daUidText', 'UID \u00B7 ' + (state.uid || '------'));
          setText('daTotalBalance', formatMoney(d.money_user));
          if (pill) {
            pill.classList.add('is-guest');
            pill.href = '/logout';
            pill.textContent = 'Logout';
          }
          if (logoutLabel) logoutLabel.textContent = 'Log Out';
        } else {
          state.authenticated = false;
          clearAuthCookies();
          if (pill) {
            pill.classList.add('is-guest');
            pill.href = '/logout';
            pill.textContent = 'Logout';
          }
          if (logoutLabel) logoutLabel.textContent = 'Sign In / Sign Up';
        }
        if (pill && pill.dataset.logoutBound !== '1') {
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
                clearAuthCookies();
                window.location.href = '/login';
              });
          });
        }
      })
      .catch(function () {
        state.authenticated = false;
      });
  }

  function initUidCopy() {
    var btn = document.getElementById('daUidCopyBtn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (!state.uid) {
        toast('Sign in to view your UID.');
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(state.uid).then(function () {
          toast('UID copied: ' + state.uid);
        }).catch(function () {
          toast('UID: ' + state.uid);
        });
      } else {
        toast('UID: ' + state.uid);
      }
    });
  }

  function initLogout() {
    var trigger = document.getElementById('daLogoutTrigger');
    var modal = document.getElementById('daLogoutModal');
    var confirmBtn = document.getElementById('daLogoutConfirm');
    if (trigger) {
      trigger.addEventListener('click', function () {
        if (!state.authenticated) {
          window.location.href = '/login';
          return;
        }
        if (modal) modal.hidden = false;
      });
    }
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        clearAuthCookies();
        window.location.href = '/login';
      });
    }
  }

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
          var label = 'Demo spin landed on ' + prizes[winIdx] + '! Open Activity to claim daily bonuses.';
          if (resultEl) resultEl.textContent = label;
          toast(label);
        }, 3900);
      });
    }

    var desktopBtn = document.getElementById('dmDesktopBtn');
    if (desktopBtn) {
      desktopBtn.addEventListener('click', function () { openModal('dmDesktopModal'); });
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    initTheme();
    initBellSync();
    initModals();
    initUidCopy();
    initLogout();
    loadUserProfile();
  });
})();
