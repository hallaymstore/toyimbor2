const API_URL = '/api';

const SLOT_CONFIG = [
  {
    key: 'morning',
    label: '09:00 - 13:00',
    shortLabel: 'Ertalab',
    description: 'Ertalabgi nikoh va dastur uchun',
  },
  {
    key: 'afternoon',
    label: '14:00 - 18:00',
    shortLabel: 'Kunduz',
    description: 'Kunduzgi marosim va dasturxon uchun',
  },
  {
    key: 'evening',
    label: '19:00 - 23:30',
    shortLabel: 'Kechki bazm',
    description: 'Kechki bazm va mehmonlar kutuvi uchun',
  },
];

const SLOT_LOOKUP = Object.fromEntries(SLOT_CONFIG.map((slot) => [slot.key, slot]));

const state = {
  token: localStorage.getItem('token') || null,
  user: null,
  halls: [],
  selectedSlot: null,
};

document.addEventListener('DOMContentLoaded', () => {
  hydrateSession();
  renderHeader();
  renderFooter();
  initRevealObserver();

  const page = document.body.dataset.page;
  const initializer = {
    home: initHomePage,
    halls: initHallsPage,
    hall: initHallPage,
    login: initLoginPage,
    dashboard: initDashboardPage,
    admin: initAdminPage,
    profile: initProfilePage,
    'register-info': () => null,
  }[page];

  if (initializer) {
    initializer();
  }
});

function hydrateSession() {
  const storedUser = localStorage.getItem('user');
  if (!storedUser) {
    return;
  }

  try {
    state.user = JSON.parse(storedUser);
  } catch (error) {
    clearSession();
  }
}

