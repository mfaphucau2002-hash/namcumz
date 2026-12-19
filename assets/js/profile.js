/**
 * Namcumz User Profile / Member Center Logic
 * Dark Futuristic / Gaming Dashboard
 * Handles Auth Guard, Real Wallet, Real VIP, Orders, Check-in,
 * Deposit Flow with VietQR & Live Polling, Vouchers, Game Directory.
 */

(function () {
  'use strict';

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const DEFAULT_AVATAR_URL = (window.GENSHIN_AVATAR_CATALOG && window.GENSHIN_AVATAR_CATALOG.defaultAvatar)
    || '/assets/images/avatars/genshin/chars/paimon.webp';

  function isSafeAvatarUrl(raw) {
    const val = String(raw || '').trim();
    if (!val) return true;
    if (/^\/assets\/images\/[a-zA-Z0-9._\-\/]+$/.test(val) && !val.includes('..')) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:' && parsed.hostname === 'vqnuutdmcekqkbdvawlw.supabase.co';
    } catch (_) {
      return false;
    }
  }

  function bindAvatarErrorFallback(imgEl) {
    if (!imgEl || imgEl._hasAvatarErrFallback) return;
    imgEl._hasAvatarErrFallback = true;
    imgEl.addEventListener('error', () => {
      if (!String(imgEl.src || '').endsWith('/chars/paimon.webp')) {
        imgEl.src = DEFAULT_AVATAR_URL;
        imgEl.classList.remove('hub-avatar-img--sticker');
      }
    });
  }

  function applyAvatarToDom(rawUrl) {
    const clean = String(rawUrl || '').trim();
    const valid = isSafeAvatarUrl(clean);
    const resolved = (valid && clean) ? clean : DEFAULT_AVATAR_URL;
    const isSticker = resolved.includes('/stickers/');

    const avatarEl = document.getElementById('hubAvatarImg');
    if (avatarEl) {
      bindAvatarErrorFallback(avatarEl);
      avatarEl.src = resolved;
      avatarEl.classList.toggle('hub-avatar-img--sticker', isSticker);
    }

    const avatarInput = document.getElementById('settingsAvatarUrl');
    if (avatarInput) avatarInput.value = (valid && clean) ? clean : DEFAULT_AVATAR_URL;

    const settingsPreview = document.getElementById('settingsAvatarPreview');
    if (settingsPreview) {
      bindAvatarErrorFallback(settingsPreview);
      settingsPreview.src = resolved;
      settingsPreview.classList.toggle('hub-avatar-img--sticker', isSticker);
    }

    try {
      localStorage.setItem('userAvatarUrl', (valid && clean) ? clean : '');
    } catch (_) {}
    return resolved;
  }

  const formatVND = num => {
    const val = Number(num || 0);
    return val.toLocaleString('vi-VN') + 'đ';
  };

  const formatShortOrderCode = code => {
    const raw = String(code || '').trim();
    if (!raw) return '—';
    const m = raw.match(/^(DH-[a-f0-9]{8})-[a-f0-9-]{20,}$/i);
    if (m) return m[1];
    return raw.length > 18 ? raw.slice(0, 14) + '…' : raw;
  };

  const formatDate = dateStr => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch (_) {
      return dateStr;
    }
  };

  const formatDateTime = dateStr => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('vi-VN', {
        hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric'
      });
    } catch (_) {
      return dateStr;
    }
  };

  // State Management
  const state = {
    user: null,
    profile: null,
    wallet: { balance: 0, checkin_balance: 0, total_balance: 0 },
    vip: { level: 'MEMBER', level_name: 'Thành viên', total_spent: 0, next_threshold: 1000000, remaining: 1000000, progress_percent: 0 },
    checkin: { checked_in_today: false, check_in_date: null, reward_amount: 500 },
    counts: { total_orders: 0, boost_orders: 0, topup_orders: 0 },
    currentTab: 'orders',
    currentOrderSubtab: 'all',
    orders: [],
    transactions: [],
    vouchers: [],
    gameAccounts: [],
    depositPollInterval: null
  };

  // Toast Notification Helper
  function showToast(message, type = 'success') {
    const container = document.getElementById('hubToastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'hub-toast';
    const icon = type === 'success' ? 'fa-circle-check' : (type === 'error' ? 'fa-circle-exclamation' : 'fa-bell');
    const color = type === 'success' ? '#10b981' : (type === 'error' ? '#ef4444' : '#00f0ff');
    toast.innerHTML = `<i class="fa-solid ${icon}" style="color: ${color};"></i> <span>${esc(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // Copy to Clipboard Helper
  window.copyToClipboard = function (text, successMsg = 'Đã sao chép vào bộ nhớ tạm!') {
    if (!navigator.clipboard) {
      const temp = document.createElement('textarea');
      temp.value = text;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      showToast(successMsg);
      return;
    }
    navigator.clipboard.writeText(text).then(() => {
      showToast(successMsg);
    }).catch(() => {
      showToast('Không thể sao chép!', 'error');
    });
  };

  // Initialize Member Center
  document.addEventListener('DOMContentLoaded', async () => {
    const isPreviewParam = new URLSearchParams(window.location.search).get('preview') === '1';
    const client = window.supabaseClient;

    if (!client && !isPreviewParam) {
      window.location.href = '/login.html?next=' + encodeURIComponent('/profile.html');
      return;
    }

    try {
      let session = null;
      if (client) {
        const { data, error } = await client.auth.getSession();
        if (!error) session = data?.session;
      }

      if ((!session || !session.user) && !isPreviewParam) {
        window.location.href = '/login.html?next=' + encodeURIComponent('/profile.html');
        return;
      }

      if (isPreviewParam && (!session || !session.user)) {
        state.user = { id: '00000000-0000-0000-0000-000000000121', email: 'member@gachanhanh.com' };
        window.profileUserId = state.user.id;
        initNavigation();
        initEventListeners();
        loadMockPreviewData();
        return;
      }

      state.user = session.user;
      window.profileUserId = session.user.id;

      initNavigation();
      initEventListeners();
      await loadProfileSummary();
      loadActiveTab();

      // Setup auth state change listener
      if (client) {
        client.auth.onAuthStateChange((event, newSession) => {
          if (event === 'SIGNED_OUT' || !newSession) {
            window.location.href = '/login.html';
          }
        });
      }
    } catch (err) {
      if (!isPreviewParam) {
        console.error('Lỗi khởi tạo tài khoản:', err);
        window.location.href = '/login.html?next=' + encodeURIComponent('/profile.html');
      } else {
        loadMockPreviewData();
      }
    }
  });

  // Mock preview loader for design review against sample image
  function loadMockPreviewData() {
    state.profile = {
      id: '00000000-0000-0000-0000-000000000121',
      username: 'NAMCUMZ',
      display_name: 'NAMCUMZ',
      role: 'customer',
      avatar_url: DEFAULT_AVATAR_URL,
      bio: 'Nhà lữ hành cấp 60',
      email: 'member@gachanhanh.com',
      phone: '',
      user_number: 121,
      created_at: '2026-07-19T00:00:00Z'
    };
    state.wallet = {
      balance: 0,
      checkin_balance: 0,
      total_balance: 0
    };
    state.vip = {
      level: 'MEMBER',
      level_name: 'Thành viên',
      total_spent: 0,
      next_threshold: 1000000,
      remaining: 1000000,
      progress_percent: 0
    };
    state.checkin = {
      checked_in_today: false,
      check_in_date: null,
      reward_amount: 500
    };
    state.counts = {
      total_orders: 0,
      boost_orders: 0,
      topup_orders: 0
    };
    state.orders = [];
    state.transactions = [
      {
        id: 'tx-1',
        type: 'deposit',
        amount: 200000,
        balance_after: 200000,
        description: 'Nạp tiền VietQR (NCZ7B89A01)',
        created_at: new Date().toISOString()
      },
      {
        id: 'tx-2',
        type: 'payment',
        amount: -75000,
        balance_after: 125000,
        description: 'Thanh toán đơn DH-WELKIN',
        created_at: new Date().toISOString()
      }
    ];
    state.vouchers = [
      {
        id: 'v-1',
        code: 'NAMCUMZNEW',
        title: 'Giảm 10% Khách Hàng Mới',
        discount_percent: 10,
        min_order: 100000,
        expires_at: '2026-10-31T00:00:00Z',
        status: 'AVAILABLE',
        description: 'Áp dụng cho mọi đơn nạp game & cày thuê lần đầu'
      },
      {
        id: 'v-2',
        code: 'VIPMEMBER',
        title: 'Ưu Đãi Hội Viên Thân Thiết',
        discount_percent: 15,
        min_order: 200000,
        expires_at: '2026-11-30T00:00:00Z',
        status: 'AVAILABLE',
        description: 'Giảm 15% tối đa 100.000đ cho đơn từ 200.000đ'
      }
    ];
    state.gameAccounts = [
      {
        id: 'acc-1',
        game: 'Genshin Impact',
        uid: '812345678',
        server: 'Asia',
        nickname: 'NAMCUMZ',
        notes: 'Acc chính La Hoàn'
      }
    ];

    renderUserProfileCard();
    renderWalletCard();
    renderUserInfoCard();
    renderSettingsForm();
    loadActiveTab();
  }

  // Load Consolidated Profile Summary from Backend
  async function loadProfileSummary() {
    const client = window.supabaseClient;
    if (!client || !state.user) return;

    try {
      let summary = null;
      if (window.OrderAPI && typeof window.OrderAPI.getProfileSummary === 'function') {
        try {
          summary = await window.OrderAPI.getProfileSummary(client);
        } catch (_) {
          summary = null;
        }
      }

      if (!summary) {
        // Fallback queries if RPC is awaiting reload
        const [profileRes, walletRes, checkinRes, ordersRes] = await Promise.all([
          client.from('user_roles').select('*').eq('id', state.user.id).single(),
          client.from('user_wallets').select('*').eq('user_id', state.user.id).maybeSingle(),
          client.from('user_check_ins').select('*').eq('user_id', state.user.id).eq('check_in_date', new Date().toISOString().slice(0, 10)).maybeSingle(),
          client.from('orders').select('price, paid_amount, payment_status, kind').eq('user_id', state.user.id)
        ]);

        const profileData = profileRes.data || {};
        const walletData = walletRes.data || { balance: 0, checkin_balance: 0 };
        const paidOrders = (ordersRes.data || []).filter(o => o.payment_status === 'PAID' && o.kind !== 'deposit');
        const totalSpent = paidOrders.reduce((sum, o) => sum + Number(o.paid_amount || 0), 0);

        let vipLevel = 'MEMBER';
        let vipName = 'Thành viên';
        let nextThreshold = 1000000;
        let remaining = Math.max(0, 1000000 - totalSpent);
        let progressPct = Math.min(100, Math.round((totalSpent / 1000000) * 100));

        if (totalSpent >= 10000000) {
          vipLevel = 'VIP 3';
          vipName = 'Kim Cương';
          nextThreshold = 10000000;
          remaining = 0;
          progressPct = 100;
        } else if (totalSpent >= 5000000) {
          vipLevel = 'VIP 2';
          vipName = 'Bạch Kim';
          nextThreshold = 10000000;
          remaining = Math.max(0, 10000000 - totalSpent);
          progressPct = Math.min(100, Math.round(((totalSpent - 5000000) / 5000000) * 100));
        } else if (totalSpent >= 1000000) {
          vipLevel = 'VIP 1';
          vipName = 'Vàng';
          nextThreshold = 5000000;
          remaining = Math.max(0, 5000000 - totalSpent);
          progressPct = Math.min(100, Math.round(((totalSpent - 1000000) / 4000000) * 100));
        }

        const userNumber = Math.abs(parseInt(state.user.id.replace(/-/g, '').slice(0, 4), 16)) % 9000 + 100;

        summary = {
          user: {
            id: state.user.id,
            username: profileData.username || state.user.email?.split('@')[0] || 'User',
            display_name: profileData.display_name || profileData.username || 'Khách hàng',
            role: profileData.role || 'customer',
            avatar_url: profileData.avatar_url || '',
            bio: profileData.bio || '',
            email: state.user.email || '',
            phone: state.user.user_metadata?.phone || '',
            user_number: userNumber,
            created_at: profileData.created_at || state.user.created_at
          },
          wallet: {
            balance: Number(walletData.balance || 0),
            checkin_balance: Number(walletData.checkin_balance || 0),
            total_balance: Number(walletData.balance || 0) + Number(walletData.checkin_balance || 0)
          },
          vip: {
            level: vipLevel,
            level_name: vipName,
            total_spent: totalSpent,
            next_threshold: nextThreshold,
            remaining: remaining,
            progress_percent: progressPct
          },
          checkin: {
            checked_in_today: !!checkinRes.data,
            check_in_date: checkinRes.data?.check_in_date || null,
            reward_amount: 500
          },
          counts: {
            total_orders: (ordersRes.data || []).length,
            boost_orders: (ordersRes.data || []).filter(o => o.kind === 'boost' || !o.kind).length,
            topup_orders: (ordersRes.data || []).filter(o => o.kind === 'topup').length
          }
        };
      }

      state.profile = summary.user;
      state.wallet = summary.wallet;
      state.vip = summary.vip;
      state.checkin = summary.checkin;
      state.counts = summary.counts;

      renderUserProfileCard();
      renderWalletCard();
      renderUserInfoCard();
      renderSettingsForm();
    } catch (err) {
      console.error('Lỗi khi tải thông tin tài khoản:', err);
      showToast('Không thể tải dữ liệu tài khoản.', 'error');
    }
  }

  // Render User Profile Card
  function renderUserProfileCard() {
    const user = state.profile || {};
    const avatarEl = document.getElementById('hubAvatarImg');
    const usernameEl = document.getElementById('hubUsername');
    const roleBadgeEl = document.getElementById('hubRoleBadge');
    const vipBadgeEl = document.getElementById('hubVipBadge');
    const checkinBtn = document.getElementById('hubCheckinBtn');

    if (avatarEl) {
      avatarEl.alt = user.display_name || 'Avatar';
    }
    applyAvatarToDom(user.avatar_url || '');

    if (usernameEl) {
      usernameEl.textContent = user.display_name || user.username || 'NAMCUMZ';
    }

    if (roleBadgeEl) {
      const roleText = user.role === 'admin' || user.role === 'super_admin' ? 'QUẢN TRỊ VIÊN' : (user.role === 'booster' ? 'BOOSTER' : 'KHÁCH HÀNG');
      roleBadgeEl.textContent = roleText;

      if (user.role === 'admin' || user.role === 'super_admin' || user.role === 'booster') {
        const topbarRight = document.querySelector('.hub-topbar-right');
        if (topbarRight && !document.getElementById('hubAdminQuickBtn')) {
          const adminLink = document.createElement('a');
          adminLink.id = 'hubAdminQuickBtn';
          adminLink.href = user.role === 'booster' ? '/booster.html' : '/admin.html';
          adminLink.className = 'hub-btn-deposit-top';
          adminLink.style.background = 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)';
          adminLink.style.color = '#1a0f00';
          adminLink.style.textDecoration = 'none';
          adminLink.innerHTML = `<i class="fa-solid fa-shield-halved" aria-hidden="true"></i><span>${user.role === 'booster' ? 'Trạm Booster' : 'Quản Trị Shop'}</span>`;
          topbarRight.insertBefore(adminLink, topbarRight.firstChild);
        }

        if ((user.role === 'admin' || user.role === 'super_admin') && window.supabaseClient && !window.__ncBpSynced) {
          window.__ncBpSynced = true;
          (async () => {
            try {
              const { data: pkgs } = await window.supabaseClient.from('packages').select('id,game,name,price,active').eq('game', 'Genshin Impact');
              const names = new Set((pkgs || []).map(p => p.name));
              if (!names.has('Nhật Ký Hành Trình Trân Châu')) {
                await window.supabaseClient.rpc('save_package', { p_id: null, p_game: 'Genshin Impact', p_name: 'Nhật Ký Hành Trình Trân Châu', p_price: 190000, p_active: true });
              }
              if (!names.has('Bài Ca Trân Châu')) {
                await window.supabaseClient.rpc('save_package', { p_id: null, p_game: 'Genshin Impact', p_name: 'Bài Ca Trân Châu', p_price: 380000, p_active: true });
              }
            } catch (_) {}
          })();
        }
      }
    }

    if (vipBadgeEl) {
      vipBadgeEl.innerHTML = `<i class="fa-solid fa-crown"></i> ${esc(state.vip.level)}`;
    }

    if (checkinBtn) {
      if (state.checkin.checked_in_today) {
        checkinBtn.disabled = true;
        checkinBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Đã điểm danh hôm nay';
      } else {
        checkinBtn.disabled = false;
        checkinBtn.innerHTML = `<i class="fa-solid fa-gift"></i> Điểm danh nhận ${state.checkin.reward_amount}đ`;
      }
    }
  }

  // Render Wallet & VIP Card
  function renderWalletCard() {
    const balEl = document.getElementById('hubWalletBalance');
    const checkinBalEl = document.getElementById('hubCheckinBalance');
    const vipProgressText = document.getElementById('hubVipProgressText');
    const vipProgressBar = document.getElementById('hubVipProgressBar');

    const balVal = Number(state.wallet.balance || 0);
    const checkinBalVal = Number(state.wallet.checkin_balance || 0);

    if (balEl) {
      balEl.textContent = `${balVal.toLocaleString('vi-VN')}đ`;
    }

    if (checkinBalEl) {
      checkinBalEl.textContent = `${checkinBalVal.toLocaleString('vi-VN')}đ`;
    }

    // Update Wallet & Transactions Tab Stats
    const statBal = document.getElementById('hubWalletBalanceStat');
    if (statBal) statBal.textContent = formatVND(balVal);

    const statCheckin = document.getElementById('hubCheckinBalanceStat');
    if (statCheckin) statCheckin.textContent = formatVND(checkinBalVal);

    const statVip = document.getElementById('hubVipLevelStat');
    if (statVip) statVip.textContent = state.vip.level;

    if (vipProgressText && vipProgressBar) {
      if (state.vip.remaining <= 0) {
        vipProgressText.textContent = `Đã đạt cấp bậc cao nhất: ${state.vip.level} (${state.vip.level_name})`;
        vipProgressBar.style.width = '100%';
      } else {
        const remainingStr = Number(state.vip.remaining).toLocaleString('vi-VN') + 'đ';
        vipProgressText.textContent = `Còn thiếu ${remainingStr} để lên ${state.vip.level === 'MEMBER' ? 'VIP 1' : (state.vip.level === 'VIP 1' ? 'VIP 2' : 'VIP 3')}`;
        vipProgressBar.style.width = Math.max(0, state.vip.progress_percent) + '%';
      }
    }

    // Update orders badge count
    const ordersBadge = document.getElementById('hubOrdersNavBadge');
    if (ordersBadge) {
      ordersBadge.textContent = String(state.counts.total_orders || 0);
    }
  }

  // Render User Info Card
  function renderUserInfoCard() {
    const user = state.profile || {};
    const idEl = document.getElementById('hubInfoId');
    const emailEl = document.getElementById('hubInfoEmail');
    const phoneEl = document.getElementById('hubInfoPhone');
    const joinedEl = document.getElementById('hubInfoJoined');

    if (idEl) idEl.textContent = '#' + (user.user_number || '101');
    if (emailEl) emailEl.textContent = user.email || '—';
    if (phoneEl) {
      if (user.phone) {
        phoneEl.textContent = user.phone;
        phoneEl.classList.remove('hub-info-unverified');
      } else {
        phoneEl.textContent = 'Chưa xác thực';
        phoneEl.classList.add('hub-info-unverified');
      }
    }
    if (joinedEl) joinedEl.textContent = formatDate(user.created_at);
  }

  // Render Settings Form Pre-population
  function renderSettingsForm() {
    const user = state.profile || {};
    const nameInput = document.getElementById('settingsDisplayName');
    const bioInput = document.getElementById('settingsBio');
    const phoneInput = document.getElementById('settingsPhone');
    const avatarInput = document.getElementById('settingsAvatarUrl');

    if (nameInput) nameInput.value = user.display_name || '';
    if (bioInput) bioInput.value = user.bio || '';
    if (phoneInput) phoneInput.value = user.phone || '';
    applyAvatarToDom(user.avatar_url || '');

    // Referral Code & Link setup
    const refCode = 'NCZ-' + (user.id ? user.id.replace(/-/g, '').slice(0, 6).toUpperCase() : 'VIP888');
    const refCodeEl = document.getElementById('hubReferralCode');
    const refLinkInput = document.getElementById('hubReferralLink');
    if (refCodeEl) refCodeEl.textContent = refCode;
    if (refLinkInput) refLinkInput.value = `${window.location.origin}/?ref=${refCode}`;
  }

  // Tab & Navigation Handling
  function initNavigation() {
    const navItems = document.querySelectorAll('[data-hub-tab]');
    navItems.forEach(item => {
      item.addEventListener('click', e => {
        e.preventDefault();
        const tab = item.getAttribute('data-hub-tab');
        switchTab(tab);
      });
    });

    // Subtabs for Orders
    const subtabBtns = document.querySelectorAll('[data-order-subtab]');
    subtabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const subtab = btn.getAttribute('data-order-subtab');
        switchOrderSubtab(subtab);
      });
    });

    // Expose profileOrderDestination for order routing
    window.profileOrderDestination = id => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? '/dashboard.html?order=' + encodeURIComponent(id) + '&section=chat' : '';

    // Handle deep-linking via hash
    const handleHash = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash && ['vouchers', 'referral'].includes(hash)) {
        switchTab('orders');
      } else if (hash && ['orders', 'wallet', 'game-accounts', 'security'].includes(hash)) {
        switchTab(hash);
      }
    };
    window.addEventListener('hashchange', handleHash);
    handleHash();
  }

  function switchTab(tabKey) {
    if (!tabKey) return;
    state.currentTab = tabKey;
    window.location.hash = tabKey;

    document.querySelectorAll('[data-hub-tab]').forEach(item => {
      if (item.getAttribute('data-hub-tab') === tabKey) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    document.querySelectorAll('.hub-panel').forEach(panel => {
      if (panel.id === `hubPanel-${tabKey}`) {
        panel.classList.add('active');
      } else {
        panel.classList.remove('active');
      }
    });

    loadActiveTab();
  }

  function switchOrderSubtab(subtabKey) {
    state.currentOrderSubtab = subtabKey;
    document.querySelectorAll('[data-order-subtab]').forEach(btn => {
      if (btn.getAttribute('data-order-subtab') === subtabKey) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
    renderOrders();
  }

  function loadActiveTab() {
    switch (state.currentTab) {
      case 'orders':
        loadOrders();
        break;
      case 'wallet':
        loadTransactions();
        break;
      case 'vouchers':
        loadVouchers();
        break;
      case 'game-accounts':
        loadGameAccounts();
        break;
      case 'referral':
      case 'security':
        break;
    }
  }

  // 1. ORDERS SECTION
  async function loadOrders() {
    const grid = document.getElementById('hubOrdersList');
    if (!grid) return;
    grid.innerHTML = '<div class="hub-skeleton" style="height: 140px; margin-bottom: 12px;"></div><div class="hub-skeleton" style="height: 140px;"></div>';

    const client = window.supabaseClient;
    if (!client || !state.user) return;

    try {
      const { data, error } = await client
        .from('orders')
        .select('*')
        .eq('user_id', state.user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      state.orders = (data || []).filter(o => o.kind !== 'deposit');
      renderOrders();
    } catch (err) {
      console.error('Lỗi tải đơn hàng:', err);
      grid.innerHTML = '<div class="hub-empty-card"><div class="hub-empty-icon"><i class="fa-solid fa-triangle-exclamation"></i></div><div class="hub-empty-text">Không thể tải đơn hàng lúc này. Vui lòng thử lại.</div><button class="hub-empty-action" onclick="window.profileReloadOrders()">Thử lại</button></div>';
    }
  }

  window.profileReloadOrders = loadOrders;

  function parseOrderPresentation(order) {
    const raw = String(order.content || '').trim();
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const firstLine = lines[0] || 'Đơn hàng dịch vụ';
    let serverFromLine = '';
    let group = '';
    let title = firstLine;

    const fullPrefix = firstLine.match(/^\[([^\]]+)\]\s*\[([^\]]+)\]\s*(.+)$/);
    if (fullPrefix) {
      serverFromLine = fullPrefix[1].trim();
      group = fullPrefix[2].trim();
      title = fullPrefix[3].trim();
    } else {
      const singlePrefix = firstLine.match(/^\[([^\]]+)\]\s*(.+)$/);
      if (singlePrefix) {
        serverFromLine = singlePrefix[1].trim();
        title = singlePrefix[2].trim();
      }
    }

    let loginMethod = '';
    let notes = '';
    let deadline = '';
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^Phương thức:/i.test(line)) {
        loginMethod = line.replace(/^Phương thức:/i, '').trim();
      } else if (/^SĐT Zalo:/i.test(line)) {
        // Omit raw phone from summary card clutter
      } else if (/^Deadline:/i.test(line)) {
        deadline = line.replace(/^Deadline:/i, '').trim();
      } else if (/^Ghi chú:/i.test(line)) {
        notes = line.replace(/^Ghi chú:/i, '').trim();
      } else {
        notes = notes ? notes + '\n' + line : line;
      }
    }

    return {
      title,
      group,
      server: order.game_server || serverFromLine || '',
      loginMethod,
      deadline,
      notes
    };
  }

  function getPaymentStatusMeta(order) {
    const payStatus = String(order.payment_status || 'PENDING').toUpperCase();
    const isPaid = payStatus === 'PAID' || (Number(order.price) > 0 && Number(order.paid_amount || 0) >= Number(order.price));
    if (isPaid) return { isPaid: true, label: 'Đã thanh toán', color: '#34d399' };
    if (payStatus === 'EXPIRED') return { isPaid: false, label: 'Hết hạn thanh toán', color: '#94a3b8' };
    if (payStatus === 'FAILED') return { isPaid: false, label: 'Thanh toán thất bại', color: '#f87171' };
    return { isPaid: false, label: 'Chờ thanh toán', color: '#f5d996' };
  }

  function getOrderStatusMeta(order, payMeta) {
    if (order.cancelled) return { statusClass: 'status-cancelled', statusIcon: 'fa-ban', statusLabel: 'Đã hủy' };
    if (order.status === 'hoan_thanh') return { statusClass: 'status-completed', statusIcon: 'fa-check', statusLabel: 'Hoàn thành' };
    if (order.status === 'cho_nghiem_thu') return { statusClass: 'status-processing', statusIcon: 'fa-clipboard-check', statusLabel: 'Chờ nghiệm thu' };
    if (order.status === 'dang_cay') return { statusClass: 'status-processing', statusIcon: 'fa-spinner fa-spin', statusLabel: 'Đang thực hiện' };
    if (order.status === 'tam_dung') return { statusClass: 'status-pending', statusIcon: 'fa-pause', statusLabel: 'Tạm dừng' };
    if (payMeta.isPaid) return { statusClass: 'status-paid', statusIcon: 'fa-circle-check', statusLabel: 'Đã thanh toán' };
    if (String(order.payment_status || '').toUpperCase() === 'EXPIRED') return { statusClass: 'status-expired', statusIcon: 'fa-hourglass-end', statusLabel: 'Hết hạn' };
    return { statusClass: 'status-pending', statusIcon: 'fa-clock', statusLabel: 'Chờ xử lý' };
  }

  function renderOrders() {
    const grid = document.getElementById('hubOrdersList');
    if (!grid) return;

    const isTopupOrder = o => o.kind === 'topup' || String(o.content || '').includes('[Nạp Game]');
    const isBoostOrder = o => (o.kind === 'boost' || !o.kind) && !isTopupOrder(o) && o.kind !== 'game_card';
    const isQuoteOrder = o => !o.price || Number(o.price) === 0;

    const allCount = state.orders.length;
    const topupCount = state.orders.filter(isTopupOrder).length;
    const boostCount = state.orders.filter(isBoostOrder).length;
    const quoteCount = state.orders.filter(isQuoteOrder).length;

    const countMap = { hubCountAll: allCount, hubCountTopup: topupCount, hubCountBoost: boostCount, hubCountQuotes: quoteCount };
    Object.entries(countMap).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    });

    const subtab = state.currentOrderSubtab;
    let filtered = state.orders;
    if (subtab === 'topup') filtered = state.orders.filter(isTopupOrder);
    else if (subtab === 'boost') filtered = state.orders.filter(isBoostOrder);
    else if (subtab === 'quotes') filtered = state.orders.filter(isQuoteOrder);

    if (!filtered.length) {
      let emptyMsg = 'Bạn chưa có đơn hàng nào.';
      if (subtab === 'topup') emptyMsg = 'Bạn chưa có đơn nạp game nào.';
      else if (subtab === 'boost') emptyMsg = 'Bạn chưa đặt đơn cày thuê nào.';
      else if (subtab === 'quotes') emptyMsg = 'Bạn chưa có đơn chờ báo giá nào.';

      grid.innerHTML = `
        <div class="hub-empty-card">
          <div class="hub-empty-icon"><i class="fa-regular fa-clipboard"></i></div>
          <div class="hub-empty-text">${esc(emptyMsg)}</div>
        </div>
      `;
      return;
    }

    grid.innerHTML = '';
    filtered.forEach(order => {
      const card = document.createElement('div');
      card.className = 'hub-order-card';

      const payMeta = getPaymentStatusMeta(order);
      const { statusClass, statusIcon, statusLabel } = getOrderStatusMeta(order, payMeta);
      const isTopup = isTopupOrder(order);
      const kindLabel = isTopup ? '<i class="fa-solid fa-gem"></i> Nạp game' : '<i class="fa-solid fa-compass"></i> Cày thuê';
      const priceText = order.price ? formatVND(order.price) : 'Chờ báo giá';
      const parsed = parseOrderPresentation(order);
      const chatDest = (typeof window.profileOrderDestination === 'function' ? window.profileOrderDestination(order.id) : '')
        || `/dashboard.html?order=${encodeURIComponent(order.id || order.order_code)}&section=chat`;
      const progressPct = !isTopup ? Math.min(100, Math.max(0, Number(order.progress) || 0)) : 0;

      card.innerHTML = `
        <div class="hub-order-header">
          <div>
            <div class="hub-order-code" title="#${esc(order.order_code)}">#${esc(formatShortOrderCode(order.order_code))}</div>
            <span class="hub-order-kind-tag">${kindLabel}</span>
          </div>
          <div class="hub-status-badge ${statusClass}">
            <i class="fa-solid ${statusIcon}"></i> ${esc(statusLabel)}
          </div>
        </div>
        <div class="hub-order-body">
          <div class="hub-order-title">${esc(parsed.title)}</div>
          <div class="hub-order-meta-chips">
            ${parsed.group ? `<span class="hub-order-chip">${esc(parsed.group)}</span>` : ''}
            ${parsed.server ? `<span class="hub-order-chip"><i class="fa-solid fa-server"></i> ${esc(parsed.server)}</span>` : ''}
            ${parsed.loginMethod ? `<span class="hub-order-chip">${esc(parsed.loginMethod)}</span>` : ''}
            <span class="hub-order-chip"><i class="fa-regular fa-clock"></i> ${esc(formatDateTime(order.created_at))}</span>
          </div>
          ${progressPct > 0 && order.status !== 'hoan_thanh' ? `
            <div class="hub-order-progress">
              <div class="hub-order-progress-track"><div class="hub-order-progress-fill" style="width: ${progressPct}%;"></div></div>
              <span>${progressPct}%</span>
            </div>
          ` : ''}
          ${order.result_note ? `<div class="hub-order-note"><i class="fa-solid fa-circle-check"></i> ${esc(order.result_note)}</div>` : ''}
        </div>
        <div class="hub-order-footer">
          <div>
            <div class="hub-order-price-label">Tổng tiền</div>
            <div class="hub-order-price">${priceText}</div>
          </div>
          <div class="hub-order-actions">
            <a class="hub-order-btn-chat" href="${esc(chatDest)}">
              <i class="fa-regular fa-comments"></i> Trao đổi
            </a>
            <button type="button" class="hub-order-btn-view" data-view-order="${esc(order.id)}">
              <i class="fa-solid fa-eye"></i> Chi tiết
            </button>
          </div>
        </div>
      `;

      card.querySelector('[data-view-order]').addEventListener('click', () => {
        openOrderDetailModal(order);
      });

      grid.appendChild(card);
    });
  }

  // Order Detail Modal
  function openOrderDetailModal(order) {
    const modal = document.getElementById('hubOrderDetailModal');
    const content = document.getElementById('hubOrderDetailContent');
    if (!modal || !content) return;

    const totalPrice = Number(order.price || 0);
    const paidAmount = Number(order.paid_amount || 0);
    const due = Math.max(0, totalPrice - paidAmount);
    const payMeta = getPaymentStatusMeta(order);
    const statusMeta = getOrderStatusMeta(order, payMeta);
    const parsed = parseOrderPresentation(order);
    const isTopup = order.kind === 'topup' || String(order.content || '').includes('[Nạp Game]');
    const isPendingPayment = !payMeta.isPaid && order.quote_accepted === true && due > 0 && !order.cancelled && (!order.expires_at || new Date(order.expires_at) > new Date());
    const canPayByWallet = isPendingPayment && order.kind !== 'deposit' && state.wallet.balance >= due;

    content.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <div style="background: rgba(10, 14, 26, 0.7); border-radius: 10px; padding: 14px; border: 1px solid rgba(255, 255, 255, 0.06);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">Mã đơn hàng</span>
            <span style="font-family: monospace; font-weight: 700; color: #70dce5; word-break: break-all;">${esc(order.order_code)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">Loại dịch vụ</span>
            <span style="font-weight: 700; color: #fff;">${isTopup ? 'Nạp game' : 'Cày thuê'}</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">Trạng thái đơn</span>
            <span style="font-weight: 700; color: #f8fafc;">${esc(statusMeta.statusLabel)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">Ngày tạo</span>
            <span style="color: var(--text-secondary);">${formatDateTime(order.created_at)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">Mã chuyển khoản</span>
            <span style="font-family: monospace; color: #f5d996; font-weight: 700;">${esc(order.payment_reference || '—')}</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">Thanh toán</span>
            <span style="font-weight: 700; color: ${payMeta.color};">${esc(payMeta.label)}</span>
          </div>
        </div>

        <div style="background: rgba(10, 14, 26, 0.7); border-radius: 10px; padding: 14px; border: 1px solid rgba(255, 255, 255, 0.06);">
          <div style="font-size: 0.75rem; color: var(--text-muted); margin-bottom: 6px;">Nội dung dịch vụ</div>
          <div style="font-size: 0.95rem; font-weight: 700; color: #fff; line-height: 1.5;">${esc(parsed.title)}</div>
          <div class="hub-order-meta-chips" style="margin-top: 8px;">
            ${parsed.group ? `<span class="hub-order-chip">${esc(parsed.group)}</span>` : ''}
            ${parsed.server ? `<span class="hub-order-chip">Server: ${esc(parsed.server)}</span>` : ''}
            ${parsed.loginMethod ? `<span class="hub-order-chip">Đăng nhập: ${esc(parsed.loginMethod)}</span>` : ''}
            ${parsed.deadline ? `<span class="hub-order-chip">Thời hạn: ${esc(parsed.deadline)}</span>` : ''}
          </div>
          ${parsed.notes ? `<div style="margin-top: 8px; font-size: 0.82rem; color: #cbd5e1; white-space: pre-wrap;">Ghi chú: ${esc(parsed.notes)}</div>` : ''}
        </div>

        ${!isTopup && Number(order.progress) > 0 ? `
          <div style="background: rgba(10, 14, 26, 0.7); border-radius: 10px; padding: 12px 14px; border: 1px solid rgba(255, 255, 255, 0.06);">
            <div style="display: flex; justify-content: space-between; font-size: 0.82rem; margin-bottom: 6px;">
              <span style="color: var(--text-muted);">Tiến độ thực hiện</span>
              <strong style="color: #70dce5;">${Math.min(100, Math.max(0, Number(order.progress) || 0))}%</strong>
            </div>
            <div class="hub-order-progress-track"><div class="hub-order-progress-fill" style="width: ${Math.min(100, Math.max(0, Number(order.progress) || 0))}%;"></div></div>
          </div>
        ` : ''}

        ${order.result_note ? `
          <div style="background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.28); border-radius: 10px; padding: 12px 14px;">
            <div style="font-size: 0.75rem; font-weight: 700; color: #34d399; margin-bottom: 4px;">Ghi chú bàn giao từ Shop</div>
            <div style="font-size: 0.875rem; color: #e2e8f0; white-space: pre-wrap;">${esc(order.result_note)}</div>
          </div>
        ` : ''}

        <div style="display: flex; flex-direction: column; gap: 6px; padding: 12px 16px; background: rgba(226, 192, 125, 0.08); border: 1px solid rgba(226, 192, 125, 0.25); border-radius: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-weight: 600; color: var(--text-secondary);">Tổng giá đơn</span>
            <span style="font-size: 1.05rem; font-weight: 800; color: #f8fafc; font-variant-numeric: tabular-nums;">${totalPrice ? formatVND(totalPrice) : 'Chờ báo giá'}</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.85rem; color: var(--text-muted);">Đã thanh toán</span>
            <span style="font-weight: 700; color: ${payMeta.isPaid ? '#34d399' : '#cbd5e1'}; font-variant-numeric: tabular-nums;">${formatVND(paidAmount)}</span>
          </div>
          ${due > 0 && totalPrice > 0 ? `
            <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 6px; border-top: 1px dashed rgba(255,255,255,0.1);">
              <span style="font-weight: 700; color: #f5d996;">Còn cần thanh toán</span>
              <span style="font-size: 1.15rem; font-weight: 800; color: #f5d996; font-variant-numeric: tabular-nums;">${formatVND(due)}</span>
            </div>
          ` : ''}
        </div>

        ${order.status === 'hoan_thanh' ? `
          <div style="background: rgba(16, 185, 129, 0.07); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 10px; padding: 14px;">
            <div style="font-size: 0.78rem; font-weight: 700; color: #34d399; margin-bottom: 8px;">
              <i class="fa-solid fa-star"></i> Đánh giá dịch vụ
            </div>
            ${order.rating ? `
              <div style="color: #fbbf24; font-weight: 800; margin-bottom: 4px;">
                ${'★'.repeat(Number(order.rating))}${'☆'.repeat(Math.max(0, 5 - Number(order.rating)))} (${Number(order.rating)}/5)
              </div>
              <div style="font-size: 0.875rem; color: #cbd5e1;">${esc(order.review_comment || 'Khách hàng đã gửi đánh giá.')}</div>
            ` : `
              <div style="display: flex; flex-direction: column; gap: 8px;">
                <select id="hubRateStars" class="hub-form-select" style="padding: 8px 12px;">
                  <option value="5">★★★★★ · 5 sao (Rất hài lòng)</option>
                  <option value="4">★★★★☆ · 4 sao (Hài lòng)</option>
                  <option value="3">★★★☆☆ · 3 sao (Bình thường)</option>
                  <option value="2">★★☆☆☆ · 2 sao (Cần cải thiện)</option>
                  <option value="1">★☆☆☆☆ · 1 sao (Không hài lòng)</option>
                </select>
                <input type="text" id="hubRateComment" class="hub-form-input" placeholder="Nhập nhận xét của bạn về đơn hàng..." maxlength="500">
                <button type="button" id="hubBtnSubmitRate" class="hub-btn-submit" style="background: linear-gradient(135deg, #ecd093 0%, #c9a050 100%); color: #17140d;">
                  <i class="fa-solid fa-paper-plane"></i> Gửi đánh giá đơn hàng
                </button>
              </div>
            `}
          </div>
        ` : ''}

        <div style="display: flex; gap: 10px; margin-top: 4px; flex-direction: column;">
          ${canPayByWallet ? `
            <button id="hubBtnPayOrderWallet" class="hub-btn-submit" style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: #fff;">
              <i class="fa-solid fa-wallet"></i> Thanh toán bằng số dư ví (${formatVND(state.wallet.balance)})
            </button>
          ` : ''}
          ${isPendingPayment ? `
            <a href="/checkout.html?order=${encodeURIComponent(order.order_code)}" class="hub-btn-submit" style="text-align: center; text-decoration: none; display: flex; align-items: center; justify-content: center; gap: 8px;">
              <i class="fa-solid fa-qrcode"></i> Quét mã VietQR thanh toán ngay
            </a>
          ` : ''}
          <a href="${(typeof window.profileOrderDestination === 'function' ? window.profileOrderDestination(order.id) : '') || `/dashboard.html?order=${encodeURIComponent(order.id || order.order_code)}&section=chat`}" class="hub-wallet-btn-history" style="text-align: center; text-decoration: none; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 14px;">
            <i class="fa-solid fa-comments"></i> Mở cuộc trò chuyện của đơn ↗
          </a>
        </div>
      </div>
    `;

    const payWalletBtn = document.getElementById('hubBtnPayOrderWallet');
    if (payWalletBtn) {
      payWalletBtn.addEventListener('click', async () => {
        if (!(typeof window.showNamcumzConfirm === 'function' ? await window.showNamcumzConfirm(`Xác nhận thanh toán ${formatVND(due)} từ số dư ví cho đơn hàng ${order.order_code}?`, { title: 'Xác nhận thanh toán ví', okText: 'Thanh toán ngay', cancelText: 'Hủy' }) : confirm(`Xác nhận thanh toán ${formatVND(due)} từ số dư ví cho đơn hàng ${order.order_code}?`))) return;
        payWalletBtn.disabled = true;
        payWalletBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang xử lý thanh toán...';

        try {
          const client = window.supabaseClient;
          await window.OrderAPI.payByWallet(client, state.user.id, order.id);
          showToast('Thanh toán thành công qua số dư ví!', 'success');
          closeModal('hubOrderDetailModal');
          await loadProfileSummary();
          loadOrders();
        } catch (err) {
          showToast(err.message || 'Thanh toán thất bại!', 'error');
          payWalletBtn.disabled = false;
          payWalletBtn.innerHTML = '<i class="fa-solid fa-wallet"></i> Thử lại';
        }
      });
    }

    const rateBtn = document.getElementById('hubBtnSubmitRate');
    if (rateBtn) {
      rateBtn.addEventListener('click', async () => {
        const rating = Number(document.getElementById('hubRateStars')?.value || 5);
        const comment = (document.getElementById('hubRateComment')?.value || '').trim();
        rateBtn.disabled = true;
        rateBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang gửi...';
        try {
          await window.OrderAPI.action(window.supabaseClient, state.user.id, order, 'review', { rating, comment });
          showToast('Cảm ơn bạn đã gửi đánh giá đơn hàng!', 'success');
          closeModal('hubOrderDetailModal');
          loadOrders();
        } catch (err) {
          showToast(err.message || 'Không thể gửi đánh giá lúc này.', 'error');
          rateBtn.disabled = false;
          rateBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Gửi đánh giá đơn hàng';
        }
      });
    }

    openModal('hubOrderDetailModal');
  }

  // 2. WALLET & TRANSACTIONS SECTION
  async function loadTransactions() {
    const listEl = document.getElementById('hubTxTableBody');
    if (!listEl) return;
    listEl.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 24px;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải biến động...</td></tr>';

    const client = window.supabaseClient;
    if (!client || !state.user) return;

    try {
      const { data, error } = await client
        .from('wallet_transactions')
        .select('*')
        .eq('user_id', state.user.id)
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) throw error;
      state.transactions = data || [];
      renderTransactions();
    } catch (err) {
      console.error('Lỗi tải giao dịch:', err);
      listEl.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 24px; color: #ef4444;">Không thể tải lịch sử giao dịch.</td></tr>';
    }
  }

  function renderTransactions() {
    const listEl = document.getElementById('hubTxTableBody');
    if (!listEl) return;

    if (!state.transactions.length) {
      listEl.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 36px; color: var(--text-muted);">Chưa có biến động số dư nào.</td></tr>';
      return;
    }

    listEl.innerHTML = '';
    state.transactions.forEach(tx => {
      const tr = document.createElement('tr');
      const isPlus = tx.amount > 0;
      const typeText = tx.type === 'deposit' ? 'Nạp tiền ví' : (tx.type === 'checkin' ? 'Điểm danh' : (tx.type === 'refund' ? 'Hoàn tiền' : 'Thanh toán'));
      const amountClass = isPlus ? 'hub-tx-amount-plus' : 'hub-tx-amount-minus';
      const amountPrefix = isPlus ? '+' : '';

      tr.innerHTML = `
        <td><i class="fa-regular fa-clock"></i> ${formatDateTime(tx.created_at)}</td>
        <td><span style="font-weight: 700; color: #fff;">${esc(typeText)}</span></td>
        <td class="${amountClass}">${amountPrefix}${formatVND(tx.amount)}</td>
        <td style="color: var(--brand-cyan);">${formatVND(tx.balance_after)}</td>
        <td style="font-size: 0.8125rem; color: var(--text-secondary);">${esc(tx.description || '—')}</td>
      `;
      listEl.appendChild(tr);
    });
  }

  // 3. VOUCHERS SECTION
  async function loadVouchers() {
    const grid = document.getElementById('hubVouchersList');
    if (!grid) return;
    grid.innerHTML = '<div class="hub-skeleton" style="height: 120px;"></div>';

    const client = window.supabaseClient;
    if (!client) return;

    try {
      const { data, error } = await client
        .from('vouchers')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      state.vouchers = data || [];
      renderVouchers();
    } catch (err) {
      console.error('Lỗi tải voucher:', err);
      grid.innerHTML = '<div class="hub-empty-card"><div class="hub-empty-text">Chưa thể tải danh sách voucher.</div></div>';
    }
  }

  function renderVouchers() {
    const grid = document.getElementById('hubVouchersList');
    if (!grid) return;

    if (!state.vouchers.length) {
      grid.innerHTML = '<div class="hub-empty-card"><div class="hub-empty-icon"><i class="fa-solid fa-ticket"></i></div><div class="hub-empty-text">Hiện tại không có voucher khả dụng.</div></div>';
      return;
    }

    grid.innerHTML = '';
    state.vouchers.forEach(v => {
      const card = document.createElement('div');
      card.className = 'hub-voucher-card';

      const discountLabel = v.discount_percent ? `GIẢM ${v.discount_percent}%` : `GIẢM ${formatVND(v.discount_amount)}`;
      const minOrderText = `Đơn tối thiểu: ${formatVND(v.min_order)}`;
      const expiryText = `HSD: ${formatDate(v.expires_at)}`;

      card.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
          <div class="hub-voucher-discount">${esc(discountLabel)}</div>
          <span style="font-size: 0.6875rem; padding: 2px 8px; border-radius: 9999px; background: rgba(16, 185, 129, 0.15); color: #34d399; font-weight: 700;">${esc(v.status)}</span>
        </div>
        <div style="font-weight: 700; color: #fff; font-size: 0.9375rem;">${esc(v.title)}</div>
        <div class="hub-voucher-condition">${esc(v.description || '')}<br><span style="color: var(--text-muted); font-size: 0.75rem;">${esc(minOrderText)} • ${esc(expiryText)}</span></div>
        <div class="hub-voucher-footer">
          <span class="hub-voucher-code">${esc(v.code)}</span>
          <button class="hub-order-btn-view" onclick="window.copyToClipboard('${esc(v.code)}', 'Đã copy mã voucher ${esc(v.code)}!')">
            <i class="fa-regular fa-copy"></i> Copy
          </button>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  // 4. GAME ACCOUNTS SECTION
  async function loadGameAccounts() {
    const grid = document.getElementById('hubGameAccountsList');
    if (!grid) return;
    grid.innerHTML = '<div class="hub-skeleton" style="height: 120px;"></div>';

    const client = window.supabaseClient;
    if (!client || !state.user) return;

    try {
      const { data, error } = await client
        .from('user_game_accounts')
        .select('*')
        .eq('user_id', state.user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      state.gameAccounts = data || [];
      renderGameAccounts();
    } catch (err) {
      console.error('Lỗi tải danh bạ game:', err);
      grid.innerHTML = '<div class="hub-empty-card"><div class="hub-empty-text">Chưa thể tải danh bạ game.</div></div>';
    }
  }

  function renderGameAccounts() {
    const grid = document.getElementById('hubGameAccountsList');
    if (!grid) return;

    if (!state.gameAccounts.length) {
      grid.innerHTML = `
        <div class="hub-empty-card" style="grid-column: 1 / -1;">
          <div class="hub-empty-icon"><i class="fa-solid fa-gamepad"></i></div>
          <div class="hub-empty-text">Bạn chưa lưu tài khoản game nào vào danh bạ.</div>
          <button class="hub-empty-action" onclick="window.openAddGameAccountModal()">
            <i class="fa-solid fa-plus"></i> Thêm tài khoản game ngay
          </button>
        </div>
      `;
      return;
    }

    grid.innerHTML = '';
    state.gameAccounts.forEach(acc => {
      const card = document.createElement('div');
      card.className = 'hub-game-acc-card';
      card.innerHTML = `
        <div class="hub-game-acc-head">
          <span class="hub-game-acc-title"><i class="fa-solid fa-gamepad" style="color: var(--brand-cyan);"></i> ${esc(acc.game)}</span>
          <button style="background: none; border: none; color: #f87171; cursor: pointer; padding: 4px;" onclick="window.deleteGameAccount('${acc.id}')" title="Xóa">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </div>
        <div class="hub-game-acc-details">
          <div class="hub-game-acc-row"><span>UID:</span><span style="display:inline-flex;align-items:center;gap:6px;"><strong style="color: #70dce5;">${esc(acc.uid)}</strong><button type="button" class="hub-order-btn-view" style="padding:2px 8px;font-size:0.72rem;" data-copy-uid="${esc(acc.uid)}">Copy</button></span></div>
          <div class="hub-game-acc-row"><span>Server:</span><span>${esc(acc.server)}</span></div>
          <div class="hub-game-acc-row"><span>Nickname:</span><span>${esc(acc.nickname)}</span></div>
          ${acc.notes ? `<div class="hub-game-acc-row"><span>Ghi chú:</span><span>${esc(acc.notes)}</span></div>` : ''}
        </div>
      `;
      card.querySelector('[data-copy-uid]')?.addEventListener('click', (e) => {
        window.copyToClipboard(e.currentTarget.getAttribute('data-copy-uid') || '', 'Đã sao chép UID!');
      });
      grid.appendChild(card);
    });
  }

  window.openAddGameAccountModal = () => openModal('hubAddGameAccountModal');

  window.deleteGameAccount = async (id) => {
    if (!confirm('Bạn có chắc muốn xóa tài khoản này khỏi danh bạ?')) return;
    const client = window.supabaseClient;
    try {
      const { error } = await client.from('user_game_accounts').delete().eq('id', id).eq('user_id', state.user.id);
      if (error) throw error;
      showToast('Đã xóa tài khoản game!', 'success');
      loadGameAccounts();
    } catch (err) {
      showToast('Lỗi khi xóa: ' + err.message, 'error');
    }
  };

  // Event Listeners Setup
  function initEventListeners() {
    // Top bar & Sidebar Action Buttons
    document.querySelectorAll('[data-open-deposit]').forEach(btn => {
      btn.addEventListener('click', () => openModal('hubDepositModal'));
    });

    if (new URLSearchParams(window.location.search).get('open') === 'deposit') {
      openModal('hubDepositModal');
    }

    document.querySelectorAll('[data-hub-logout]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!(typeof window.showNamcumzConfirm === 'function' ? await window.showNamcumzConfirm('Bạn có chắc chắn muốn đăng xuất khỏi tài khoản?', { title: 'ĐĂNG XUẤT TÀI KHOẢN', okText: 'ĐĂNG XUẤT', cancelText: 'Ở LẠI' }) : confirm('Bạn có chắc muốn đăng xuất?'))) return;
        btn.disabled = true;
        try {
          await window.supabaseClient.auth.signOut();
          window.location.href = '/login.html';
        } catch (_) {
          window.location.href = '/';
        }
      });
    });

    // Checkin Button Action
    const checkinBtn = document.getElementById('hubCheckinBtn');
    if (checkinBtn) {
      checkinBtn.addEventListener('click', async () => {
        if (state.checkin.checked_in_today) return;
        checkinBtn.disabled = true;
        checkinBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang điểm danh...';

        try {
          const client = window.supabaseClient;
          const res = await window.OrderAPI.claimDailyCheckin(client, state.user.id);
          if (res.success) {
            showToast(res.message || 'Điểm danh thành công +500đ', 'success');
            await loadProfileSummary();
          } else if (res.already_checked_in) {
            showToast(res.message || 'Bạn đã điểm danh hôm nay rồi', 'error');
            checkinBtn.disabled = true;
            checkinBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Đã điểm danh hôm nay';
          } else {
            showToast(res.message || 'Tài khoản chưa đủ điều kiện điểm danh.', 'error');
            checkinBtn.disabled = false;
            checkinBtn.innerHTML = `<i class="fa-solid fa-gift"></i> ĐIỂM DANH NHẬN ${state.checkin.reward_amount}Đ`;
          }
        } catch (err) {
          showToast(err.message || 'Lỗi điểm danh!', 'error');
          checkinBtn.disabled = false;
          checkinBtn.innerHTML = `<i class="fa-solid fa-gift"></i> ĐIỂM DANH NHẬN ${state.checkin.reward_amount}Đ`;
        }
      });
    }

    // Modal Close Buttons
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => {
        const modalId = btn.getAttribute('data-close-modal');
        closeModal(modalId);
      });
    });

    // Preset Amount & Deposit Creation Flow
    initDepositModalEvents();

    // Add Game Account Form Submission
    const addGameForm = document.getElementById('hubAddGameAccountForm');
    if (addGameForm) {
      addGameForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const game = document.getElementById('gameSelect')?.value;
        const uid = document.getElementById('gameUidInput')?.value.trim();
        const server = document.getElementById('gameServerSelect')?.value;
        const nickname = document.getElementById('gameNicknameInput')?.value.trim();
        const notes = document.getElementById('gameNotesInput')?.value.trim();

        if (!game || !uid || !server || !nickname) {
          showToast('Vui lòng điền đầy đủ thông tin game, server, UID và nickname.', 'error');
          return;
        }

        const submitBtn = addGameForm.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang lưu...';

        try {
          const client = window.supabaseClient;
          const { error } = await client.from('user_game_accounts').insert({
            user_id: state.user.id,
            game,
            uid,
            server,
            nickname,
            notes
          });
          if (error) throw error;

          showToast('Đã thêm tài khoản game vào danh bạ!', 'success');
          closeModal('hubAddGameAccountModal');
          addGameForm.reset();
          loadGameAccounts();
        } catch (err) {
          showToast('Lỗi khi thêm: ' + err.message, 'error');
        } finally {
          submitBtn.disabled = false;
          submitBtn.innerHTML = 'Thêm tài khoản';
        }
      });
    }

    // Update Profile Form
    const profileForm = document.getElementById('hubSettingsProfileForm');
    if (profileForm) {
      profileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('settingsDisplayName')?.value.trim();
        const bio = document.getElementById('settingsBio')?.value.trim();
        const phone = document.getElementById('settingsPhone')?.value.trim();
        const avatar = document.getElementById('settingsAvatarUrl')?.value.trim();

        if (!name) {
          showToast('Tên hiển thị không được để trống.', 'error');
          return;
        }
        if (!isSafeAvatarUrl(avatar)) {
          showToast('Link avatar chỉ hỗ trợ ảnh trong kho Genshin hoặc đường dẫn HTTPS hợp lệ.', 'error');
          return;
        }

        const btn = profileForm.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang lưu...';

        try {
          const client = window.supabaseClient;
          const { error } = await client.from('user_roles').update({
            display_name: name,
            bio,
            avatar_url: avatar
          }).eq('id', state.user.id);

          if (error) throw error;

          if (phone) {
            await client.auth.updateUser({ data: { phone } });
          }

          if (state.profile) state.profile.avatar_url = avatar || '';
          applyAvatarToDom(avatar || '');
          showToast('Cập nhật hồ sơ thành công!', 'success');
          await loadProfileSummary();
        } catch (err) {
          showToast('Lỗi cập nhật: ' + err.message, 'error');
        } finally {
          btn.disabled = false;
          btn.innerHTML = 'Lưu thay đổi hồ sơ';
        }
      });
    }

    // Change Password Form
    const passwordForm = document.getElementById('hubSettingsPasswordForm');
    if (passwordForm) {
      passwordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const newPass = document.getElementById('settingsNewPassword')?.value;
        const confirmPass = document.getElementById('settingsConfirmPassword')?.value;

        if (!newPass || newPass.length < 6) {
          showToast('Mật khẩu mới phải có ít nhất 6 ký tự.', 'error');
          return;
        }
        if (newPass !== confirmPass) {
          showToast('Mật khẩu xác nhận không khớp.', 'error');
          return;
        }

        const btn = passwordForm.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang đổi...';

        try {
          const client = window.supabaseClient;
          const { error } = await client.auth.updateUser({ password: newPass });
          if (error) throw error;
          showToast('Đổi mật khẩu thành công!', 'success');
          passwordForm.reset();
        } catch (err) {
          showToast('Lỗi đổi mật khẩu: ' + err.message, 'error');
        } finally {
          btn.disabled = false;
          btn.innerHTML = 'Cập nhật mật khẩu mới';
        }
      });
    }

    initAvatarPicker();
  }

  // Deposit Modal Event Binding (Extracted to prevent duplicate global listeners)
  function initDepositModalEvents() {
    document.querySelectorAll('.hub-deposit-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-amount');
        const input = document.getElementById('depositCustomAmount');
        if (input) input.value = val;
      });
    });

    const createDepositBtn = document.getElementById('hubBtnCreateDeposit');
    if (createDepositBtn) {
      createDepositBtn.addEventListener('click', async () => {
        const input = document.getElementById('depositCustomAmount');
        const amount = Number(input?.value || 0);
        if (!amount || amount < 10000) {
          showToast('Số tiền nạp tối thiểu là 10.000đ', 'error');
          return;
        }

        createDepositBtn.disabled = true;
        createDepositBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang tạo mã VietQR...';

        try {
          const client = window.supabaseClient;
          const depositOrder = await window.OrderAPI.createDeposit(client, state.user.id, amount);
          renderDepositPaymentScreen(depositOrder);
        } catch (err) {
          showToast(err.message || 'Không thể tạo đơn nạp ví.', 'error');
          createDepositBtn.disabled = false;
          createDepositBtn.innerHTML = '<i class="fa-solid fa-bolt"></i> Tạo mã nạp VietQR';
        }
      });
    }
  }

  // Render VietQR Payment in Deposit Modal
  function renderDepositPaymentScreen(order) {
    const body = document.getElementById('hubDepositModalBody');
    if (!body) return;

    const bankConfig = window.NAMCUMZ_CONFIG?.bank || {
      bankBin: '970403',
      bankName: 'Sacombank (VietQR Napas 247)',
      bankCode: 'Sacombank',
      accountNumber: '79202012546',
      accountName: 'NGUYEN HOANG NAM',
      qrImageUrl: ''
    };

    const rawRef = String(order.payment_reference || order.order_code || '').trim();
    const transferContent = /^NCZ/i.test(rawRef) ? rawRef : `NCZ ${rawRef}`;

    let dynamicQrUrl = '';
    if (window.PaymentProvider?.VietQR) {
      dynamicQrUrl = window.PaymentProvider.VietQR.generateQuickLink({
        bankBin: bankConfig.bankBin,
        accountNumber: bankConfig.accountNumber,
        accountName: bankConfig.accountName,
        amount: order.amount,
        transferContent: transferContent
      });
    } else {
      dynamicQrUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankConfig.bankBin)}-${encodeURIComponent(bankConfig.accountNumber)}-compact2.png?amount=${Math.max(0, Math.round(Number(order.amount) || 0))}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(bankConfig.accountName || '')}`;
    }
    const qrUrl = bankConfig.qrImageUrl || dynamicQrUrl;

    body.innerHTML = `
      <div style="text-align: center; display: flex; flex-direction: column; align-items: center; gap: 14px;">
        <div style="font-size: 0.9375rem; color: #ffb800; font-weight: 700;">
          <i class="fa-solid fa-clock"></i> Quét mã VietQR Sacombank bên dưới (đã tự điền số tiền &amp; nội dung) để tự động cộng ví
        </div>

        <div id="hubDepositQrWrap" style="background: #0b0f1d; padding: 10px; border-radius: 14px; border: 1px solid rgba(112, 220, 229, 0.35); display: inline-block; box-shadow: 0 0 20px rgba(0, 240, 255, 0.22); cursor: pointer;" title="Nhấp để copy nội dung chuyển khoản">
          <img id="hubDepositQrImg" src="${esc(qrUrl)}" alt="VietQR Sacombank Nạp Tiền" style="width: 220px; height: auto; max-height: 360px; object-fit: contain; display: block; border-radius: 10px;">
        </div>

        <div style="width: 100%; background: rgba(10, 14, 26, 0.8); border-radius: 12px; padding: 14px; border: 1px solid rgba(255, 255, 255, 0.08); text-align: left; display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">NGÂN HÀNG</span>
            <span style="font-weight: 700; color: #fff;">${esc(bankConfig.bankName)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">SỐ TÀI KHOẢN</span>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-family: monospace; font-weight: 800; color: #00f0ff;">${esc(bankConfig.accountNumber)}</span>
              <button type="button" id="hubCopyDepositAcc" class="hub-order-btn-view" style="padding: 2px 8px; font-size: 0.75rem;">Copy</button>
            </div>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">CHỦ TÀI KHOẢN</span>
            <span style="font-weight: 700; color: #fff;">${esc(bankConfig.accountName)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">SỐ TIỀN NẠP</span>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-weight: 900; color: #10b981;">${formatVND(order.amount)}</span>
              <button type="button" id="hubCopyDepositAmount" class="hub-order-btn-view" style="padding: 2px 8px; font-size: 0.75rem;">Copy</button>
            </div>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(255, 184, 0, 0.08); padding: 8px; border-radius: 8px; border: 1px dashed rgba(255, 184, 0, 0.3);">
            <div>
              <div style="font-size: 0.75rem; color: #ffb800; font-weight: 700;">NỘI DUNG CHUYỂN KHOẢN (BẮT BUỘC)</div>
              <div style="font-family: monospace; font-weight: 900; color: #ffb800; font-size: 1.1rem;">${esc(transferContent)}</div>
            </div>
            <button type="button" id="hubCopyDepositContent" class="hub-order-btn-view" style="padding: 6px 12px; background: #ffb800; color: #000; font-weight: 800;">Copy</button>
          </div>
        </div>

        <div style="display: flex; gap: 10px; justify-content: center; width: 100%; margin-top: 4px;">
          <a href="/checkout.html?order=${encodeURIComponent(order.order_code)}" target="_blank" rel="noopener" style="color: var(--brand-cyan, #70dce5); font-size: 0.8125rem; font-weight: 700; text-decoration: underline; display: inline-flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-up-right-from-square"></i> Mở trang thanh toán riêng ↗
          </a>
        </div>

        <div id="hubDepositStatusNotice" style="display: flex; align-items: center; gap: 8px; color: var(--brand-cyan); font-size: 0.875rem;">
          <i class="fa-solid fa-spinner fa-spin"></i> Đang chờ hệ thống xác nhận thanh toán tự động...
        </div>
      </div>
    `;

    // Bind copy & QR fallback via DOM listeners (avoid inline JS string interpolation)
    const qrWrap = document.getElementById('hubDepositQrWrap');
    const qrImg = document.getElementById('hubDepositQrImg');
    if (qrWrap) {
      qrWrap.addEventListener('click', () => window.copyToClipboard(transferContent, 'Đã copy nội dung chuyển khoản!'));
    }
    if (qrImg) {
      const renderManualFallback = () => {
        if (!qrWrap) return;
        qrWrap.innerHTML = '<div style="width:220px;padding:18px 12px;color:#cbd5e1;font-size:0.85rem;line-height:1.5;">Không tải được ảnh VietQR.<br>Vui lòng chuyển khoản thủ công theo đúng STK &amp; nội dung bên dưới.</div>';
      };
      qrImg.addEventListener('error', () => {
        if (qrUrl !== dynamicQrUrl && qrImg.getAttribute('src') !== dynamicQrUrl) {
          qrImg.src = dynamicQrUrl;
        } else {
          renderManualFallback();
        }
      });
    }
    const copyAccBtn = document.getElementById('hubCopyDepositAcc');
    if (copyAccBtn) {
      copyAccBtn.addEventListener('click', () => window.copyToClipboard(String(bankConfig.accountNumber || ''), 'Đã copy STK!'));
    }
    const copyAmtBtn = document.getElementById('hubCopyDepositAmount');
    if (copyAmtBtn) {
      copyAmtBtn.addEventListener('click', () => window.copyToClipboard(String(order.amount || ''), 'Đã copy số tiền!'));
    }
    const copyContentBtn = document.getElementById('hubCopyDepositContent');
    if (copyContentBtn) {
      copyContentBtn.addEventListener('click', () => window.copyToClipboard(transferContent, 'Đã copy nội dung!'));
    }

    // Start live polling for deposit confirmation
    startDepositPolling(order);
  }

  function startDepositPolling(order) {
    if (state.depositPollInterval) clearInterval(state.depositPollInterval);

    state.depositPollInterval = setInterval(async () => {
      try {
        const client = window.supabaseClient;
        const info = await window.OrderAPI.getPaymentInfo(client, order.order_code);

        if (info && info.payment_status === 'PAID') {
          clearInterval(state.depositPollInterval);
          state.depositPollInterval = null;

          const notice = document.getElementById('hubDepositStatusNotice');
          if (notice) {
            notice.innerHTML = '<span style="color: #10b981; font-weight: 800;"><i class="fa-solid fa-circle-check"></i> Thanh toán thành công! Tiền đã được nạp vào ví.</span>';
          }

          showToast('Nạp tiền vào ví thành công!', 'success');
          await loadProfileSummary();
          loadTransactions();

          setTimeout(() => {
            closeModal('hubDepositModal');
            resetDepositModal();
          }, 2500);
        }
      } catch (_) {
        // Continue polling
      }
    }, 3000);
  }

  function resetDepositModal() {
    const body = document.getElementById('hubDepositModalBody');
    if (!body) return;
    body.innerHTML = `
      <div style="margin-bottom: 20px;">
        <label class="hub-form-label">Chọn nhanh mức nạp</label>
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px;">
          <button type="button" class="hub-order-btn-view hub-deposit-preset-btn" data-amount="20000">20.000đ</button>
          <button type="button" class="hub-order-btn-view hub-deposit-preset-btn" data-amount="50000">50.000đ</button>
          <button type="button" class="hub-order-btn-view hub-deposit-preset-btn" data-amount="100000">100.000đ</button>
          <button type="button" class="hub-order-btn-view hub-deposit-preset-btn" data-amount="200000">200.000đ</button>
          <button type="button" class="hub-order-btn-view hub-deposit-preset-btn" data-amount="500000">500.000đ</button>
          <button type="button" class="hub-order-btn-view hub-deposit-preset-btn" data-amount="1000000">1.000.000đ</button>
        </div>
        <label class="hub-form-label" for="depositCustomAmount">HOẶC NHẬP SỐ TIỀN TÙY Ý</label>
        <input type="number" id="depositCustomAmount" class="hub-form-input" placeholder="Tối thiểu 10.000" min="10000" step="10000">
      </div>
      <button type="button" class="hub-btn-submit" id="hubBtnCreateDeposit">
        <i class="fa-solid fa-bolt"></i> Tạo mã nạp VietQR
      </button>
    `;
    initDepositModalEvents();
  }

  // Genshin Avatar & Sticker Picker
  const avatarPickerState = {
    initialized: false,
    loaded: false,
    category: 'chars',
    elementFilter: 'all',
    setFilter: 'all',
    stickerCharFilter: 'all',
    query: '',
    pageSize: 60,
    renderedCount: 0,
    filtered: [],
    selectedUrl: '',
    catalog: { chars: [], costumes: [], stickers: [], sets: [] },
    byUrl: new Map()
  };

  function normalizeSearchText(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function buildAvatarCatalog() {
    if (avatarPickerState.loaded) return;
    avatarPickerState.loaded = true;
    const raw = window.GENSHIN_AVATAR_CATALOG || {};
    const base = raw.base || '/assets/images/avatars/genshin/';
    const elementLabels = {
      Pyro: 'Hỏa', Hydro: 'Thủy', Anemo: 'Phong', Electro: 'Lôi',
      Dendro: 'Thảo', Cryo: 'Băng', Geo: 'Nham', Multi: 'Đa nguyên tố', Special: 'Đặc biệt'
    };

    const chars = (raw.chars || []).map(([slug, name, element, rank]) => {
      const url = base + "chars/" + slug + ".webp";
      const item = {
        url,
        name,
        category: 'chars',
        element: element || 'Special',
        rank: Number(rank || 4),
        meta: 'Nhân vật · ' + (elementLabels[element] || element || 'Genshin'),
        searchKey: normalizeSearchText(name + ' ' + slug + ' ' + (element || '') + ' ' + (elementLabels[element] || ''))
      };
      avatarPickerState.byUrl.set(url, item);
      return item;
    });

    const costumes = (raw.costumes || []).map(([slug, name]) => {
      const url = base + "costumes/" + slug + ".webp";
      const item = {
        url,
        name,
        category: 'costumes',
        meta: 'Trang phục chính thức',
        searchKey: normalizeSearchText(name + ' ' + slug + ' trang phuc costume')
      };
      avatarPickerState.byUrl.set(url, item);
      return item;
    });

    const setNames = new Set();
    const stickers = (raw.stickers || []).map(([slug, name, setLabel]) => {
      const url = base + "stickers/" + slug + ".webp";
      const label = setLabel || 'Đặc biệt';
      setNames.add(label);
      const item = {
        url,
        name,
        category: 'stickers',
        setLabel: label,
        meta: 'Sticker Paimon · ' + label,
        searchKey: normalizeSearchText(name + ' ' + label + ' ' + slug + ' sticker')
      };
      avatarPickerState.byUrl.set(url, item);
      return item;
    });

    avatarPickerState.catalog = { chars, costumes, stickers, sets: Array.from(setNames) };

    const cChars = document.getElementById('hubAvatarCatCountChars');
    const cCostumes = document.getElementById('hubAvatarCatCountCostumes');
    const cStickers = document.getElementById('hubAvatarCatCountStickers');
    if (cChars) cChars.textContent = String(chars.length);
    if (cCostumes) cCostumes.textContent = String(costumes.length);
    if (cStickers) cStickers.textContent = String(stickers.length);
  }

  function updateAvatarPreview(url) {
    avatarPickerState.selectedUrl = url || DEFAULT_AVATAR_URL;
    const item = avatarPickerState.byUrl.get(avatarPickerState.selectedUrl);
    const imgEl = document.getElementById('hubAvatarPreviewImg');
    const nameEl = document.getElementById('hubAvatarPreviewName');
    const metaEl = document.getElementById('hubAvatarPreviewMeta');
    if (imgEl) {
      bindAvatarErrorFallback(imgEl);
      imgEl.src = avatarPickerState.selectedUrl;
      imgEl.classList.toggle('hub-avatar-img--sticker', avatarPickerState.selectedUrl.includes('/stickers/'));
    }
    if (nameEl) nameEl.textContent = item ? item.name : 'Avatar tùy chỉnh';
    if (metaEl) metaEl.textContent = item ? item.meta : avatarPickerState.selectedUrl;

    document.querySelectorAll('#hubAvatarGrid .hub-avatar-tile').forEach(tile => {
      tile.classList.toggle('selected', tile.getAttribute('data-avatar-url') === avatarPickerState.selectedUrl);
    });
  }

  function renderAvatarSubfilters() {
    const container = document.getElementById('hubAvatarSubfilters');
    if (!container) return;
    const cat = avatarPickerState.category;

    if (cat === 'chars') {
      const elements = [
        ['all', 'Tất cả'], ['Pyro', 'Hỏa'], ['Hydro', 'Thủy'], ['Anemo', 'Phong'],
        ['Electro', 'Lôi'], ['Dendro', 'Thảo'], ['Cryo', 'Băng'], ['Geo', 'Nham']
      ];
      container.innerHTML = elements.map(([val, label]) =>
        '<button type="button" class="hub-avatar-chip' + (avatarPickerState.elementFilter === val ? ' active' : '') + '" data-avatar-el="' + val + '">' + esc(label) + '</button>'
      ).join('');
      container.querySelectorAll('[data-avatar-el]').forEach(btn => {
        btn.addEventListener('click', () => {
          avatarPickerState.elementFilter = btn.getAttribute('data-avatar-el') || 'all';
          renderAvatarSubfilters();
          renderAvatarGrid(true);
        });
      });
      return;
    }

    if (cat === 'stickers') {
      const popularChars = [
        ['all', 'Tất cả'], ['paimon', 'Paimon'], ['furina', 'Furina'], ['hu tao', 'Hu Tao'],
        ['raiden', 'Raiden'], ['nahida', 'Nahida'], ['zhongli', 'Zhongli'],
        ['ayaka', 'Ayaka'], ['kazuha', 'Kazuha'], ['mavuika', 'Mavuika']
      ];
      const setOptions = ['<option value="all">Tất cả bộ Sticker</option>'].concat(
        avatarPickerState.catalog.sets.map(setName =>
          '<option value="' + esc(setName) + '"' + (avatarPickerState.setFilter === setName ? ' selected' : '') + '>' + esc(setName) + '</option>'
        )
      ).join('');

      container.innerHTML = '<select id="hubAvatarSetSelect" class="hub-avatar-set-select" aria-label="Lọc theo bộ sticker">' + setOptions + '</select>' +
        popularChars.map(([val, label]) =>
          '<button type="button" class="hub-avatar-chip' + (avatarPickerState.stickerCharFilter === val ? ' active' : '') + '" data-sticker-char="' + esc(val) + '">' + esc(label) + '</button>'
        ).join('');

      const selectEl = document.getElementById('hubAvatarSetSelect');
      if (selectEl) {
        selectEl.addEventListener('change', () => {
          avatarPickerState.setFilter = selectEl.value || 'all';
          renderAvatarGrid(true);
        });
      }
      container.querySelectorAll('[data-sticker-char]').forEach(btn => {
        btn.addEventListener('click', () => {
          avatarPickerState.stickerCharFilter = btn.getAttribute('data-sticker-char') || 'all';
          renderAvatarSubfilters();
          renderAvatarGrid(true);
        });
      });
      return;
    }

    container.innerHTML = '<span style="font-size:0.78rem;color:#94a3b8;">28 trang phục nhân vật chính thức trong Genshin Impact.</span>';
  }

  function filterAvatarItems() {
    const cat = avatarPickerState.category;
    const list = avatarPickerState.catalog[cat] || [];
    const q = normalizeSearchText(avatarPickerState.query.trim());
    return list.filter(item => {
      if (cat === 'chars' && avatarPickerState.elementFilter !== 'all' && item.element !== avatarPickerState.elementFilter && item.element !== 'Multi') return false;
      if (cat === 'stickers') {
        if (avatarPickerState.setFilter !== 'all' && item.setLabel !== avatarPickerState.setFilter) return false;
        if (avatarPickerState.stickerCharFilter !== 'all' && !item.searchKey.includes(avatarPickerState.stickerCharFilter)) return false;
      }
      if (q && !item.searchKey.includes(q)) return false;
      return true;
    });
  }

  function renderAvatarGrid(reset) {
    const grid = document.getElementById('hubAvatarGrid');
    const countEl = document.getElementById('hubAvatarResultCount');
    const loadMoreWrap = document.getElementById('hubAvatarLoadMoreWrap');
    const loadMoreBtn = document.getElementById('hubAvatarLoadMoreBtn');
    if (!grid) return;

    if (reset) {
      avatarPickerState.filtered = filterAvatarItems();
      avatarPickerState.renderedCount = 0;
      grid.innerHTML = '';
    }

    const total = avatarPickerState.filtered.length;
    if (!total) {
      grid.innerHTML = '<div class="hub-avatar-empty">Không tìm thấy icon hoặc sticker phù hợp. Hãy thử từ khóa khác (VD: Furina, Paimon, Ayaka...).</div>';
      if (countEl) countEl.textContent = '0 mục';
      if (loadMoreWrap) loadMoreWrap.hidden = true;
      return;
    }

    const start = avatarPickerState.renderedCount;
    const end = Math.min(total, start + avatarPickerState.pageSize);
    const slice = avatarPickerState.filtered.slice(start, end);
    avatarPickerState.renderedCount = end;

    const frag = document.createDocumentFragment();
    slice.forEach(item => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hub-avatar-tile' + (item.url === avatarPickerState.selectedUrl ? ' selected' : '');
      btn.setAttribute('data-avatar-url', item.url);
      btn.title = item.name + ' (' + item.meta + ')';

      const img = document.createElement('img');
      img.className = 'hub-avatar-tile-img' + (item.category === 'stickers' ? ' is-sticker' : '');
      img.src = item.url;
      img.alt = item.name;
      img.loading = 'lazy';
      img.decoding = 'async';

      const label = document.createElement('span');
      label.className = 'hub-avatar-tile-name';
      label.textContent = item.name;

      btn.appendChild(img);
      btn.appendChild(label);
      btn.addEventListener('click', () => updateAvatarPreview(item.url));
      btn.addEventListener('dblclick', () => { updateAvatarPreview(item.url); savePickedAvatar(); });
      frag.appendChild(btn);
    });
    grid.appendChild(frag);

    if (countEl) countEl.textContent = 'Hiển thị ' + avatarPickerState.renderedCount + ' / ' + total;
    if (loadMoreWrap && loadMoreBtn) {
      const remaining = total - avatarPickerState.renderedCount;
      loadMoreWrap.hidden = remaining <= 0;
      if (remaining > 0) loadMoreBtn.textContent = "Xem thêm (" + remaining + " mục còn lại)";
    }
  }

  async function savePickedAvatar() {
    const selectedUrl = avatarPickerState.selectedUrl || DEFAULT_AVATAR_URL;
    if (!isSafeAvatarUrl(selectedUrl)) {
      showToast('Đường dẫn avatar không hợp lệ.', 'error');
      return;
    }

    const applyBtn = document.getElementById('hubAvatarApplyBtn');
    const origHtml = applyBtn ? applyBtn.innerHTML : '';
    if (applyBtn) {
      applyBtn.disabled = true;
      applyBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang lưu...';
    }

    try {
      const client = window.supabaseClient;
      if (client && state.user && state.user.id) {
        const { error } = await client.from('user_roles').update({ avatar_url: selectedUrl }).eq('id', state.user.id);
        if (error) throw error;
      }
      if (state.profile) state.profile.avatar_url = selectedUrl;
      applyAvatarToDom(selectedUrl);
      closeModal('hubAvatarPickerModal');
      showToast('Đã cập nhật avatar mới!', 'success');
    } catch (err) {
      showToast('Lỗi lưu avatar: ' + (err?.message || 'Không xác định'), 'error');
    } finally {
      if (applyBtn) {
        applyBtn.disabled = false;
        applyBtn.innerHTML = origHtml || '<i class="fa-solid fa-check"></i> Áp dụng avatar này';
      }
    }
  }

  function resetAvatarPickerForOpen() {
    buildAvatarCatalog();
    const currentUrl = (state.profile && state.profile.avatar_url && isSafeAvatarUrl(state.profile.avatar_url))
      ? state.profile.avatar_url
      : DEFAULT_AVATAR_URL;
    const cat = currentUrl.includes('/stickers/') ? 'stickers' : (currentUrl.includes('/costumes/') ? 'costumes' : 'chars');
    avatarPickerState.category = cat;
    avatarPickerState.elementFilter = 'all';
    avatarPickerState.setFilter = 'all';
    avatarPickerState.stickerCharFilter = 'all';
    avatarPickerState.query = '';
    const searchInput = document.getElementById('hubAvatarSearch');
    if (searchInput) searchInput.value = '';
    document.querySelectorAll('[data-avatar-cat]').forEach(t => {
      const active = t.getAttribute('data-avatar-cat') === cat;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    updateAvatarPreview(currentUrl);
    renderAvatarSubfilters();
    renderAvatarGrid(true);
  }

  function openAvatarPickerModal() {
    openModal('hubAvatarPickerModal');
  }

  function initAvatarPicker() {
    if (avatarPickerState.initialized) return;
    avatarPickerState.initialized = true;

    document.querySelectorAll('[data-open-avatar-picker]').forEach(el => {
      el.addEventListener('click', (e) => { e.stopPropagation(); openAvatarPickerModal(); });
      if (el.getAttribute('role') === 'button') {
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAvatarPickerModal(); }
        });
      }
    });

    document.querySelectorAll('[data-avatar-cat]').forEach(tab => {
      tab.addEventListener('click', () => {
        const cat = tab.getAttribute('data-avatar-cat') || 'chars';
        avatarPickerState.category = cat;
        document.querySelectorAll('[data-avatar-cat]').forEach(t => {
          const active = t.getAttribute('data-avatar-cat') === cat;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        renderAvatarSubfilters();
        renderAvatarGrid(true);
      });
    });

    const searchInput = document.getElementById('hubAvatarSearch');
    if (searchInput) {
      let timer = null;
      searchInput.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          avatarPickerState.query = searchInput.value || '';
          renderAvatarGrid(true);
        }, 140);
      });
    }

    const loadMoreBtn = document.getElementById('hubAvatarLoadMoreBtn');
    if (loadMoreBtn) loadMoreBtn.addEventListener('click', () => renderAvatarGrid(false));

    const applyBtn = document.getElementById('hubAvatarApplyBtn');
    if (applyBtn) applyBtn.addEventListener('click', savePickedAvatar);

    const resetDefaultBtn = document.getElementById('hubResetDefaultAvatarBtn');
    if (resetDefaultBtn) {
      resetDefaultBtn.addEventListener('click', async () => {
        resetDefaultBtn.disabled = true;
        try {
          const client = window.supabaseClient;
          if (client && state.user && state.user.id) {
            const { error } = await client.from('user_roles').update({ avatar_url: DEFAULT_AVATAR_URL }).eq('id', state.user.id);
            if (error) throw error;
          }
          if (state.profile) state.profile.avatar_url = DEFAULT_AVATAR_URL;
          applyAvatarToDom(DEFAULT_AVATAR_URL);
          showToast('Đã đặt lại avatar mặc định (Paimon)!', 'success');
        } catch (err) {
          showToast('Lỗi đặt lại avatar: ' + (err?.message || 'Không xác định'), 'error');
        } finally {
          resetDefaultBtn.disabled = false;
        }
      });
    }

    const settingsAvatarInput = document.getElementById('settingsAvatarUrl');
    if (settingsAvatarInput) {
      settingsAvatarInput.addEventListener('input', () => {
        const val = settingsAvatarInput.value.trim();
        const preview = document.getElementById('settingsAvatarPreview');
        if (preview) preview.src = (val && isSafeAvatarUrl(val)) ? val : DEFAULT_AVATAR_URL;
      });
    }
  }

  // Modal Open / Close Helpers
  function openModal(modalId) {
    if (modalId === 'hubAvatarPickerModal') {
      resetAvatarPickerForOpen();
    }
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active');
      document.body.style.overflow = 'hidden';
      if (!modal._hasBackdropListener) {
        modal._hasBackdropListener = true;
        modal.addEventListener('click', (e) => {
          if (e.target === modal) closeModal(modalId);
        });
      }
    }
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('active');
      document.body.style.overflow = '';
      if (modalId === 'hubDepositModal' && state.depositPollInterval) {
        clearInterval(state.depositPollInterval);
        state.depositPollInterval = null;
        resetDepositModal();
      }
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const activeModal = document.querySelector('.hub-modal-overlay.active');
      if (activeModal) closeModal(activeModal.id);
    }
  });

  window.openModal = openModal;
  window.closeModal = closeModal;

})();
