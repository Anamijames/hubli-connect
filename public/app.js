// Global state
let currentUser = null;
let technicians = [];
let services = [];

// Payment gating state (client-side demo)
// Use sessionStorage so unlock only lasts for the current browser session/tab
// Clean up any old localStorage key from previous versions
try { if (localStorage.getItem('detailsUnlockAt')) localStorage.removeItem('detailsUnlockAt'); } catch {}
let unlockedTechs = {};
try {
  const raw = sessionStorage.getItem('unlockedTechs');
  unlockedTechs = raw ? JSON.parse(raw) : {};
  if (typeof unlockedTechs !== 'object' || unlockedTechs === null) unlockedTechs = {};
} catch { unlockedTechs = {}; }
let lastOpenedTechnicianId = null; // track currently opened detail modal

// DOM elements
const elements = {
  // Navigation
  loginBtn: document.getElementById('loginBtn'),
  userMenu: document.getElementById('userMenu'),
  userName: document.getElementById('userName'),
  adminPanelBtn: document.getElementById('adminPanelBtn'),
  requestTechnicianBtn: document.getElementById('requestTechnicianBtn'),
  logoutBtn: document.getElementById('logoutBtn'),

  // Sections
  sections: document.querySelectorAll('.section'),
  navLinks: document.querySelectorAll('.nav-link'),

  // Search and filters
  serviceFilter: document.getElementById('serviceFilter'),
  searchBtn: document.getElementById('searchBtn'),

  // Technicians display
  techniciansGrid: document.getElementById('techniciansGrid'),
  loading: document.getElementById('loading'),
  emptyState: document.getElementById('emptyState'),

  // Stats
  totalTechnicians: document.getElementById('totalTechnicians'),
  totalServices: document.getElementById('totalServices'),

  // Modals
  loginModal: document.getElementById('loginModal'),
  signupModal: document.getElementById('signupModal'),
  verificationModal: document.getElementById('verificationModal'),
  forgotPasswordModal: document.getElementById('forgotPasswordModal'),
  resetPasswordModal: document.getElementById('resetPasswordModal'),
  technicianModal: document.getElementById('technicianModal'),
  requestModal: document.getElementById('requestModal'),
  adminModal: document.getElementById('adminModal'),
  addTechnicianModal: document.getElementById('addTechnicianModal'),

  // Forms
  loginForm: document.getElementById('loginForm'),
  signupForm: document.getElementById('signupForm'),
  manualVerificationForm: document.getElementById('manualVerificationForm'),
  forgotPasswordForm: document.getElementById('forgotPasswordForm'),
  resetPasswordForm: document.getElementById('resetPasswordForm'),
  requestForm: document.getElementById('requestForm'),
  addTechnicianForm: document.getElementById('addTechnicianForm'),
};

// Utility functions
const isAdmin = () => currentUser && currentUser.role === 'admin';
const isLoggedIn = () => !!currentUser;
const canShowDetailsFor = (id) => {
  if (isAdmin()) return true;
  const unlockAt = unlockedTechs?.[id];
  return typeof unlockAt === 'number' && Date.now() >= unlockAt;
};
const persistUnlocked = () => {
  try { sessionStorage.setItem('unlockedTechs', JSON.stringify(unlockedTechs)); } catch {}
};

// Generate placeholder image URL based on service or generic
const getServicePlaceholder = (service = '') => {
  const s = (service || '').toLowerCase();
  if (s.includes('plumb')) return 'https://via.placeholder.com/96?text=Plumber';
  if (s.includes('electric')) return 'https://via.placeholder.com/96?text=Electrician';
  if (s.includes('ac') || s.includes('air')) return 'https://via.placeholder.com/96?text=AC';
  if (s.includes('carp')) return 'https://via.placeholder.com/96?text=Carpenter';
  if (s.includes('paint')) return 'https://via.placeholder.com/96?text=Painter';
  return 'https://via.placeholder.com/96?text=Tech';
};

const getTechImage = (t) => t?.image_url || getServicePlaceholder(t?.service);

const maskPhone = (phone = '') => {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '********';
  return `${phone.slice(0, Math.max(0, phone.length - 4)).replace(/\d/g, '*')}${phone.slice(-4)}`;
};