function persistSession(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

function clearSession() {
  state.token = null;
  state.user = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

function getDashboardPath() {
  return state.user?.role === 'admin' ? 'admin.html' : 'dashboard.html';
}

function logout() {
  clearSession();
  window.location.href = 'login.html';
}

window.logout = logout;

async function apiRequest(endpoint, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (error) {
      data = { error: text };
    }
  }

  if (!response.ok) {
    throw new Error(data?.error || 'So‘rovni bajarib bo‘lmadi.');
  }

  return data;
}

function renderHeader() {
  const header = document.getElementById('site-header');
  if (!header) {
    return;
  }

  const currentPage = document.body.dataset.page;
  const links = [
    { href: 'index.html', label: 'Bosh sahifa', active: currentPage === 'home' },
    { href: 'services.html', label: "To'yxonalar", active: currentPage === 'halls' || currentPage === 'hall' },
    { href: 'register.html', label: "Nega registratsiyasiz?", active: currentPage === 'register-info' },
  ];

  const publicLinks = links
    .map(
      (link) =>
        `<a class="${link.active ? 'active' : ''}" href="${link.href}">${link.label}</a>`
    )
    .join('');

  const authSide = state.user
    ? `
      <div class="nav-actions">
        <a class="user-chip" href="${getDashboardPath()}">${escapeHtml(state.user.name || 'Kabinet')}</a>
        <a class="nav-link-soft" href="${state.user.role === 'admin' ? 'admin.html' : 'profile.html'}">${state.user.role === 'admin' ? 'Admin panel' : 'Profil'}</a>
        <button class="btn btn-secondary btn-small" type="button" onclick="logout()">Chiqish</button>
      </div>
    `
    : `
      <div class="nav-actions">
        <a class="nav-link-soft" href="login.html">Owner / admin kirishi</a>
        <a class="btn btn-primary btn-small" href="services.html">Bronlashni boshlash</a>
      </div>
    `;

  header.innerHTML = `
    <nav class="site-nav panel">
      <a class="brand" href="index.html">
        <span class="brand-mark">TB</span>
        <span>
          <strong>ToyimBor Premium</strong>
          <small>Luxury teal wedding halls</small>
        </span>
      </a>
      <div class="nav-links">${publicLinks}</div>
      ${authSide}
    </nav>
  `;
}

function renderFooter() {
  const footer = document.getElementById('site-footer');
  if (!footer) {
    return;
  }

  footer.innerHTML = `
    <div class="footer-shell">
      <div>
        <strong>ToyimBor Premium</strong>
        <p>Registratsiyasiz bron arizalari, 3 slotli booking logikasi va owner/admin uchun professional boshqaruv.</p>
      </div>
      <div class="footer-links">
        <a href="services.html">Katalog</a>
        <a href="login.html">Owner kirishi</a>
        <a href="register.html">Model tushuntirishi</a>
      </div>
    </div>
  `;
}

function initRevealObserver() {
  const items = document.querySelectorAll('.reveal');
  if (!items.length || !('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.2 }
  );

  items.forEach((item) => observer.observe(item));
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCurrency(amount) {
  return new Intl.NumberFormat('uz-UZ', {
    style: 'currency',
    currency: 'UZS',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

function formatDate(dateString, options = {}) {
  if (!dateString) {
    return '';
  }

  return new Intl.DateTimeFormat('uz-UZ', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...options,
  }).format(new Date(`${dateString}T00:00:00`));
}

function formatDateTime(dateString) {
  if (!dateString) {
    return '';
  }

  return new Intl.DateTimeFormat('uz-UZ', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(dateString));
}

function setFeedback(elementId, message, type = 'info') {
  const element = document.getElementById(elementId);
  if (!element) {
    return;
  }

  if (!message) {
    element.className = 'form-feedback hidden';
    element.textContent = '';
    return;
  }

  element.className = `form-feedback ${type}`;
  element.textContent = message;
}

function notify(message, type = 'success') {
  let stack = document.getElementById('toastStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toastStack';
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  stack.appendChild(toast);

  window.setTimeout(() => {
    toast.classList.add('toast-leave');
    window.setTimeout(() => toast.remove(), 260);
  }, 2800);
}

function createEmptyState(title, text) {
  return `
    <article class="panel empty-state">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(text)}</p>
    </article>
  `;
}

function slotStatusClass(status) {
  return {
    pending: 'status-pending',
    confirmed: 'status-confirmed',
    rejected: 'status-rejected',
    expired: 'status-muted',
    cancelled: 'status-muted',
  }[status] || 'status-muted';
}

function slotStatusLabel(status) {
  return {
    pending: 'Ko‘rib chiqilmoqda',
    confirmed: 'Tasdiqlangan',
    rejected: 'Rad etilgan',
    expired: 'Yopilgan',
    cancelled: 'Bekor qilingan',
  }[status] || status;
}

function hallMediaHtml(hall, className = 'hall-media') {
  if (hall.coverImage) {
    return `<img class="${className}" src="${escapeHtml(hall.coverImage)}" alt="${escapeHtml(hall.name)}">`;
  }

  return `
    <div class="${className} media-fallback">
      <span>${escapeHtml(hall.name || 'ToyimBor')}</span>
    </div>
  `;
}

function hallCardHtml(hall) {
  return `
    <article class="hall-card panel reveal">
      ${hallMediaHtml(hall)}
      <div class="hall-card-body">
        <div class="card-topline">
          <span class="tag">${escapeHtml(hall.district || 'Luxury hall')}</span>
          <span class="price-pill">${formatCurrency(hall.priceFrom)}</span>
        </div>
        <h3>${escapeHtml(hall.name)}</h3>
        <p>${escapeHtml(hall.tagline || hall.description || 'Premium marosimlar uchun tayyor to‘yxona profili.')}</p>
        <div class="meta-row">
          <span>${escapeHtml(hall.location || 'Joylashuv ko‘rsatilmagan')}</span>
          <span>${escapeHtml(String(hall.capacity || 0))} mehmon</span>
        </div>
        <div class="chip-row">
          ${(hall.amenities || []).slice(0, 3).map((item) => `<span class="mini-chip">${escapeHtml(item)}</span>`).join('')}
        </div>
        <div class="card-actions">
          <a class="btn btn-primary btn-small" href="hall.html?id=${encodeURIComponent(hall.id)}">Profilni ochish</a>
          <a class="btn btn-secondary btn-small" href="hall.html?id=${encodeURIComponent(hall.id)}#booking">Slotlarni ko‘rish</a>
        </div>
      </div>
    </article>
  `;
}

function bookingCardHtml(booking, mode = 'owner') {
  const actionButtons =
    booking.status === 'pending'
      ? `
        <div class="action-row">
          <button class="btn btn-primary btn-small" data-action="confirmed" data-id="${booking.id}">Tasdiqlash</button>
          <button class="btn btn-secondary btn-small" data-action="rejected" data-id="${booking.id}">Rad etish</button>
        </div>
      `
      : '';

  const adminButtons =
    mode === 'admin' && booking.status === 'confirmed'
      ? `<div class="action-row"><button class="btn btn-secondary btn-small" data-action="cancelled" data-id="${booking.id}">Bekor qilish</button></div>`
      : '';

  return `
    <article class="list-card">
      <div class="list-card-top">
        <div>
          <h3>${escapeHtml(booking.applicantName)}</h3>
          <p>${escapeHtml(booking.hall?.name || "To'yxona")} · ${escapeHtml(formatDate(booking.eventDate))}</p>
        </div>
        <span class="status-pill ${slotStatusClass(booking.status)}">${escapeHtml(slotStatusLabel(booking.status))}</span>
      </div>
      <div class="detail-list">
        <span>Slot: ${escapeHtml(booking.slotLabel || SLOT_LOOKUP[booking.slotKey]?.label || booking.slotKey)}</span>
        <span>Telefon: ${escapeHtml(booking.phone)}</span>
        <span>Mehmonlar: ${escapeHtml(String(booking.guestCount || 0))}</span>
        <span>Turi: ${escapeHtml(booking.eventType || "To'y marosimi")}</span>
      </div>
      ${booking.note ? `<p class="muted-text">${escapeHtml(booking.note)}</p>` : ''}
      ${booking.responseNote ? `<p class="muted-text"><strong>Izoh:</strong> ${escapeHtml(booking.responseNote)}</p>` : ''}
      ${actionButtons}
      ${adminButtons}
    </article>
  `;
}

function postCardHtml(post) {
  return `
    <article class="list-card">
      <div class="list-card-top">
        <div>
          <h3>${escapeHtml(post.title)}</h3>
          <p>${escapeHtml(formatDateTime(post.createdAt))}</p>
        </div>
        <div class="action-row">
          <button class="btn btn-secondary btn-small" data-edit-post="${post.id}">Tahrirlash</button>
          <button class="btn btn-secondary btn-small" data-delete-post="${post.id}">O'chirish</button>
        </div>
      </div>
      ${post.excerpt ? `<p>${escapeHtml(post.excerpt)}</p>` : ''}
      ${post.imageUrl ? `<a class="link-inline" href="${escapeHtml(post.imageUrl)}" target="_blank" rel="noreferrer">Rasmni ko'rish</a>` : ''}
    </article>
  `;
}

function ensureRole(requiredRole) {
  if (!state.token || !state.user) {
    window.location.href = 'login.html';
    return false;
  }

  if (requiredRole && state.user.role !== requiredRole) {
    window.location.href = getDashboardPath();
    return false;
  }

  return true;
}

async function initHomePage() {
  const statContainer = document.getElementById('summaryStats');
  const featuredContainer = document.getElementById('featuredHalls');

  try {
    const data = await apiRequest('/public/summary');

    statContainer.innerHTML = [
      { label: 'Public to‘yxonalar', value: data.stats.hallsCount },
      { label: 'Faol ownerlar', value: data.stats.ownersCount },
      { label: 'Tasdiqlangan bronlar', value: data.stats.confirmedCount },
      { label: 'Pending arizalar', value: data.stats.pendingCount },
    ]
      .map(
        (item) => `
          <article class="metric-card">
            <span>${escapeHtml(item.label)}</span>
            <strong>${escapeHtml(String(item.value))}</strong>
          </article>
        `
      )
      .join('');

    featuredContainer.innerHTML = data.featuredHalls.length
      ? data.featuredHalls.map(hallCardHtml).join('')
      : createEmptyState("Hozircha public to'yxona yo'q", 'Admin owner yaratgach va owner profilini publish qilgach shu yerda ko‘rinadi.');
    initRevealObserver();
  } catch (error) {
    statContainer.innerHTML = createEmptyState('Summary yuklanmadi', error.message);
    featuredContainer.innerHTML = createEmptyState("To'yxonalar yuklanmadi", error.message);
  }
}

async function initHallsPage() {
  const results = document.getElementById('hallResults');
  const meta = document.getElementById('hallResultsMeta');
  const searchInput = document.getElementById('searchInput');
  const districtFilter = document.getElementById('districtFilter');
  const capacityFilter = document.getElementById('capacityFilter');
  const clearButton = document.getElementById('clearFilters');

  try {
    const data = await apiRequest('/public/halls');
    state.halls = data.items || [];

    const districts = [...new Set(state.halls.map((hall) => hall.district).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b)
    );
    districtFilter.innerHTML += districts
      .map((district) => `<option value="${escapeHtml(district)}">${escapeHtml(district)}</option>`)
      .join('');

    const applyFilters = () => {
      const q = searchInput.value.trim().toLowerCase();
      const district = districtFilter.value;
      const minCapacity = Number(capacityFilter.value) || 0;

      const filtered = state.halls.filter((hall) => {
        const matchesSearch =
          !q ||
          [hall.name, hall.location, hall.district, hall.description]
            .join(' ')
            .toLowerCase()
            .includes(q);

        const matchesDistrict = !district || hall.district === district;
        const matchesCapacity = !minCapacity || (hall.capacity || 0) >= minCapacity;

        return matchesSearch && matchesDistrict && matchesCapacity;
      });

      meta.innerHTML = `<strong>${filtered.length}</strong> ta to'yxona topildi`;
      results.innerHTML = filtered.length
        ? filtered.map(hallCardHtml).join('')
        : createEmptyState('Natija topilmadi', "Filtrlarni o'zgartirib yana urinib ko'ring.");
      initRevealObserver();
    };

    searchInput.addEventListener('input', applyFilters);
    districtFilter.addEventListener('change', applyFilters);
    capacityFilter.addEventListener('input', applyFilters);
    clearButton.addEventListener('click', () => {
      searchInput.value = '';
      districtFilter.value = '';
      capacityFilter.value = '';
      applyFilters();
    });

    applyFilters();
  } catch (error) {
    meta.innerHTML = '';
    results.innerHTML = createEmptyState("To'yxonalar yuklanmadi", error.message);
  }
}

async function initHallPage() {
  const hallId = new URLSearchParams(window.location.search).get('id');
  const detail = document.getElementById('hallDetail');

  if (!hallId) {
    detail.innerHTML = createEmptyState("To'yxona tanlanmagan", 'Katalogdan biror profilni ochib ko‘ring.');
    return;
  }

  try {
    const data = await apiRequest(`/public/halls/${hallId}`);
    renderHallDetail(data);
  } catch (error) {
    detail.innerHTML = createEmptyState("To'yxona profili yuklanmadi", error.message);
  }
}

function renderHallDetail(data) {
  const detail = document.getElementById('hallDetail');
  const { hall, posts, availability } = data;

  detail.innerHTML = `
    <div class="detail-grid">
      <section class="panel hall-hero-panel reveal">
        ${hallMediaHtml(hall, 'hall-media hero-media')}
        <div class="hall-hero-content">
          <div class="card-topline">
            <span class="tag">${escapeHtml(hall.district || 'Premium hall')}</span>
            <span class="price-pill">${formatCurrency(hall.priceFrom)}</span>
          </div>
          <h1>${escapeHtml(hall.name)}</h1>
          <p>${escapeHtml(hall.tagline || hall.description || 'Premium marosimlar uchun tayyorlangan to‘yxona profili.')}</p>
          <div class="detail-list">
            <span>Joylashuv: ${escapeHtml(hall.location)}</span>
            <span>Sig'im: ${escapeHtml(String(hall.capacity || 0))} mehmon</span>
            <span>Telefon: ${escapeHtml(hall.phone || hall.owner?.phone || 'Ko‘rsatilmagan')}</span>
          </div>
          <div class="chip-row">
            ${(hall.amenities || []).map((item) => `<span class="mini-chip">${escapeHtml(item)}</span>`).join('')}
          </div>
        </div>
      </section>

      <aside id="booking" class="panel booking-panel reveal">
        <div class="section-heading compact">
          <span class="eyebrow">Bron arizasi</span>
          <h2>Bo'sh slotni tanlang</h2>
        </div>
        <div id="selectedSlotSummary" class="selection-box">
          Avval kalendardan kun va slot tanlang.
        </div>
        <div id="availabilityGrid" class="availability-grid"></div>
        <form id="bookingForm" class="stack-form">
          <label class="field">
            <span>Ism</span>
            <input id="bookingApplicantName" type="text" required placeholder="Ismingiz">
          </label>
          <div class="dual-grid">
            <label class="field">
              <span>Telefon</span>
              <input id="bookingPhone" type="text" required placeholder="+998 90 123 45 67">
            </label>
            <label class="field">
              <span>Mehmonlar soni</span>
              <input id="bookingGuestCount" type="number" min="1" required placeholder="250">
            </label>
          </div>
          <div class="dual-grid">
            <label class="field">
              <span>Kuyov ismi</span>
              <input id="bookingGroomName" type="text" placeholder="Ixtiyoriy">
            </label>
            <label class="field">
              <span>Kelin ismi</span>
              <input id="bookingBrideName" type="text" placeholder="Ixtiyoriy">
            </label>
          </div>
          <label class="field">
            <span>Marosim turi</span>
            <input id="bookingEventType" type="text" value="To'y marosimi">
          </label>
          <label class="field">
            <span>Qo'shimcha izoh</span>
            <textarea id="bookingNote" rows="4" placeholder="Dekor, vaqt, xizmat yoki mehmonlar bo'yicha istaklaringiz"></textarea>
          </label>
          <div id="bookingFeedback" class="form-feedback hidden"></div>
          <button class="btn btn-primary" type="submit">Arizani yuborish</button>
        </form>
      </aside>
    </div>

    <div class="detail-secondary">
      <section class="panel reveal">
        <div class="section-heading compact">
          <span class="eyebrow">Batafsil</span>
          <h2>To'yxona haqida</h2>
        </div>
        <p>${escapeHtml(hall.description || 'Batafsil ta’rif hali kiritilmagan.')}</p>
        <div class="detail-list">
          ${hall.address ? `<span>Manzil: ${escapeHtml(hall.address)}</span>` : ''}
          ${hall.telegram ? `<span>Telegram: ${escapeHtml(hall.telegram)}</span>` : ''}
          ${hall.owner?.name ? `<span>Owner: ${escapeHtml(hall.owner.name)}</span>` : ''}
        </div>
        <div class="gallery-grid">
          ${hall.gallery && hall.gallery.length
            ? hall.gallery.map((image) => `<img src="${escapeHtml(image)}" alt="${escapeHtml(hall.name)}">`).join('')
            : '<div class="media-fallback gallery-fallback">Galereya hozircha bo‘sh</div>'}
        </div>
      </section>

      <section class="panel reveal">
        <div class="section-heading compact">
          <span class="eyebrow">Owner postlari</span>
          <h2>Yangiliklar va aksiyalar</h2>
        </div>
        <div class="card-list">
          ${posts.length
            ? posts
                .map(
                  (post) => `
                    <article class="list-card">
                      <div class="list-card-top">
                        <div>
                          <h3>${escapeHtml(post.title)}</h3>
                          <p>${escapeHtml(formatDateTime(post.createdAt))}</p>
                        </div>
                      </div>
                      ${post.imageUrl ? `<img class="embedded-media" src="${escapeHtml(post.imageUrl)}" alt="${escapeHtml(post.title)}">` : ''}
                      ${post.excerpt ? `<p>${escapeHtml(post.excerpt)}</p>` : ''}
                      ${post.content ? `<p class="muted-text">${escapeHtml(post.content)}</p>` : ''}
                    </article>
                  `
                )
                .join('')
            : createEmptyState('Postlar yo‘q', 'Owner hozircha bu profilga yangilik joylamagan.')}
        </div>
      </section>
    </div>
  `;

  renderAvailability(availability);
  initRevealObserver();

  const form = document.getElementById('bookingForm');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setFeedback('bookingFeedback', '');

    if (!state.selectedSlot) {
      setFeedback('bookingFeedback', "Avval bo'sh slotni tanlang.", 'error');
      return;
    }

    const payload = {
      hallId: hall.id,
      applicantName: document.getElementById('bookingApplicantName').value.trim(),
      phone: document.getElementById('bookingPhone').value.trim(),
      guestCount: Number(document.getElementById('bookingGuestCount').value),
      groomName: document.getElementById('bookingGroomName').value.trim(),
      brideName: document.getElementById('bookingBrideName').value.trim(),
      eventType: document.getElementById('bookingEventType').value.trim(),
      note: document.getElementById('bookingNote').value.trim(),
      eventDate: state.selectedSlot.date,
      slotKey: state.selectedSlot.slotKey,
    };

    try {
      await apiRequest('/public/booking-requests', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      notify('Arizangiz yuborildi. Owner javobi kutilmoqda.');
      form.reset();
      setFeedback('bookingFeedback', "Ariza yuborildi. Owner tasdig'idan keyin slot band bo'ladi.", 'success');

      const freshAvailability = await apiRequest(`/public/halls/${encodeURIComponent(hall.id)}/availability?days=10`);
      renderAvailability(freshAvailability.availability);
    } catch (error) {
      setFeedback('bookingFeedback', error.message, 'error');
    }
  });
}

function renderAvailability(availability) {
  const grid = document.getElementById('availabilityGrid');
  const summary = document.getElementById('selectedSlotSummary');

  grid.innerHTML = availability
    .map(
      (day) => `
        <article class="day-card">
          <div class="day-card-head">
            <strong>${escapeHtml(formatDate(day.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</strong>
            <span>${escapeHtml(day.date)}</span>
          </div>
          <div class="slot-column">
            ${day.slots
              .map(
                (slot) => `
                  <button
                    class="slot-option ${slot.status === 'booked' ? 'is-booked' : 'is-available'}"
                    type="button"
                    data-date="${escapeHtml(day.date)}"
                    data-slot="${escapeHtml(slot.key)}"
                    ${slot.status === 'booked' ? 'disabled' : ''}
                  >
                    <strong>${escapeHtml(slot.label)}</strong>
                    <span>${slot.status === 'booked' ? 'Band' : slot.pendingCount ? `${slot.pendingCount} ta ariza` : 'Bo‘sh'}</span>
                  </button>
                `
              )
              .join('')}
          </div>
        </article>
      `
    )
    .join('');

  const firstAvailable = availability
    .flatMap((day) => day.slots.map((slot) => ({ ...slot, date: day.date })))
    .find((slot) => slot.status === 'available');

  state.selectedSlot = firstAvailable
    ? {
        date: firstAvailable.date,
        slotKey: firstAvailable.key,
        label: firstAvailable.label,
      }
    : null;

  updateSelectedSlotSummary(summary);

  grid.querySelectorAll('.slot-option').forEach((button) => {
    if (
      state.selectedSlot &&
      button.dataset.date === state.selectedSlot.date &&
      button.dataset.slot === state.selectedSlot.slotKey
    ) {
      button.classList.add('selected');
    }

    button.addEventListener('click', () => {
      grid.querySelectorAll('.slot-option').forEach((item) => item.classList.remove('selected'));
      button.classList.add('selected');

      const slot = SLOT_LOOKUP[button.dataset.slot];
      state.selectedSlot = {
        date: button.dataset.date,
        slotKey: button.dataset.slot,
        label: slot?.label || button.dataset.slot,
      };
      updateSelectedSlotSummary(summary);
    });
  });
}

function updateSelectedSlotSummary(summaryElement) {
  if (!summaryElement) {
    return;
  }

  if (!state.selectedSlot) {
    summaryElement.textContent = "Mos bo'sh slot topilmadi yoki barchasi band.";
    return;
  }

  summaryElement.innerHTML = `
    <strong>Tanlangan slot:</strong>
    ${escapeHtml(formatDate(state.selectedSlot.date))} · ${escapeHtml(state.selectedSlot.label)}
  `;
}

async function initLoginPage() {
  if (state.user && state.token) {
    window.location.href = getDashboardPath();
    return;
  }

  const form = document.getElementById('loginForm');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setFeedback('loginError', '');

    const payload = {
      email: document.getElementById('email').value.trim(),
      password: document.getElementById('password').value,
    };

    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      persistSession(data.token, data.user);
      notify("Kirish muvaffaqiyatli bajarildi.");
      window.location.href = data.user.role === 'admin' ? 'admin.html' : 'dashboard.html';
    } catch (error) {
      setFeedback('loginError', error.message, 'error');
    }
  });
}

