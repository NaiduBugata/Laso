(function () {
  'use strict';

  var csrfMeta = document.querySelector('meta[name="csrf-token"]');
  var csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';

  window.LasoAdmin = {
    openModal: function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.add('open');
    },
    closeModal: function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.remove('open');
    },
    openDrawer: function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.add('open');
    },
    closeDrawer: function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.remove('open');
    },
    toast: function (message, isError) {
      var container = document.getElementById('laso-toasts');
      if (!container) return;
      var item = document.createElement('div');
      item.className = 'toast' + (isError ? ' is-error' : '');
      item.textContent = message;
      container.appendChild(item);
      setTimeout(function () {
        if (item.parentNode) item.parentNode.removeChild(item);
      }, 4500);
    },
    renderBarChart: function (canvasId, labels, datasets) {
      var canvas = document.getElementById(canvasId);
      if (!canvas || typeof window.Chart === 'undefined') return;
      var textColor = getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim() || '#52637A';
      var borderColor = getComputedStyle(document.documentElement).getPropertyValue('--border').trim() || '#D5E0EB';
      new window.Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: { labels: labels, datasets: datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: textColor, boxWidth: 12, font: { size: 11 } } }
          },
          scales: {
            x: { ticks: { color: textColor, font: { size: 10 } }, grid: { color: borderColor } },
            y: { beginAtZero: true, ticks: { color: textColor, font: { size: 10 } }, grid: { color: borderColor } }
          }
        }
      });
    }
  };

  // Sidebar collapse & mobile drawer
  var mobileBtn = document.getElementById('sidebar-mobile-toggle');
  var sidebarEl = document.getElementById('laso-sidebar');
  if (mobileBtn && sidebarEl) {
    mobileBtn.addEventListener('click', function () {
      sidebarEl.classList.toggle('open');
    });
  }

  // Collapsible sidebar group persistence
  var groupButtons = document.querySelectorAll('[data-sidebar-group-toggle]');
  var collapsedMap = {};
  try {
    collapsedMap = JSON.parse(window.localStorage.getItem('laso_laravel_sidebar_collapsed') || '{}');
  } catch (e) {}

  groupButtons.forEach(function (btn) {
    var groupId = btn.getAttribute('data-sidebar-group-toggle');
    var groupEl = btn.closest('.nav-group');
    if (groupEl && collapsedMap[groupId] && !groupEl.querySelector('.nav-link.active')) {
      groupEl.classList.add('is-collapsed');
    }
    btn.addEventListener('click', function () {
      if (!groupEl) return;
      groupEl.classList.toggle('is-collapsed');
      collapsedMap[groupId] = groupEl.classList.contains('is-collapsed');
      try {
        window.localStorage.setItem('laso_laravel_sidebar_collapsed', JSON.stringify(collapsedMap));
      } catch (e) {}
    });
  });

  // Sidebar filter search
  var sidebarSearch = document.getElementById('sidebar-filter-input');
  if (sidebarSearch) {
    sidebarSearch.addEventListener('input', function () {
      var q = sidebarSearch.value.trim().toLowerCase();
      document.querySelectorAll('.nav-group').forEach(function (group) {
        var anyMatch = false;
        group.querySelectorAll('.nav-link').forEach(function (link) {
          var match = !q || link.textContent.toLowerCase().indexOf(q) !== -1;
          link.style.display = match ? 'flex' : 'none';
          if (match) anyMatch = true;
        });
        group.style.display = anyMatch ? 'block' : 'none';
        if (q && anyMatch) group.classList.remove('is-collapsed');
      });
    });
  }

  // Topbar quick jump
  var quickJumpInput = document.getElementById('quick-jump-input');
  if (quickJumpInput) {
    quickJumpInput.addEventListener('change', function () {
      var val = quickJumpInput.value.trim();
      var options = document.querySelectorAll('#quick-jump-options option');
      options.forEach(function (opt) {
        if (opt.value === val && opt.getAttribute('data-url')) {
          window.location.href = opt.getAttribute('data-url');
        }
      });
    });
  }

  // Theme switcher (persists server session & cookie without page reload if JS available)
  var themeBtn = document.getElementById('theme-toggle-btn');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      var next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      themeBtn.textContent = next === 'dark' ? 'Light Mode' : 'Dark Mode';
      fetch('/preferences/theme', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken, 'Accept': 'application/json' },
        body: JSON.stringify({ theme: next })
      }).catch(function () {});
    });
  }

  // Password visibility toggles
  document.querySelectorAll('[data-toggle-password]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var targetId = btn.getAttribute('data-toggle-password');
      var input = document.getElementById(targetId);
      if (!input) return;
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
    });
  });

  // Confirmation prompts on forms
  document.querySelectorAll('form[data-confirm]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      var msg = form.getAttribute('data-confirm') || 'Are you sure?';
      if (!window.confirm(msg)) {
        e.preventDefault();
      }
    });
  });

  // Backdrop click / Escape closes modals & drawers
  document.querySelectorAll('.modal-backdrop, .drawer-backdrop').forEach(function (backdrop) {
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) backdrop.classList.remove('open');
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop.open, .drawer-backdrop.open').forEach(function (el) {
        el.classList.remove('open');
      });
    }
  });

  // Socket.IO admin:ops subscription using ephemeral token fetched into closure memory only
  var socketDot = document.getElementById('socket-status-dot');
  var socketLabel = document.getElementById('socket-status-label');
  var liveFeedBody = document.getElementById('live-socket-feed-body');
  var liveFeedEmpty = document.getElementById('live-socket-feed-empty');
  var liveFeedCount = 0;

  function appendLiveEvent(eventName, payload) {
    var summary = (payload && (payload.rideNumber || payload.rideId || payload.driverId || payload.parcelId || payload.trackingCode || payload.status)) || 'Event received';
    window.dispatchEvent(new CustomEvent('laso:socket-event', { detail: { event: eventName, payload: payload } }));

    if (eventName === 'admin:sos_alert') {
      window.LasoAdmin.toast('Emergency SOS triggered on Ride ' + ((payload && payload.rideId) || ''), true);
    }

    if (liveFeedBody) {
      if (liveFeedEmpty) liveFeedEmpty.style.display = 'none';
      var tr = document.createElement('tr');
      var td1 = document.createElement('td');
      var strong = document.createElement('strong');
      strong.textContent = eventName;
      td1.appendChild(strong);

      var td2 = document.createElement('td');
      td2.textContent = String(summary).slice(0, 60);

      var td3 = document.createElement('td');
      td3.textContent = new Date().toLocaleTimeString();

      tr.appendChild(td1);
      tr.appendChild(td2);
      tr.appendChild(td3);
      liveFeedBody.insertBefore(tr, liveFeedBody.firstChild);
      liveFeedCount++;
      while (liveFeedCount > 15 && liveFeedBody.lastChild) {
        liveFeedBody.removeChild(liveFeedBody.lastChild);
        liveFeedCount--;
      }
    }
  }

  function initRealtime() {
    var appShell = document.getElementById('laso-app-shell');
    if (!appShell || typeof window.io === 'undefined') return;

    fetch('/realtime/socket-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken, 'Accept': 'application/json' },
      credentials: 'same-origin'
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg || !cfg.token || !cfg.socketUrl) return;
        var socket = window.io(cfg.socketUrl, {
          auth: { token: cfg.token },
          transports: ['websocket', 'polling']
        });

        socket.on('connect', function () {
          socket.emit('admin:subscribe_ops');
          if (socketDot) socketDot.classList.add('connected');
          if (socketLabel) socketLabel.textContent = 'Live';
        });

        socket.on('disconnect', function () {
          if (socketDot) socketDot.classList.remove('connected');
          if (socketLabel) socketLabel.textContent = 'Reconnecting';
        });

        ['admin:ride_update', 'admin:parcel_update', 'admin:sos_alert', 'admin:sos_update', 'admin:driver_update', 'admin:driver_location'].forEach(function (evt) {
          socket.on(evt, function (payload) {
            appendLiveEvent(evt, payload);
          });
        });
      })
      .catch(function () {});
  }

  initRealtime();
})();