const maskEmail = (email = '') => {
  if (!email || !email.includes('@')) return '********';
  const [user, domain] = email.split('@');
  const visible = user.slice(0, Math.min(2, user.length));
  return `${visible}${'*'.repeat(Math.max(3, user.length - visible.length))}@${domain.replace(/[^.]/g, '*')}`;
};

const maskAddress = (address = '') => address ? `${address.split(',')[0]} , ********` : '';

const startRazorpayFlow = (techId) => {
  // Open a dummy Razorpay page in a popup and start a 15-second timer for this technician
  window.open('https://razorpay.com/demo/', 'razorpay_demo', 'width=600,height=700');
  const unlockAt = Date.now() + 15 * 1000; // 15 seconds
  unlockedTechs[techId] = unlockAt;
  persistUnlocked();
  showToast('Payment page opened. Details will unlock in 15 seconds.');

  // Schedule UI refresh after unlock
  const ms = unlockAt - Date.now();
  if (ms > 0) {
    setTimeout(() => {
      // Re-render list
      if (Array.isArray(technicians) && technicians.length) {
        displayTechnicians(technicians);
      }
      // Re-render modal only if this tech is open
      if (lastOpenedTechnicianId && String(lastOpenedTechnicianId) === String(techId)) {
        showTechnicianDetails(lastOpenedTechnicianId, { force: true });
      }
      showToast('Access unlocked. Technician details are now visible.');
    }, ms + 250); // small buffer
  }
};

const showLoading = (show = true) => {
  elements.loading.style.display = show ? 'block' : 'none';
  elements.techniciansGrid.style.display = show ? 'none' : 'grid';
};

const showEmptyState = (show = true) => {
  elements.emptyState.style.display = show ? 'block' : 'none';
  elements.techniciansGrid.style.display = show ? 'none' : 'grid';
};

const showModal = (modal) => {
  modal.classList.add('active');
};

const hideModal = (modal) => {
  modal.classList.remove('active');
};

const showToast = (message, type = 'success') => {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;

  Object.assign(toast.style, {
    position: 'fixed',
    top: '20px',
    right: '20px',
    padding: '1rem 1.5rem',
    borderRadius: '8px',
    color: 'white',
    fontSize: '0.875rem',
    fontWeight: '500',
    zIndex: '9999',
    background: type === 'error' ? '#ef4444' : '#10b981',
  });

  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
};