async function initDashboardPage() {
  if (!ensureRole('owner')) {
    return;
  }

  const bookingsContainer = document.getElementById('ownerBookings');
  const postsContainer = document.getElementById('ownerPosts');
  const metricsContainer = document.getElementById('ownerMetrics');
  const bookingFilter = document.getElementById('bookingStatusFilter');
  let ownerPosts = [];

  async function loadDashboardData() {
    try {
      const [overview, hallResponse, postsResponse, bookingsResponse] = await Promise.all([
        apiRequest('/owner/overview'),
        apiRequest('/owner/hall'),
        apiRequest('/owner/posts'),
        apiRequest(`/owner/bookings${bookingFilter.value ? `?status=${encodeURIComponent(bookingFilter.value)}` : ''}`),
      ]);

      ownerPosts = postsResponse.items || [];

      metricsContainer.innerHTML = [
        { label: 'Pending arizalar', value: overview.metrics.pendingRequests },
        { label: 'Tasdiqlangan bronlar', value: overview.metrics.confirmedRequests },
        { label: 'Jami arizalar', value: overview.metrics.totalRequests },
        { label: 'Profil holati', value: overview.metrics.isPublished ? 'Public' : 'Draft' },
      ]
        .map(
          (item) => `
            <article class="metric-card">
              <span>${escapeHtml(item.label)}</span>
              <strong>${escapeHtml(String(item.value))}</strong>
            </article>
          `
        )
        .join('');

      fillHallForm(hallResponse.hall);

      bookingsContainer.innerHTML = bookingsResponse.items.length
        ? bookingsResponse.items.map((booking) => bookingCardHtml(booking)).join('')
        : createEmptyState('Arizalar yo‘q', 'Hozircha bu owner uchun booking arizalari kelmagan.');

      postsContainer.innerHTML = ownerPosts.length
        ? ownerPosts.map(postCardHtml).join('')
        : createEmptyState('Postlar yo‘q', 'Public profilda ko‘rsatish uchun yangilik yoki aksiya postini joylang.');
    } catch (error) {
      metricsContainer.innerHTML = createEmptyState('Dashboard yuklanmadi', error.message);
      bookingsContainer.innerHTML = '';
      postsContainer.innerHTML = '';
    }
  }

  function fillHallForm(hall) {
    document.getElementById('hallName').value = hall?.name || '';
    document.getElementById('hallTagline').value = hall?.tagline || '';
    document.getElementById('hallLocation').value = hall?.location || '';
    document.getElementById('hallDistrict').value = hall?.district || '';
    document.getElementById('hallAddress').value = hall?.address || '';
    document.getElementById('hallPriceFrom').value = hall?.priceFrom || '';
    document.getElementById('hallCapacity').value = hall?.capacity || '';
    document.getElementById('hallPhone').value = hall?.phone || '';
    document.getElementById('hallTelegram').value = hall?.telegram || '';
    document.getElementById('hallCoverImage').value = hall?.coverImage || '';
    document.getElementById('hallGallery').value = (hall?.gallery || []).join(', ');
    document.getElementById('hallAmenities').value = (hall?.amenities || []).join(', ');
    document.getElementById('hallDescription').value = hall?.description || '';
    document.getElementById('hallPublished').checked = Boolean(hall?.isPublished);
  }

  document.getElementById('hallForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFeedback('hallFeedback', '');

    const payload = {
      name: document.getElementById('hallName').value.trim(),
      tagline: document.getElementById('hallTagline').value.trim(),
      location: document.getElementById('hallLocation').value.trim(),
      district: document.getElementById('hallDistrict').value.trim(),
      address: document.getElementById('hallAddress').value.trim(),
      priceFrom: Number(document.getElementById('hallPriceFrom').value || 0),
      capacity: Number(document.getElementById('hallCapacity').value || 0),
      phone: document.getElementById('hallPhone').value.trim(),
      telegram: document.getElementById('hallTelegram').value.trim(),
      coverImage: document.getElementById('hallCoverImage').value.trim(),
      gallery: document.getElementById('hallGallery').value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      amenities: document.getElementById('hallAmenities').value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      description: document.getElementById('hallDescription').value.trim(),
      isPublished: document.getElementById('hallPublished').checked,
    };

    try {
      await apiRequest('/owner/hall', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setFeedback('hallFeedback', "To'yxona profili saqlandi.", 'success');
      notify("To'yxona profili yangilandi.");
      await loadDashboardData();
    } catch (error) {
      setFeedback('hallFeedback', error.message, 'error');
    }
  });

  document.getElementById('postForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFeedback('postFeedback', '');

    const postId = document.getElementById('postId').value;
    const payload = {
      title: document.getElementById('postTitle').value.trim(),
      excerpt: document.getElementById('postExcerpt').value.trim(),
      content: document.getElementById('postContent').value.trim(),
      imageUrl: document.getElementById('postImageUrl').value.trim(),
    };

    try {
      await apiRequest(postId ? `/owner/posts/${postId}` : '/owner/posts', {
        method: postId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      setFeedback('postFeedback', postId ? 'Post yangilandi.' : 'Post joylandi.', 'success');
      resetPostForm();
      await loadDashboardData();
    } catch (error) {
      setFeedback('postFeedback', error.message, 'error');
    }
  });

  document.getElementById('postReset').addEventListener('click', () => {
    resetPostForm();
  });

  postsContainer.addEventListener('click', async (event) => {
    const editId = event.target.getAttribute('data-edit-post');
    const deleteId = event.target.getAttribute('data-delete-post');

    if (editId) {
      const targetPost = ownerPosts.find((post) => post.id === editId);
      if (!targetPost) {
        return;
      }

      document.getElementById('postId').value = targetPost.id;
      document.getElementById('postTitle').value = targetPost.title || '';
      document.getElementById('postExcerpt').value = targetPost.excerpt || '';
      document.getElementById('postContent').value = targetPost.content || '';
      document.getElementById('postImageUrl').value = targetPost.imageUrl || '';
      window.scrollTo({ top: document.getElementById('postForm').offsetTop - 80, behavior: 'smooth' });
    }

    if (deleteId) {
      const confirmed = window.confirm("Postni o'chirmoqchimisiz?");
      if (!confirmed) {
        return;
      }

      try {
        await apiRequest(`/owner/posts/${deleteId}`, { method: 'DELETE' });
        notify("Post o'chirildi.");
        await loadDashboardData();
      } catch (error) {
        notify(error.message, 'error');
      }
    }
  });

  bookingsContainer.addEventListener('click', async (event) => {
    const action = event.target.getAttribute('data-action');
    const bookingId = event.target.getAttribute('data-id');

    if (!action || !bookingId) {
      return;
    }

    const responseNote = window.prompt('Owner izohini kiriting (ixtiyoriy):', '') ?? '';
    try {
      await apiRequest(`/owner/bookings/${bookingId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: action, responseNote }),
      });
      notify('Ariza statusi yangilandi.');
      await loadDashboardData();
    } catch (error) {
      notify(error.message, 'error');
    }
  });

  bookingFilter.addEventListener('change', loadDashboardData);

  function resetPostForm() {
    document.getElementById('postId').value = '';
    document.getElementById('postTitle').value = '';
    document.getElementById('postExcerpt').value = '';
    document.getElementById('postContent').value = '';
    document.getElementById('postImageUrl').value = '';
    setFeedback('postFeedback', '');
  }

  await loadDashboardData();
}

async function initAdminPage() {
  if (!ensureRole('admin')) {
    return;
  }

  const statsContainer = document.getElementById('adminStats');
  const ownersContainer = document.getElementById('adminOwners');
  const pendingContainer = document.getElementById('adminPendingBookings');
  const recentContainer = document.getElementById('adminRecentBookings');
  const credentialsBox = document.getElementById('ownerCredentials');

  async function loadAdminData() {
    try {
      const data = await apiRequest('/admin/dashboard');

      statsContainer.innerHTML = [
        { label: 'Ownerlar', value: data.stats.ownersCount },
        { label: 'Public to‘yxonalar', value: data.stats.publishedHallsCount },
        { label: 'Pending arizalar', value: data.stats.pendingRequests },
        { label: 'Tasdiqlangan bronlar', value: data.stats.confirmedBookings },
      ]
        .map(
          (item) => `
            <article class="metric-card">
              <span>${escapeHtml(item.label)}</span>
              <strong>${escapeHtml(String(item.value))}</strong>
            </article>
          `
        )
        .join('');

      ownersContainer.innerHTML = data.owners.length
        ? data.owners
            .map(
              (owner) => `
                <article class="list-card">
                  <div class="list-card-top">
                    <div>
                      <h3>${escapeHtml(owner.name)}</h3>
                      <p>${escapeHtml(owner.email)}</p>
                    </div>
                    <button class="btn btn-secondary btn-small" data-reset-owner="${owner.id}">Parolni yangilash</button>
                  </div>
                  <div class="detail-list">
                    <span>Telefon: ${escapeHtml(owner.phone || "Ko'rsatilmagan")}</span>
                    <span>Holat: ${owner.hall?.isPublished ? 'Public profil tayyor' : owner.hall ? 'Draft profil' : 'Profil boshlanmagan'}</span>
                  </div>
                  ${
                    owner.hall
                      ? `<p class="muted-text">${escapeHtml(owner.hall.name)} · ${escapeHtml(owner.hall.location || '')}</p>`
                      : `<p class="muted-text">Owner hali to'yxona profilini yaratmagan.</p>`
                  }
                </article>
              `
            )
            .join('')
        : createEmptyState('Ownerlar yo‘q', 'Yangi owner qo‘shish formasidan birinchi akkauntni yarating.');

      pendingContainer.innerHTML = data.pendingBookings.length
        ? data.pendingBookings.map((booking) => bookingCardHtml(booking, 'admin')).join('')
        : createEmptyState('Pending arizalar yo‘q', 'Hozircha admin nazoratiga tushgan pending arizalar mavjud emas.');

      recentContainer.innerHTML = data.recentBookings.length
        ? data.recentBookings.map((booking) => bookingCardHtml(booking, 'admin')).join('')
        : createEmptyState('Bookinglar yo‘q', 'Platformada hozircha bookinglar yo‘q.');
    } catch (error) {
      statsContainer.innerHTML = createEmptyState('Admin panel yuklanmadi', error.message);
      ownersContainer.innerHTML = '';
      pendingContainer.innerHTML = '';
      recentContainer.innerHTML = '';
    }
  }

  document.getElementById('ownerCreateForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFeedback('ownerCreateFeedback', '');

    const payload = {
      name: document.getElementById('ownerName').value.trim(),
      email: document.getElementById('ownerEmail').value.trim(),
      phone: document.getElementById('ownerPhone').value.trim(),
      password: document.getElementById('ownerPassword').value.trim(),
    };

    try {
      const result = await apiRequest('/admin/owners', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      credentialsBox.classList.remove('hidden');
      credentialsBox.innerHTML = `
        <strong>Yangi credential</strong>
        <p>Email: ${escapeHtml(result.credentials.email)}</p>
        <p>Parol: ${escapeHtml(result.credentials.password)}</p>
      `;
      notify('Owner akkaunti yaratildi.');
      event.target.reset();
      await loadAdminData();
    } catch (error) {
      setFeedback('ownerCreateFeedback', error.message, 'error');
    }
  });

  ownersContainer.addEventListener('click', async (event) => {
    const ownerId = event.target.getAttribute('data-reset-owner');
    if (!ownerId) {
      return;
    }

    const input = window.prompt("Yangi parol kiriting yoki bo'sh qoldirsangiz avtomatik yaratiladi:", '');
    if (input === null) {
      return;
    }

    try {
      const result = await apiRequest(`/admin/owners/${ownerId}/reset-password`, {
        method: 'PUT',
        body: JSON.stringify({ password: input }),
      });
      credentialsBox.classList.remove('hidden');
      credentialsBox.innerHTML = `
        <strong>Yangilangan credential</strong>
        <p>Email: ${escapeHtml(result.credentials.email)}</p>
        <p>Parol: ${escapeHtml(result.credentials.password)}</p>
      `;
      notify('Owner paroli yangilandi.');
    } catch (error) {
      notify(error.message, 'error');
    }
  });

  async function handleAdminBookingAction(event) {
    const action = event.target.getAttribute('data-action');
    const bookingId = event.target.getAttribute('data-id');

    if (!action || !bookingId) {
      return;
    }

    const responseNote = window.prompt('Admin izohi (ixtiyoriy):', '') ?? '';
    try {
      await apiRequest(`/admin/bookings/${bookingId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: action, responseNote }),
      });
      notify('Booking statusi yangilandi.');
      await loadAdminData();
    } catch (error) {
      notify(error.message, 'error');
    }
  }

  pendingContainer.addEventListener('click', handleAdminBookingAction);
  recentContainer.addEventListener('click', handleAdminBookingAction);

  await loadAdminData();
}

