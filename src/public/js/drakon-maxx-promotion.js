(function () {
  'use strict';

  var state = {
    inviteCode: '',
    inviteLink: '',
    qrInstance: null,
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

  function formatMoney(val, decimals) {
    var d = typeof decimals === 'number' ? decimals : 3;
    var n = Number(val || 0);
    if (!Number.isFinite(n)) n = 0;
    return '\u20B9' + n.toLocaleString('en-IN', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  }

  function copyValue(text, label) {
    if (!text) {
      toast('Please log in to load your invitation details.');
      return;
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        toast(label || 'Copied!');
      } catch (e) {
        toast('Unable to copy automatically.');
      }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast(label || 'Copied!');
      }).catch(fallback);
    } else {
      fallback();
    }
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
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
          window.location.href = '/login';
        });
    });
  }

  // Load real promotion & commission stats from /api/webapi/promotion
  function loadPromotion() {
    fetch('/api/webapi/promotion', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (response) {
        if (!response || response.status === false || !response.invite || !response.info || !response.info[0]) {
          return;
        }
        var inv = response.invite;
        var code = String(response.info[0].code || '').trim();
        var link = window.location.origin + '/register?r_code=' + encodeURIComponent(code);

        state.inviteCode = code;
        state.inviteLink = link;

        // Hero & subordinate metrics
        setText('dpHeroCommission', formatMoney(inv.roses_today, 3));
        setText('dpDirectReg', String(inv.f1_today != null ? inv.f1_today : 0));
        setText('dpTeamReg', String(inv.f_all_today != null ? inv.f_all_today : 0));

        // Copy code pill & QR modal link
        setText('dpInviteCodeText', code || '------');
        setText('dpInviteLinkText', link);

        // Summary data card
        setText('dpWeekCommission', formatMoney(inv.roses_f, 3));
        setText('dpTotalCommission', formatMoney(inv.roses_all, 3));
        setText('dpDirectTotal', String(inv.f1 != null ? inv.f1 : 0));
        setText('dpTeamTotal', String(inv.total_f != null ? inv.total_f : 0));
        setText('dpClaimBtn', 'Claim ' + formatMoney(inv.roses_today || 0, 2));

        // Populate level rebate ratio table inside modal
        if (Array.isArray(response.level) && response.level.length) {
          var levelBox = document.getElementById('dpLevelRows');
          if (levelBox) {
            levelBox.innerHTML = response.level.map(function (e) {
              return (
                '<div class="bd">' +
                '<div>Lvl ' + e.level + '</div>' +
                '<div>' + e.f1 + '%</div>' +
                '<div>' + e.f2 + '%</div>' +
                '<div>' + e.f3 + '%</div>' +
                '<div>' + e.f4 + '%</div>' +
                '</div>'
              );
            }).join('');
          }
        }

        // Generate real QR code for invite link
        var qrEl = document.getElementById('dpQrCode');
        if (qrEl && typeof window.QRCode === 'function' && code) {
          qrEl.innerHTML = '';
          state.qrInstance = new window.QRCode(qrEl, {
            text: link,
            width: 145,
            height: 145,
          });
        }
      })
      .catch(function () {
        // Keep defaults gracefully when offline or unauthenticated
      });
  }

  function initCopyButtons() {
    var codeBtn = document.getElementById('dpCopyCodeBtn');
    if (codeBtn) {
      codeBtn.addEventListener('click', function () {
        copyValue(state.inviteCode, 'Invitation code copied!');
      });
    }
    var modalCopyBtn = document.getElementById('dpModalCopyLink');
    if (modalCopyBtn) {
      modalCopyBtn.addEventListener('click', function () {
        copyValue(state.inviteLink, 'Invitation link copied!');
      });
    }
    var inviteOpen = document.getElementById('dpOpenInviteBtn');
    if (inviteOpen) {
      inviteOpen.addEventListener('click', function () {
        if (state.inviteLink) {
          copyValue(state.inviteLink, 'Invitation link copied!');
        }
        var modal = document.getElementById('dpInviteModal');
        if (modal) modal.hidden = false;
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
          var label = 'Demo spin landed on ' + prizes[winIdx] + '! Share your referral code to earn real commissions.';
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
    initCopyButtons();
    loadBalance();
    loadPromotion();
  });
})();