// API functions
const api = {
  async login(username, password) {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    return response.json();
  },

  async logout() {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    return response.json();
  },

  async getCurrentUser() {
    try {
      const response = await fetch('/api/auth/me');
      if (response.ok) return response.json();
      return null;
    } catch {
      return null;
    }
  },

  async register(userData) {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userData),
    });
    return response.json();
  },

  async verifyEmail(token) {
    const response = await fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    return response.json();
  },

  async requestPasswordReset(email) {
    const response = await fetch('/api/auth/request-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    return response.json();
  },

  async resetPassword(token, password, confirmPassword) {
    const response = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password, confirmPassword }),
    });
    return response.json();
  },

  async getTechnicians(service = '') {
    const url = service ? `/api/technicians?service=${encodeURIComponent(service)}` : '/api/technicians';
    const response = await fetch(url);
    return response.json();
  },

  async getTechnician(id) {
    const response = await fetch(`/api/technicians/${id}`);
    return response.json();
  },

  async getServices() {
    const response = await fetch('/api/services');
    return response.json();
  },

  async submitTechnicianRequest(data) {
    const response = await fetch('/api/requests/technician', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  },

  async addTechnician(data) {
    const response = await fetch('/api/technicians', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  },

  async getAdminRequests() {
    const response = await fetch('/api/admin/requests');
    return response.json();
  },

  async updateRequest(id, status, notes = '') {
    const response = await fetch(`/api/admin/requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, admin_notes: notes }),
    });
    return response.json();
  },
};

// Authentication
const updateAuthUI = (user) => {
  if (user) {
    elements.loginBtn.style.display = 'none';
    elements.userMenu.style.display = 'flex';
    elements.userName.textContent = user.username;
    elements.adminPanelBtn.style.display = user.role === 'admin' ? 'block' : 'none';
  } else {
    elements.loginBtn.style.display = 'flex';
    elements.userMenu.style.display = 'none';
  }
  // Re-render list to reflect gating
  if (Array.isArray(technicians) && technicians.length) {
    displayTechnicians(technicians);
  }
};

const handleLogin = async (e) => {
  e.preventDefault();
  const formData = new FormData(e.target);
  const username = formData.get('username');
  const password = formData.get('password');

  const result = await api.login(username, password);
  if (result?.error) {
    if (result.needsVerification) {
      showToast('Please verify your email first', 'error');
      return;
    }
    return showToast(result.error, 'error');
  }

  currentUser = result.user;
  updateAuthUI(currentUser);
  hideModal(elements.loginModal);
  showToast('Login successful!');
  e.target.reset();
};

const handleSignup = async (e) => {
  e.preventDefault();
  const formData = new FormData(e.target);
  const userData = {
    username: formData.get('username'),
    email: formData.get('email'),
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  };

  const result = await api.register(userData);
  if (result?.error) return showToast(result.error, 'error');

  hideModal(elements.signupModal);
  e.target.reset();
  
  // Show verification modal
  document.getElementById('pendingEmail').textContent = userData.email;
  if (result.verificationToken) {
    // Email not configured, show manual verification
    document.getElementById('verificationPending').style.display = 'none';
    document.getElementById('verificationManual').style.display = 'block';
    document.getElementById('verificationToken').textContent = result.verificationToken;
  } else {
    // Email sent
    document.getElementById('verificationPending').style.display = 'block';
    document.getElementById('verificationManual').style.display = 'none';
  }
  showModal(elements.verificationModal);
  showToast('Registration successful! Please verify your email.');
};

const handleEmailVerification = async (e) => {
  e.preventDefault();
  const formData = new FormData(e.target);
  const token = formData.get('token');

  const result = await api.verifyEmail(token);
  if (result?.error) return showToast(result.error, 'error');

  hideModal(elements.verificationModal);
  showToast('Email verified successfully! You can now login.');
  showModal(elements.loginModal);
  e.target.reset();
};

const handleForgotPassword = async (e) => {
  e.preventDefault();
  const formData = new FormData(e.target);
  const email = formData.get('email');

  const result = await api.requestPasswordReset(email);
  if (result?.error) return showToast(result.error, 'error');

  hideModal(elements.forgotPasswordModal);
  showToast('If the email exists, a reset link has been sent.');
  e.target.reset();
};

const handleResetPassword = async (e) => {
  e.preventDefault();
  const formData = new FormData(e.target);
  const token = formData.get('token');
  const password = formData.get('password');
  const confirmPassword = formData.get('confirmPassword');

  const result = await api.resetPassword(token, password, confirmPassword);
  if (result?.error) return showToast(result.error, 'error');

  hideModal(elements.resetPasswordModal);
  showToast('Password reset successfully! You can now login.');
  showModal(elements.loginModal);
  e.target.reset();
};

const handleLogout = async () => {
  await api.logout();
  currentUser = null;
  // Reset pay-to-see gating on logout
  try { sessionStorage.removeItem('unlockedTechs'); } catch {}
  unlockedTechs = {};
  updateAuthUI(null);
  // Re-render technicians with masked state
  if (Array.isArray(technicians) && technicians.length) displayTechnicians(technicians);
  showToast('Logged out successfully!');
};

// Technicians display
const createStars = (rating = 0, reviewCount = 0) => {
  const stars = [];
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5;
  for (let i = 0; i < 5; i++) {
    if (i < full) stars.push('<i class="fas fa-star star"></i>');
    else if (i === full && half) stars.push('<i class="fas fa-star-half-alt star"></i>');
    else stars.push('<i class="far fa-star star empty"></i>');
  }
  return `<div class="stars">${stars.join('')}</div><span class="rating-text">${Number(rating).toFixed(1)} (${reviewCount})</span>`;
};

const createTechnicianCard = (t) => {
  const unlocked = canShowDetailsFor(t.id);
  const showPhone = unlocked ? t.phone : maskPhone(t.phone);
  const showEmail = unlocked ? t.email : maskEmail(t.email);
  const showAddress = unlocked ? t.address : maskAddress(t.address);
  const canPay = !unlocked && isLoggedIn() && !isAdmin();
  const needsLogin = !unlocked && !isLoggedIn() && !isAdmin();

  return `
  <div class="technician-card" data-id="${t.id}">
    <div class="technician-header">
      <div class="tech-title-wrap">
        <h3 class="technician-name">${t.name}</h3>
        <span class="technician-service">${t.service}</span>
      </div>
      <img src="${getTechImage(t)}" alt="${t.name}" class="tech-avatar" onerror="this.onerror=null;this.src='https://via.placeholder.com/96?text=Tech'">
      <div class="technician-rating">${createStars(t.rating, t.reviews_count)}</div>
    </div>
    <div class="technician-info">
      ${t.phone ? `<div class="info-item"><i class="fas fa-phone"></i><span>${showPhone}</span></div>` : ''}
      ${t.email ? `<div class="info-item"><i class="fas fa-envelope"></i><span>${showEmail}</span></div>` : ''}
      ${t.address ? `<div class="info-item"><i class="fas fa-map-marker-alt"></i><span>${showAddress}</span></div>` : ''}
      ${t.experience_years ? `<div class="info-item"><i class="fas fa-clock"></i><span>${t.experience_years} years experience</span></div>` : ''}
    </div>
    ${t.description ? `<p class=\"technician-description\">${t.description}</p>` : ''}
    ${canPay ? `<div class=\"pay-gate\"><button class=\"form-btn pay-to-see\" data-tech-id=\"${t.id}\"><i class=\"fas fa-lock\"></i> Pay to see full details</button></div>` : ''}
    ${needsLogin ? `<div class=\"pay-gate\"><button class=\"form-btn login-to-unlock\" data-tech-id=\"${t.id}\"><i class=\"fas fa-sign-in-alt\"></i> Login to unlock</button></div>` : ''}
  </div>
`;
};

const displayTechnicians = (list = technicians) => {
  if (!Array.isArray(list) || list.length === 0) {
    showEmptyState(true);
    elements.techniciansGrid.innerHTML = '';
    return;
  }
  showEmptyState(false);
  elements.techniciansGrid.innerHTML = list.map(createTechnicianCard).join('');
  // Click handler (event delegation)
elements.techniciansGrid.addEventListener('click', async (e) => {
    const payBtn = e.target.closest('.pay-to-see');
    if (payBtn) {
      e.stopPropagation();
      if (!isLoggedIn()) {
        showModal(elements.loginModal);
        return;
      }
      if (isAdmin()) return; // admins shouldn't pay
      const techId = payBtn.getAttribute('data-tech-id') || e.target.closest('.technician-card')?.getAttribute('data-id');
      if (techId) startRazorpayFlow(techId);
      return;
    }
    const loginUnlockBtn = e.target.closest('.login-to-unlock');
    if (loginUnlockBtn) {
      e.stopPropagation();
      showModal(elements.loginModal);
      return;
    }
    const card = e.target.closest('.technician-card');
    if (!card) return;
    const id = card.getAttribute('data-id');
    await showTechnicianDetails(id);
  });
};

const loadTechnicians = async (service = '') => {
  showLoading(true);
  try {
    technicians = await api.getTechnicians(service);
    displayTechnicians(technicians);
    updateStats();
  } catch {
    showToast('Failed to load technicians', 'error');
    showEmptyState(true);
  } finally {
    showLoading(false);
  }
};

const showTechnicianDetails = async (id, options = {}) => {
  try {
    lastOpenedTechnicianId = id;
    const t = await api.getTechnician(id);
    const unlocked = canShowDetailsFor(id);
    const contactPhone = unlocked ? t.phone : maskPhone(t.phone);
    const contactEmail = unlocked ? t.email : maskEmail(t.email);
    const contactAddress = unlocked ? t.address : maskAddress(t.address);

    const detailsHTML = `
      <div class="technician-detail">
        <div class="technician-detail-header">
          <div>
            <h2 class="technician-detail-name">${t.name}</h2>
            <span class="technician-detail-service">${t.service}</span>
          </div>
          <img src="${getTechImage(t)}" alt="${t.name}" class="tech-avatar-large" onerror="this.onerror=null;this.src='https://via.placeholder.com/96?text=Tech'">
        </div>
        <div class="technician-detail-info">
          <div class="info-section">
            <h4>Contact Information</h4>
            ${t.phone ? `<p><i class="fas fa-phone"></i> ${contactPhone}</p>` : ''}
            ${t.email ? `<p><i class="fas fa-envelope"></i> ${contactEmail}</p>` : ''}
            ${t.address ? `<p><i class="fas fa-map-marker-alt"></i> ${contactAddress}</p>` : ''}
            ${unlocked && t.phone ? `<a href=\"tel:${t.phone}\" class=\"contact-btn\"><i class=\"fas fa-phone\"></i> Call Now</a>` : ''}
            ${!unlocked && isLoggedIn() && !isAdmin() ? `<div class=\"pay-gate\" style=\"margin-top: 0.75rem;\"><button class=\"form-btn pay-to-see\" onclick=\"window.__startPayGate && window.__startPayGate(${JSON.stringify(id)})\"><i class=\\\"fas fa-lock\\\"></i> Pay to see full details</button><p style=\"font-size: 0.85rem; color: #6b7280; margin-top: 0.5rem;\">Details unlock 15 seconds after payment page opens.</p></div>` : ''}
            ${!unlocked && !isLoggedIn() && !isAdmin() ? `<div class=\"pay-gate\" style=\"margin-top: 0.75rem;\"><button class=\"form-btn login-to-unlock\" onclick=\"window.__showLogin && window.__showLogin()\"><i class=\\\"fas fa-sign-in-alt\\\"></i> Login to unlock</button></div>` : ''}
          </div>
          <div class="info-section">
            <h4>Professional Details</h4>
            <div class="technician-rating">${createStars(t.rating, t.reviews_count)}</div>
            ${t.experience_years ? `<p><i class="fas fa-clock"></i> ${t.experience_years} years experience</p>` : ''}
            ${t.description ? `<p class="technician-description">${t.description}</p>` : ''}
          </div>
        </div>
        ${Array.isArray(t.reviews) && t.reviews.length ? `
          <div class="reviews-section">
            <h4>Recent Reviews</h4>
            <div class="reviews-list">
              ${t.reviews.slice(0, 3).map(r => `
                <div class="review-item">
                  <div class="review-header">
                    <strong>${r.reviewer_name}</strong>
                    <div class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</div>
                  </div>
                  ${r.comment ? `<p>${r.comment}</p>` : ''}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
    document.getElementById('technicianDetails').innerHTML = detailsHTML;
    // expose handler for inline button
    window.__startPayGate = (techId) => startRazorpayFlow(techId);
    window.__showLogin = () => showModal(elements.loginModal);
    if (!options.force) showModal(elements.technicianModal);
  } catch {
    showToast('Failed to load technician details', 'error');
  }
};

// Services and filters
const loadServices = async () => {
  try {
    services = await api.getServices();
    const opts = services.map(s => `<option value="${s}">${s}</option>`).join('');
    elements.serviceFilter.innerHTML = '<option value="">All Services</option>' + opts;
  } catch (e) {
    console.error('Failed to load services:', e);
  }
};

const handleSearch = () => {
  const selectedService = elements.serviceFilter.value;
  loadTechnicians(selectedService);
};

// Stats
const updateStats = () => {
  elements.totalTechnicians.textContent = technicians.length;
  elements.totalServices.textContent = services.length;
};

// Request technician form
const handleTechnicianRequest = async (e) => {
  e.preventDefault();
  const formData = new FormData(e.target);
  const data = {
    requester_email: formData.get('requesterEmail'),
    name: formData.get('technicianName'),
    service: formData.get('technicianService'),
    phone: formData.get('technicianPhone'),
    email: formData.get('technicianEmail'),
    address: formData.get('technicianAddress'),
    rating: formData.get('technicianRating') ? parseFloat(formData.get('technicianRating')) : null,
    description: formData.get('technicianDescription'),
  };
  const result = await api.submitTechnicianRequest(data);
  if (result?.error) return showToast(result.error, 'error');
  showToast('Request submitted successfully!');
  hideModal(elements.requestModal);
  e.target.reset();
};

// Admin functionality
const handleAddTechnician = async (e) => {
  e.preventDefault();
  const formData = new FormData(e.target);
  const data = {
    name: formData.get('name'),
    service: formData.get('service'),
    phone: formData.get('phone'),
    email: formData.get('email'),
    address: formData.get('address'),
    image_url: formData.get('image_url') || null,
    experience_years: formData.get('experience_years') ? parseInt(formData.get('experience_years'), 10) : 0,
    description: formData.get('description'),
  };
  const result = await api.addTechnician(data);
  if (result?.error) return showToast(result.error, 'error');
  showToast('Technician added successfully!');
  hideModal(elements.addTechnicianModal);
  e.target.reset();
  await loadTechnicians();
  if (elements.adminModal.classList.contains('active')) loadAdminData();
};

const loadAdminData = async () => {
  if (!currentUser || currentUser.role !== 'admin') return;
  try {
    const adminTechnicians = await api.getTechnicians();
    const adminTechniciansList = document.getElementById('adminTechniciansList');
    adminTechniciansList.innerHTML = `
      <div class="admin-list">
        ${adminTechnicians.map(tech => `
          <div class="admin-item">
            <div style="display:flex; gap:12px; align-items:center;">
              ${tech.image_url ? `<img src="${tech.image_url}" alt="${tech.name}" style="width:56px;height:56px;border-radius:8px;object-fit:cover;" onerror="this.style.display='none'">` : ''}
              <div>
                <h4 style="margin:0;">${tech.name}</h4>
                <p style="margin:2px 0 0 0;"><strong>Service:</strong> ${tech.service}</p>
              </div>
            </div>
            <p><strong>Phone:</strong> ${tech.phone || 'N/A'}</p>
            <p><strong>Rating:</strong> ${tech.rating}/5 (${tech.reviews_count} reviews)</p>
            ${tech.description ? `<p><strong>Description:</strong> ${tech.description}</p>` : ''}
          </div>
        `).join('')}
      </div>
    `;

    const requests = await api.getAdminRequests();
    const adminRequestsList = document.getElementById('adminRequestsList');
    const pending = requests.filter(r => r.status === 'pending');
    adminRequestsList.innerHTML = `
      <div class="admin-list">
        ${pending.length === 0 ? '<p>No pending requests</p>' : ''}
        ${pending.map(req => `
          <div class="admin-item">
            <h4>${req.name}</h4>
            <p><strong>Service:</strong> ${req.service}</p>
            <p><strong>Requested by:</strong> ${req.requester_email}</p>
            <p><strong>Phone:</strong> ${req.phone || 'N/A'}</p>
            <p><strong>Email:</strong> ${req.email || 'N/A'}</p>
            ${req.address ? `<p><strong>Address:</strong> ${req.address}</p>` : ''}
            ${req.rating ? `<p><strong>Rating:</strong> ${req.rating}/5</p>` : ''}
            ${req.description ? `<p><strong>Description:</strong> ${req.description}</p>` : ''}
            <p><strong>Submitted:</strong> ${new Date(req.created_at).toLocaleDateString()}</p>
            <div class="admin-item-actions">
              <button class="approve-btn" data-action="approve" data-id="${req.id}"><i class="fas fa-check"></i> Approve</button>
              <button class="reject-btn" data-action="reject" data-id="${req.id}"><i class="fas fa-times"></i> Reject</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    // Request actions (event delegation)
    adminRequestsList.addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const action = btn.getAttribute('data-action');
      await handleRequestAction(Number(id), action === 'approve' ? 'approved' : 'rejected');
    });
  } catch {
    showToast('Failed to load admin data', 'error');
  }
};

const handleRequestAction = async (requestId, status) => {
  const result = await api.updateRequest(requestId, status);
  if (result?.error) return showToast(result.error, 'error');
  showToast(`Request ${status} successfully!`);
  await loadAdminData();
  if (status === 'approved') loadTechnicians();
};

// Navigation
const switchSection = (target) => {
  elements.sections.forEach(s => s.classList.remove('active'));
  document.getElementById(`${target}Section`).classList.add('active');
  elements.navLinks.forEach(link => {
    link.classList.toggle('active', link.dataset.section === target);
  });
};

// Admin panel tabs
const switchAdminTab = (tabName) => {
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tabName));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  document.getElementById(tabName === 'technicians' ? 'technicianTab' : 'requestsTab').classList.add('active');
};