async function initProfilePage() {
  if (!ensureRole()) {
    return;
  }

  const form = document.getElementById('profileForm');
  const backLink = form.querySelector('a.btn-secondary');
  if (backLink && state.user?.role === 'admin') {
    backLink.href = 'admin.html';
    backLink.textContent = 'Admin panelga qaytish';
  }

  try {
    const profile = await apiRequest('/users/profile');
    document.getElementById('profileName').value = profile.name || '';
    document.getElementById('profileEmail').value = profile.email || '';
    document.getElementById('profilePhone').value = profile.phone || '';
    document.getElementById('profileAvatarUrl').value = profile.avatarUrl || '';
    document.getElementById('profileBio').value = profile.bio || '';
  } catch (error) {
    setFeedback('profileFeedback', error.message, 'error');
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setFeedback('profileFeedback', '');

    const payload = {
      name: document.getElementById('profileName').value.trim(),
      phone: document.getElementById('profilePhone').value.trim(),
      avatarUrl: document.getElementById('profileAvatarUrl').value.trim(),
      bio: document.getElementById('profileBio').value.trim(),
    };

    try {
      const updatedUser = await apiRequest('/users/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      persistSession(state.token, updatedUser);
      renderHeader();
      setFeedback('profileFeedback', 'Profil saqlandi.', 'success');
      notify('Profil maʼlumotlari yangilandi.');
    } catch (error) {
      setFeedback('profileFeedback', error.message, 'error');
    }
  });
}
