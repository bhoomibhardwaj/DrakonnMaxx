(function () {
  var path = window.location.pathname || '';
  if (
    path.indexOf('/admin') === 0 ||
    path.indexOf('/manager') === 0 ||
    path === '/login' ||
    path === '/register' ||
    path === '/forgot'
  ) {
    return;
  }

  if (document.getElementById('dkNotifRoot')) return;

  var state = {
    open: false,
    items: [],
    unreadCount: 0,
    seenIds: {},
    socket: null,
    pollTimer: null,
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRelativeTime(value) {
    if (!value) return '';
    var ts = typeof value === 'number' ? value : Date.parse(value);
    if (!Number.isFinite(ts)) return '';
    var diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return Math.floor(diffSec / 60) + 'm ago';
    if (diffSec < 86400) return Math.floor(diffSec / 3600) + 'h ago';
    return Math.floor(diffSec / 86400) + 'd ago';
  }

  function categoryLabel(code) {
    var map = {
      account: 'Account',
      deposit: 'Deposit',
      withdrawal: 'Withdrawal',
      game: 'Game',
      promotion: 'Promotion',
      bonus: 'Bonus',
      referral: 'Referral',
      security: 'Security',
      system: 'System',
      support: 'Support',
    };
    return map[String(code || '').toLowerCase()] || 'Update';
  }

  // Mount floating notification bell + glass panel
  var root = document.createElement('div');
  root.id = 'dkNotifRoot';
  root.className = 'dk-notif-root';
  root.innerHTML =
    '<button type="button" class="dk-notif-bell" id="dkNotifBell" aria-label="Notifications" aria-expanded="false">' +
      '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path>' +
        '<path d="M13.73 21a2 2 0 0 1-3.46 0"></path>' +
      '</svg>' +
      '<span class="dk-notif-badge" id="dkNotifBadge" hidden>0</span>' +
    '</button>' +
    '<div class="dk-notif-panel" id="dkNotifPanel" hidden role="region" aria-label="Recent notifications">' +
      '<div class="dk-notif-head">' +
        '<h3 class="dk-notif-title">Notifications</h3>' +
        '<div class="dk-notif-head-actions">' +
          '<button type="button" class="dk-notif-text-btn" id="dkNotifMarkAll">Mark all read</button>' +
        '</div>' +
      '</div>' +
      '<div class="dk-notif-list" id="dkNotifList">' +
        '<div class="dk-notif-empty">Loading notifications…</div>' +
      '</div>' +
      '<div class="dk-notif-foot">' +
        '<a href="/notifications">View all notifications</a>' +
        '<a href="/support">Support</a>' +
      '</div>' +
    '</div>';

  document.body.appendChild(root);

  var bell = document.getElementById('dkNotifBell');
  var badge = document.getElementById('dkNotifBadge');
  var panel = document.getElementById('dkNotifPanel');
  var listEl = document.getElementById('dkNotifList');
  var markAllBtn = document.getElementById('dkNotifMarkAll');

  function updateBadge() {
    var count = Number(state.unreadCount || 0);
    if (count > 0) {
      badge.hidden = false;
      badge.textContent = count > 99 ? '99+' : String(count);
    } else {
      badge.hidden = true;
      badge.textContent = '0';
    }
  }

  function showToast(item) {
    var existing = document.querySelector('.dk-notif-toast');
    if (existing) existing.remove();
    var toast = document.createElement('div');
    toast.className = 'dk-notif-toast';
    toast.innerHTML =
      '<strong>' + escapeHtml(item.title || 'New notification') + '</strong>' +
      '<span>' + escapeHtml(item.message || '') + '</span>';
    document.body.appendChild(toast);
    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 4500);
  }

  function renderList() {
    if (!state.items.length) {
      listEl.innerHTML = '<div class="dk-notif-empty">You are all caught up. No notifications yet.</div>';
      return;
    }
    var html = state.items.slice(0, 12).map(function (item) {
      var id = Number(item.id);
      var unread = !item.is_read;
      return (
        '<div class="dk-notif-item' + (unread ? ' is-unread' : '') + '" data-notif-id="' + id + '">' +
          '<div>' +
            '<div class="dk-notif-item-meta">' +
              '<span class="dk-notif-item-cat">' + escapeHtml(categoryLabel(item.category)) + '</span>' +
              '<span>' + escapeHtml(formatRelativeTime(item.created_at)) + '</span>' +
            '</div>' +
            '<p class="dk-notif-item-title">' + escapeHtml(item.title) + '</p>' +
            '<p class="dk-notif-item-body">' + escapeHtml(item.message) + '</p>' +
          '</div>' +
          '<div class="dk-notif-item-actions">' +
            (unread ? '<button type="button" class="dk-notif-mini-btn" data-action="read" data-id="' + id + '">Read</button>' : '') +
            '<button type="button" class="dk-notif-mini-btn" data-action="dismiss" data-id="' + id + '" aria-label="Dismiss">&times;</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
    listEl.innerHTML = html;
  }

  function fetchNotifications() {
    fetch('/api/notifications?filter=all', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || data.status !== true) return;
        state.items = Array.isArray(data.items)
          ? data.items
          : Array.isArray(data.notifications)
            ? data.notifications
            : [];
        state.unreadCount = Number(data.unreadCount || 0);
        state.items.forEach(function (it) {
          if (it && it.id != null) state.seenIds[String(it.id)] = true;
        });
        updateBadge();
        renderList();
      })
      .catch(function () {
        if (!state.items.length) {
          listEl.innerHTML = '<div class="dk-notif-empty">Unable to load notifications right now.</div>';
        }
      });
  }

  function markRead(id) {
    fetch('/api/notifications/' + encodeURIComponent(id) + '/read', {
      method: 'POST',
      credentials: 'same-origin',
    })
      .then(function () { fetchNotifications(); })
      .catch(function () {});
  }

  function dismissNotification(id) {
    fetch('/api/notifications/' + encodeURIComponent(id), {
      method: 'DELETE',
      credentials: 'same-origin',
    })
      .then(function () { fetchNotifications(); })
      .catch(function () {});
  }

  bell.addEventListener('click', function (e) {
    e.stopPropagation();
    state.open = !state.open;
    panel.hidden = !state.open;
    bell.setAttribute('aria-expanded', state.open ? 'true' : 'false');
    if (state.open) fetchNotifications();
  });

  document.addEventListener('click', function (e) {
    if (
      state.open &&
      !root.contains(e.target) &&
      !(e.target && e.target.closest && e.target.closest('#dmBellBtn'))
    ) {
      state.open = false;
      panel.hidden = true;
      bell.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.open) {
      state.open = false;
      panel.hidden = true;
      bell.setAttribute('aria-expanded', 'false');
    }
  });

  markAllBtn.addEventListener('click', function () {
    fetch('/api/notifications/read-all', {
      method: 'POST',
      credentials: 'same-origin',
    })
      .then(function () { fetchNotifications(); })
      .catch(function () {});
  });

  listEl.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var id = btn.getAttribute('data-id');
    var action = btn.getAttribute('data-action');
    if (action === 'read') markRead(id);
    if (action === 'dismiss') dismissNotification(id);
  });

  function initSocket() {
    if (typeof window.io !== 'function') return;
    try {
      var socket = window.io({ transports: ['websocket', 'polling'] });
      state.socket = socket;
      socket.on('connect', function () {
        fetch('/api/webapi/GetUserInfo', { credentials: 'same-origin' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (data) {
            var phone = data && data.data && (data.data.phone_user || data.data.id_user);
            if (phone) socket.emit('notification:subscribe', { userKey: String(phone) });
          })
          .catch(function () {});
      });
      socket.on('notification:new', function (incoming) {
        if (!incoming || incoming.id == null) return;
        var key = String(incoming.id);
        if (state.seenIds[key]) return;
        state.seenIds[key] = true;
        showToast(incoming);
        fetchNotifications();
        window.dispatchEvent(new CustomEvent('drakon:notification', { detail: incoming }));
      });
    } catch (e) {}
  }

  fetchNotifications();
  initSocket();
  state.pollTimer = window.setInterval(fetchNotifications, 20000);
})();