// Event listeners
const setupEventListeners = () => {
  elements.loginBtn?.addEventListener('click', () => showModal(elements.loginModal));
  elements.logoutBtn?.addEventListener('click', handleLogout);
  elements.loginForm?.addEventListener('submit', handleLogin);
  elements.signupForm?.addEventListener('submit', handleSignup);
  elements.manualVerificationForm?.addEventListener('submit', handleEmailVerification);
  elements.forgotPasswordForm?.addEventListener('submit', handleForgotPassword);
  elements.resetPasswordForm?.addEventListener('submit', handleResetPassword);

  // Auth modal switches
  document.getElementById('showSignupModal')?.addEventListener('click', (e) => {
    e.preventDefault();
    hideModal(elements.loginModal);
    showModal(elements.signupModal);
  });
  document.getElementById('showForgotPasswordModal')?.addEventListener('click', (e) => {
    e.preventDefault();
    hideModal(elements.loginModal);
    showModal(elements.forgotPasswordModal);
  });
  document.getElementById('showLoginFromSignup')?.addEventListener('click', (e) => {
    e.preventDefault();
    hideModal(elements.signupModal);
    showModal(elements.loginModal);
  });
  document.getElementById('showLoginFromForgot')?.addEventListener('click', (e) => {
    e.preventDefault();
    hideModal(elements.forgotPasswordModal);
    showModal(elements.loginModal);
  });

  elements.navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      switchSection(link.dataset.section);
    });
  });

  elements.searchBtn?.addEventListener('click', handleSearch);
  elements.serviceFilter?.addEventListener('change', handleSearch);

  document.querySelectorAll('.close').forEach(closeBtn => {
    closeBtn.addEventListener('click', (e) => hideModal(e.target.closest('.modal')));
  });

  document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', (e) => { if (e.target === modal) hideModal(modal); });
  });

  elements.requestTechnicianBtn?.addEventListener('click', () => showModal(elements.requestModal));
  elements.requestForm?.addEventListener('submit', handleTechnicianRequest);

  elements.adminPanelBtn?.addEventListener('click', () => { showModal(elements.adminModal); loadAdminData(); });
  document.getElementById('addTechnicianBtn')?.addEventListener('click', () => showModal(elements.addTechnicianModal));
  elements.addTechnicianForm?.addEventListener('submit', handleAddTechnician);

  document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => switchAdminTab(btn.dataset.tab)));

  document.getElementById('closeLoginModal')?.addEventListener('click', () => hideModal(elements.loginModal));
  document.getElementById('closeTechnicianModal')?.addEventListener('click', () => hideModal(elements.technicianModal));
  document.getElementById('closeRequestModal')?.addEventListener('click', () => hideModal(elements.requestModal));
  document.getElementById('closeAdminModal')?.addEventListener('click', () => hideModal(elements.adminModal));
  document.getElementById('closeAddTechnicianModal')?.addEventListener('click', () => hideModal(elements.addTechnicianModal));
};

// URL parameter handling for verify/reset tokens
const handleUrlParams = () => {
  const urlParams = new URLSearchParams(window.location.search);
  const verifyToken = urlParams.get('verify');
  const resetToken = urlParams.get('reset');
  
  if (verifyToken) {
    // Auto-verify if token in URL
    api.verifyEmail(verifyToken).then(result => {
      if (result?.error) {
        showToast(result.error, 'error');
      } else {
        showToast('Email verified successfully! You can now login.');
        showModal(elements.loginModal);
      }
    });
    // Clean URL
    window.history.replaceState({}, document.title, window.location.pathname);
  }
  
  if (resetToken) {
    // Show reset password modal
    document.getElementById('resetToken').value = resetToken;
    showModal(elements.resetPasswordModal);
    // Clean URL
    window.history.replaceState({}, document.title, window.location.pathname);
  }
};

// Initialization
const init = async () => {
  setupEventListeners();
  handleUrlParams();

  // Restore any pending unlock timers per technician
  if (unlockedTechs && typeof unlockedTechs === 'object') {
    const now = Date.now();
    Object.entries(unlockedTechs).forEach(([techId, unlockAt]) => {
      if (typeof unlockAt !== 'number') return;
      if (unlockAt <= now) return; // already unlocked, no timer
      const ms = unlockAt - now;
      setTimeout(() => {
        if (Array.isArray(technicians) && technicians.length) displayTechnicians(technicians);
        if (lastOpenedTechnicianId && String(lastOpenedTechnicianId) === String(techId)) {
          showTechnicianDetails(lastOpenedTechnicianId, { force: true });
        }
        showToast('Access unlocked. Technician details are now visible.');
      }, ms + 250);
    });
  }

  const userData = await api.getCurrentUser();
  if (userData?.user) {
    currentUser = userData.user;
    updateAuthUI(currentUser);
  }
  await Promise.all([loadServices(), loadTechnicians()]);
};

// Global functions (for inline handlers)
window.showTechnicianDetails = showTechnicianDetails;
window.handleRequestAction = handleRequestAction;

document.addEventListener('DOMContentLoaded', init);
