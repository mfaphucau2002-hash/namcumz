
let currentQuantity = 1;

window.changeQuantity = function(delta) {
    currentQuantity = 1;
    const disp = document.getElementById('qtyDisplay');
    if (disp) disp.textContent = currentQuantity;
    updateCart();
};

window.togglePasswordVisibility = function() {
    const input = document.getElementById('formPassword');
    const icon = document.getElementById('pwdEyeIcon');
    if (!input) return;
    if (input.type === 'password') {
        input.type = 'text';
        if (icon) icon.className = 'fas fa-eye';
    } else {
        input.type = 'password';
        if (icon) icon.className = 'fas fa-eye-slash';
    }
};

window.toggleDescExpand = function(btn) {
    const col = document.getElementById('descCollapsible');
    if (!col) return;
    if (col.style.display === 'none' || !col.style.display) {
        col.style.display = 'block';
        if (btn) btn.innerHTML = 'Thu gọn <i class="fas fa-chevron-up"></i>';
    } else {
        col.style.display = 'none';
        if (btn) btn.innerHTML = 'Xem tất cả <i class="fas fa-chevron-down"></i>';
    }
};

window.addToCartClick = function() {
    if (!currentSelectedPackage?.id) {
        alert('Vui lòng chọn một gói nạp trước khi thêm vào giỏ hàng.');
        return;
    }
    alert(`Đã thêm gói "${currentSelectedPackage.name}" (Số lượng: ${currentQuantity}) vào giỏ hàng!`);
};

async function loadSavedAccounts() {
    const select = document.getElementById('savedAccountSelect');
    if (!select || !supabaseClient || !window.currentUser?.id) return;
    try {
        const { data, error } = await supabaseClient
            .from('user_game_accounts')
            .select('*')
            .eq('user_id', window.currentUser.id);
        if (!error && data && data.length) {
            select.innerHTML = '<option value="">-- Chọn tài khoản / UID đã lưu --</option>';
            data.forEach(acc => {
                const uidLabel = acc.uid || acc.ingame_name || '';
                const nickLabel = acc.nickname || acc.account_identifier || acc.game || 'Tài khoản';
                const opt = document.createElement('option');
                opt.value = JSON.stringify(acc);
                opt.textContent = uidLabel
                    ? `${nickLabel} — UID: ${uidLabel} (${acc.server || 'Asia'})`
                    : `${nickLabel} (${acc.server || 'Asia'})`;
                select.appendChild(opt);
            });
        }
    } catch (_) {}
}

window.onSavedAccountSelect = function(sel) {
    if (!sel || !sel.value) return;
    try {
        const acc = JSON.parse(sel.value);
        if (acc.account_identifier) {
            const userInp = document.getElementById('formUsername');
            if (userInp && !userInp.value) userInp.value = acc.account_identifier;
        }
        const savedUid = acc.uid || acc.ingame_name || '';
        if (savedUid) {
            const uidInp = document.getElementById('formUID');
            if (uidInp) uidInp.value = savedUid;
        }
        if (acc.server) {
            const srvInp = document.getElementById('formServer');
            if (srvInp) srvInp.value = acc.server;
        }
    } catch (_) {}
};

/**
 * NAP GAME LOGIC - NAMCUMZ (V3 - Login Top-up Only)
 * 2-page: Catalog (napgame.html) + Detail (napgame-detail.html)
 */

const ZALO_LINK = 'https://zalo.me/0763550673';

// ==========================================
// 1. GAME DATA
// ==========================================
const GAMES_CATALOG = {
    featured: [
        { id: 'genshin',     name: 'Genshin Impact',                   image: 'assets/images/store/caythue_genshin.png',        badge: 'Nạp Login', badgeCls: 'ng-badge-login' },
        { id: 'hsr',         name: 'Honkai Star Rail',                 image: 'assets/images/store/nap_hsr.webp',               badge: 'Nạp Login', badgeCls: 'ng-badge-login' },
        { id: 'wuwa',        name: 'Wuthering Waves',                  image: 'assets/images/store/nap_wuwa_login.webp',        badge: 'Nạp Login', badgeCls: 'ng-badge-login' },
        { id: 'zzz',         name: 'Zenless Zone Zero',                image: 'assets/images/store/nap_zzz.webp',               badge: 'Nạp Login', badgeCls: 'ng-badge-login' },
        { id: 'gfl2',        name: "Girls' Frontline 2: Exilium",      image: 'assets/images/store/nap_gfl2.webp',              badge: 'Nạp Login', badgeCls: 'ng-badge-login' },
        { id: 'endfield',    name: 'Arknights: Endfield',              image: 'assets/images/store/nap_endfield.webp',          badge: 'Nạp Login', badgeCls: 'ng-badge-login' },
        { id: 'wwm',         name: 'Where Winds Meet',                 image: 'assets/images/store/nap_where_winds_meet.webp',  badge: 'Nạp Login', badgeCls: 'ng-badge-login' },
        { id: 'reverse1999', name: 'Reverse: 1999',                    image: 'assets/images/store/nap_reverse1999.webp',       badge: 'Nạp Login', badgeCls: 'ng-badge-login' },
        { id: 'nte',         name: 'Neverness to Everness',            image: 'assets/images/store/nap_nte.webp',               badge: 'Nạp Login', badgeCls: 'ng-badge-login' },
        { id: 'daula',       name: 'Đấu La Đại Lục: Thế Giới Săn Hồn', image: 'assets/images/store/nap_daula.webp',             badge: 'Nạp Login', badgeCls: 'ng-badge-login' },
        { id: 'umamusume',   name: 'Umamusume: Pretty Derby',          image: 'assets/images/store/nap_umamusume.webp',         badge: 'Nạp Login', badgeCls: 'ng-badge-login' }
    ]
};
const GAME_INFO = {
    'genshin':           { name: 'Genshin Impact',                   icon: 'assets/images/games/genshin_icon.webp',     card: 'assets/images/store/caythue_genshin.png',       type: 'login' },
    'genshin-login':     { name: 'Genshin Impact',                   icon: 'assets/images/games/genshin_icon.webp',     card: 'assets/images/store/caythue_genshin.png',       type: 'login' },
    'hsr':               { name: 'Honkai Star Rail',                 icon: 'assets/images/games/hsr_icon.webp',         card: 'assets/images/store/nap_hsr.webp',              type: 'login' },
    'hsr-login':         { name: 'Honkai Star Rail',                 icon: 'assets/images/games/hsr_icon.webp',         card: 'assets/images/store/nap_hsr.webp',              type: 'login' },
    'wuwa':              { name: 'Wuthering Waves',                  icon: 'assets/images/store/nap_wuwa_login.webp',        card: 'assets/images/store/nap_wuwa_login.webp',       type: 'login' },
    'wuwa-login':        { name: 'Wuthering Waves',                  icon: 'assets/images/store/nap_wuwa_login.webp',        card: 'assets/images/store/nap_wuwa_login.webp',       type: 'login' },
    'zzz':               { name: 'Zenless Zone Zero',                icon: 'assets/images/games/zzz_icon.webp',         card: 'assets/images/store/nap_zzz.webp',              type: 'login' },
    'zzz-login':         { name: 'Zenless Zone Zero',                icon: 'assets/images/games/zzz_icon.webp',         card: 'assets/images/store/nap_zzz.webp',              type: 'login' },
    'gfl2':              { name: "Girls' Frontline 2: Exilium",      icon: 'assets/images/games/gfl2_icon.webp',        card: 'assets/images/store/nap_gfl2.webp',             type: 'login' },
    'gfl2-login':        { name: "Girls' Frontline 2: Exilium",      icon: 'assets/images/games/gfl2_icon.webp',        card: 'assets/images/store/nap_gfl2.webp',             type: 'login' },
    'endfield':          { name: 'Arknights: Endfield',              icon: 'assets/images/games/endfield_icon.webp',    card: 'assets/images/store/nap_endfield.webp',         type: 'login' },
    'endfield-login':    { name: 'Arknights: Endfield',              icon: 'assets/images/games/endfield_icon.webp',    card: 'assets/images/store/nap_endfield.webp',         type: 'login' },
    'wwm':               { name: 'Where Winds Meet',                 icon: 'assets/images/games/wwm_icon.webp',         card: 'assets/images/store/nap_where_winds_meet.webp', type: 'login' },
    'wwm-login':         { name: 'Where Winds Meet',                 icon: 'assets/images/games/wwm_icon.webp',         card: 'assets/images/store/nap_where_winds_meet.webp', type: 'login' },
    'reverse1999':       { name: 'Reverse: 1999',                    icon: 'assets/images/games/reverse1999_icon.webp', card: 'assets/images/store/nap_reverse1999.webp',      type: 'login' },
    'reverse1999-login': { name: 'Reverse: 1999',                    icon: 'assets/images/games/reverse1999_icon.webp', card: 'assets/images/store/nap_reverse1999.webp',      type: 'login' },
    'nte':               { name: 'Neverness to Everness',            icon: 'assets/images/games/nte_icon.webp',         card: 'assets/images/store/nap_nte.webp',              type: 'login' },
    'nte-login':         { name: 'Neverness to Everness',            icon: 'assets/images/games/nte_icon.webp',         card: 'assets/images/store/nap_nte.webp',              type: 'login' },
    'daula':             { name: 'Đấu La Đại Lục: Thế Giới Săn Hồn', icon: 'assets/images/games/daula_icon.webp',       card: 'assets/images/store/nap_daula.webp',            type: 'login' },
    'daula-login':       { name: 'Đấu La Đại Lục: Thế Giới Săn Hồn', icon: 'assets/images/games/daula_icon.webp',       card: 'assets/images/store/nap_daula.webp',            type: 'login' },
    'umamusume':         { name: 'Umamusume: Pretty Derby',          icon: 'assets/images/games/umamusume_icon.webp',   card: 'assets/images/store/nap_umamusume.webp',        type: 'login' },
    'umamusume-login':   { name: 'Umamusume: Pretty Derby',          icon: 'assets/images/games/umamusume_icon.webp',   card: 'assets/images/store/nap_umamusume.webp',        type: 'login' },
    'default':           { name: 'Game Top-up',                      icon: 'assets/images/logo.webp',                   card: 'assets/images/logo.webp',                       type: 'login' }
};

const GAME_FORM_CONFIG = {
    genshin: {
        servers: ['Asia', 'America', 'Europe', 'TW/HK/MO'],
        loginMethods: ['Hoyoverse', 'Google', 'Facebook', 'Khác'],
        accountPlaceholder: 'Email / Tài khoản Hoyoverse',
        uidPlaceholder: 'UID Ingame 9-10 số (Bắt buộc để check)',
        uidNumericOnly: true,
        notice: ''
    },
    hsr: {
        servers: ['Asia', 'America', 'Europe', 'TW/HK/MO'],
        loginMethods: ['Hoyoverse', 'Google', 'Facebook', 'Khác'],
        accountPlaceholder: 'Email / Tài khoản Hoyoverse',
        uidPlaceholder: 'UID Ingame 9-10 số (Bắt buộc để check)',
        uidNumericOnly: true,
        notice: 'Hỗ trợ x2 nạp lần đầu như trong game. Shop có thể liên hệ Zalo lấy mã OTP khi đăng nhập.'
    },
    wuwa: {
        servers: ['SEA', 'Asia', 'America', 'Europe', 'TW/HK/MO'],
        loginMethods: ['Kuro Games', 'Google', 'Facebook', 'Apple', 'Khác'],
        accountPlaceholder: 'Email / Tài khoản Kuro Games',
        uidPlaceholder: 'UID Ingame 9-10 số (Bắt buộc để check)',
        uidNumericOnly: true,
        notice: 'Hỗ trợ đầy đủ thẻ tháng, BP, Lunites và gói Skin. Vui lòng giữ Zalo liên hệ nếu cần mã xác minh.'
    },
    zzz: {
        servers: ['Asia', 'America', 'Europe', 'TW/HK/MO'],
        loginMethods: ['Hoyoverse', 'Google', 'Facebook', 'Khác'],
        accountPlaceholder: 'Email / Tài khoản Hoyoverse',
        uidPlaceholder: 'UID Ingame 9-10 số (Bắt buộc để check)',
        uidNumericOnly: true,
        notice: 'Nạp Login HoYoLAB chính thức (không giới hạn 30 ngày), giữ nguyên mốc x2 nạp lần đầu.'
    },
    gfl2: {
        servers: ['Dark Winter (Global)'],
        loginMethods: ['Sunborn', 'Google', 'Facebook', 'Khác'],
        accountPlaceholder: 'Email / Tài khoản Sunborn',
        uidPlaceholder: 'UID hoặc Tên Nhân Vật (Bắt buộc)',
        uidNumericOnly: false,
        notice: 'Áp dụng cho server Dark Winter (Global). Hỗ trợ x2 nạp lần đầu.'
    },
    endfield: {
        servers: ['Asia-Americas/Europe'],
        loginMethods: ['Gryphline', 'Email Gryphline'],
        accountPlaceholder: 'Email liên kết Gryphline',
        uidPlaceholder: 'UID hoặc Tên Nhân Vật',
        uidNumericOnly: false,
        notice: 'Bắt buộc dùng tài khoản Gryphline (Hypergryph). Nếu dùng Google/Facebook hãy liên kết sang Gryphline trước; chưa hỗ trợ PS5.'
    },
    wwm: {
        servers: ['Global'],
        loginMethods: ['NetEase', 'Email NetEase'],
        accountPlaceholder: 'Email hoặc Username NetEase',
        uidPlaceholder: 'Character ID hoặc Tên Nhân Vật',
        uidNumericOnly: false,
        notice: 'Bắt buộc dùng tài khoản NetEase (liên kết Steam/Epic sang NetEase trước). Gói Xếp hàng ưu đãi có thời gian chờ lâu hơn gói Nạp nhanh.'
    },
    reverse1999: {
        servers: ['Global'],
        loginMethods: ['Bluepoch', 'Google', 'Facebook', 'Apple', 'Khác'],
        accountPlaceholder: 'Email / Tài khoản Bluepoch',
        uidPlaceholder: 'UID hoặc Tên Nhân Vật',
        uidNumericOnly: false,
        notice: 'Áp dụng cho server Global. Với các gói nạp $ tùy chọn, vui lòng ghi rõ tên gói trong game ở ô Ghi chú.'
    },
    nte: {
        servers: ['SEA', 'Asia', 'America', 'Europe'],
        loginMethods: ['Email & Mật khẩu', 'Hotta Account'],
        accountPlaceholder: 'Email tài khoản game',
        uidPlaceholder: 'UID hoặc Tên Nhân Vật',
        uidNumericOnly: false,
        notice: 'Chỉ nhận đăng nhập bằng Email & Mật khẩu (nếu dùng Google/FB hãy liên kết qua Setting -> Account -> User Center -> Password); chưa hỗ trợ PS5.'
    },
    daula: {
        servers: ['Vietnam', 'Global', 'Khác'],
        loginMethods: ['Funtap', 'Trực tiếp', 'Google', 'Facebook'],
        accountPlaceholder: 'Tài khoản đăng nhập game',
        uidPlaceholder: 'UID hoặc Tên Nhân Vật',
        uidNumericOnly: false,
        notice: 'Vui lòng ghi rõ tên Server và Quốc gia tạo tài khoản (VN/JP/US...) trong ô Ghi chú để tránh lệch vùng thanh toán.'
    },
    umamusume: {
        servers: ['Steam PC', 'Android', 'iOS'],
        loginMethods: ['Steam', 'Cygames / Trainer ID', 'Link Code'],
        accountPlaceholder: 'Tài khoản Steam hoặc Trainer ID',
        uidPlaceholder: 'Trainer ID (Bắt buộc)',
        uidNumericOnly: false,
        notice: 'Nạp qua Steam PC / Login. Lưu ý: Kim cương/Carats nạp ở nền tảng nào chỉ dùng trên nền tảng đó.'
    }
};

// ============================================================
// BẢNG GIÁ CHÍNH THỨC 11 GAME NẠP LOGIN - NAMCUMZ
// ============================================================
const GAME_PACKAGES = {
    // ---------- 1. GENSHIN IMPACT (GIỮ NGUYÊN GIÁ NAMCUMZ) ----------
    'genshin': [
        { id: '10000000-0000-0000-0000-000000000001', name: 'Không Nguyệt Chúc Phúc (Thẻ Tháng)', price:   85000, img: 'assets/images/games/genshin_welkin_pkg.webp',       tag: 'monthly',    desc: 'Thẻ tháng 30 ngày' },
        { id: '10000000-0000-0000-0000-000000000009', name: 'Nhật Ký Hành Trình Trân Châu',       price:  190000, img: 'assets/images/games/genshin_bp_pearl_pkg.webp',     tag: 'battlepass', desc: 'Nhật Ký Hành Trình' },
        { id: '10000000-0000-0000-0000-000000000010', name: 'Bài Ca Trân Châu',                   price:  380000, img: 'assets/images/games/genshin_bp_hymn_pkg.webp',      tag: 'battlepass', desc: 'Bài Ca Trân Châu' },
        { id: '10000000-0000-0000-0000-000000000002', name: '60 Đá Sáng Thế',                     price:   20000, img: 'assets/images/games/genshin_crystals_60_pkg.webp',  tag: 'topup',      desc: '' },
        { id: '10000000-0000-0000-0000-000000000003', name: '300 + 30 Đá Sáng Thế',               price:   90000, img: 'assets/images/games/genshin_crystals_300_pkg.webp', tag: 'topup',      desc: '' },
        { id: '10000000-0000-0000-0000-000000000004', name: '980 + 110 Đá Sáng Thế',              price:  270000, img: 'assets/images/games/genshin_crystals_980_pkg.webp', tag: 'topup',      desc: '' },
        { id: '10000000-0000-0000-0000-000000000005', name: '1980 + 260 Đá Sáng Thế',             price:  570000, img: 'assets/images/games/genshin_crystals_1980_pkg.webp',tag: 'topup',      desc: '' },
        { id: '10000000-0000-0000-0000-000000000006', name: '3280 + 600 Đá Sáng Thế',             price:  950000, img: 'assets/images/games/genshin_crystals_3280_pkg.webp',tag: 'topup',      desc: '' },
        { id: '10000000-0000-0000-0000-000000000007', name: '6480 + 1600 Đá Sáng Thế',            price: 1850000, img: 'assets/images/games/genshin_crystals_6480_pkg.webp',tag: 'topup',      desc: '' },
        { id: '10000000-0000-0000-0000-000000000008', name: 'FULL PACK GENSHIN IMPACT',           price: 3800000, img: 'assets/images/games/genshin_crystals_all_pkg.webp', tag: 'topup',      desc: 'Trọn bộ tất cả các gói nạp đá' }
    ],
    'genshin-login': 'genshin',

    // ---------- 2. HONKAI STAR RAIL (12 GÓI) ----------
    'hsr': [
        { id: '20000000-0000-0000-0000-000000000001', name: 'Thẻ Tháng (Chứng Nhận Tiếp Tế)',          price:  105000, img: 'assets/images/games/pkg/hsr_monthly.webp', tag: 'monthly',    desc: 'Thẻ tháng 30 ngày' },
        { id: '20000000-0000-0000-0000-000000000008', name: 'Vinh Quang Khách Vô Danh (BP Thường)',     price:  210000, img: 'assets/images/games/pkg/hsr_bp_std.webp',   tag: 'battlepass', desc: 'Battle Pass Thường' },
        { id: '20000000-0000-0000-0000-000000000009', name: 'Huân Chương Khách Vô Danh (BP VIP)',       price:  440000, img: 'assets/images/games/pkg/hsr_bp_vip.webp',   tag: 'battlepass', desc: 'Battle Pass VIP' },
        { id: '20000000-0000-0000-0000-000000000002', name: '60 Mộng Ước Viễn Cổ',                      price:   25000, img: 'assets/images/games/pkg/hsr_60.webp',   tag: 'topup',      desc: '' },
        { id: '20000000-0000-0000-0000-000000000003', name: '300 + 30 Mộng Ước Viễn Cổ',                price:  105000, img: 'assets/images/games/pkg/hsr_300.webp',  tag: 'topup',      desc: '' },
        { id: '20000000-0000-0000-0000-000000000004', name: '980 + 110 Mộng Ước Viễn Cổ',               price:  320000, img: 'assets/images/games/pkg/hsr_980.webp',  tag: 'topup',      desc: '' },
        { id: '20000000-0000-0000-0000-000000000005', name: '1980 + 260 Mộng Ước Viễn Cổ',              price:  635000, img: 'assets/images/games/pkg/hsr_1980.webp', tag: 'topup',      desc: '' },
        { id: '20000000-0000-0000-0000-000000000006', name: '3280 + 600 Mộng Ước Viễn Cổ',              price: 1060000, img: 'assets/images/games/pkg/hsr_3280.webp', tag: 'topup',      desc: '' },
        { id: '20000000-0000-0000-0000-000000000007', name: '6480 + 1600 Mộng Ước Viễn Cổ',             price: 2100000, img: 'assets/images/games/pkg/hsr_6480.webp', tag: 'topup',      desc: '' },
        { id: '20000000-0000-0000-0000-000000000010', name: 'Full Combo Tất Cả Gói Mộng Ước Viễn Cổ',   price: 4250000, img: 'assets/images/games/pkg/hsr_full_combo.webp', tag: 'topup',      desc: 'Trọn bộ 60 → 6480' },
        { id: '20000000-0000-0000-0000-000000000011', name: 'Trợ Giúp Khai Phá + Vé Tàu Ưu Đãi',        price:  135000, img: 'assets/images/games/pkg/hsr_supply_combo.webp', tag: 'topup',      desc: 'Combo Khai Phá' },
        { id: '20000000-0000-0000-0000-000000000012', name: 'Hộp Quà Ưu Đãi Vé Đặc Biệt',               price:  335000, img: 'assets/images/games/pkg/hsr_special_box.webp',   tag: 'topup',      desc: 'Tối đa 2 gói' }
    ],
    'hsr-login': 'hsr',

    // ---------- 3. WUTHERING WAVES (20 GÓI) ----------
    'wuwa': [
        { id: '40000000-0000-0000-0000-000000000001', name: 'Lunite Subscription (Thẻ Tháng)',               price:  105000, img: 'assets/images/games/pkg/wuwa_monthly.webp', tag: 'monthly',    desc: 'Thẻ tháng 30 ngày' },
        { id: '40000000-0000-0000-0000-000000000008', name: 'Insider Channel (BP Thường)',                  price:  210000, img: 'assets/images/games/pkg/wuwa_bp_std.webp', tag: 'battlepass', desc: 'Battle Pass Thường' },
        { id: '40000000-0000-0000-0000-000000000009', name: 'Connoisseur Channel (BP VIP)',                 price:  420000, img: 'assets/images/games/pkg/wuwa_bp_vip.webp', tag: 'battlepass', desc: 'Battle Pass VIP' },
        { id: '40000000-0000-0000-0000-000000000012', name: 'Reprise Bounty (BP Event 5$)',                 price:  105000, img: 'assets/images/games/pkg/wuwa_bp_event.webp', tag: 'battlepass', desc: 'BP Sự kiện' },
        { id: '40000000-0000-0000-0000-000000000002', name: '60 Lunites',                                   price:   25000, img: 'assets/images/games/pkg/wuwa_60.webp',   tag: 'topup',      desc: '' },
        { id: '40000000-0000-0000-0000-000000000003', name: '300 + 30 Lunites',                             price:  105000, img: 'assets/images/games/pkg/wuwa_300.webp',  tag: 'topup',      desc: '' },
        { id: '40000000-0000-0000-0000-000000000004', name: '980 + 110 Lunites',                            price:  315000, img: 'assets/images/games/pkg/wuwa_980.webp',  tag: 'topup',      desc: '' },
        { id: '40000000-0000-0000-0000-000000000005', name: '1980 + 260 Lunites',                           price:  630000, img: 'assets/images/games/pkg/wuwa_1980.webp', tag: 'topup',      desc: '' },
        { id: '40000000-0000-0000-0000-000000000006', name: '3280 + 600 Lunites',                           price: 1050000, img: 'assets/images/games/pkg/wuwa_3280.webp', tag: 'topup',      desc: '' },
        { id: '40000000-0000-0000-0000-000000000007', name: '6480 + 1600 Lunites',                          price: 2050000, img: 'assets/images/games/pkg/wuwa_6480.webp', tag: 'topup',      desc: '' },
        { id: '40000000-0000-0000-0000-000000000010', name: 'Full Combo Tất Cả Các Gói Lunites',            price: 4150000, img: 'assets/images/games/pkg/wuwa_full_combo.webp', tag: 'topup',      desc: 'Trọn bộ 60 → 6480' },
        { id: '40000000-0000-0000-0000-000000000011', name: 'Flaming Sakura (Skin Hiyuki 4$)',              price:   85000, img: 'assets/images/games/pkg/wuwa_skin_flaming_sakura.webp', tag: 'topup',      desc: 'Bundle / Skin' },
        { id: '40000000-0000-0000-0000-000000000013', name: "Jade Steed's Radiant Chest (10$)",             price:  215000, img: 'assets/images/games/pkg/wuwa_jade_radiant.webp', tag: 'topup',      desc: 'Bundle 10$' },
        { id: '40000000-0000-0000-0000-000000000014', name: "Jade Steed's Forging Chest (10$)",             price:  210000, img: 'assets/images/games/pkg/wuwa_jade_forging.webp', tag: 'topup',      desc: 'Bundle 10$' },
        { id: '40000000-0000-0000-0000-000000000015', name: 'Dawn Upon Thorns (Skin Cánh 10$)',            price:  215000, img: 'assets/images/games/pkg/wuwa_skin_wings.webp', tag: 'topup',      desc: 'Skin Cánh 10$' },
        { id: '40000000-0000-0000-0000-000000000016', name: "Shaftpost Yard's Monthly Aid (20$)",           price:  420000, img: 'assets/images/games/pkg/wuwa_monthly_aid.webp', tag: 'topup',      desc: 'Bundle 20$' },
        { id: '40000000-0000-0000-0000-000000000017', name: "Shaftpost Yard's Tuning Collection (20$)",     price:  420000, img: 'assets/images/games/pkg/wuwa_tuning_collection.webp', tag: 'topup',      desc: 'Bundle 20$' },
        { id: '40000000-0000-0000-0000-000000000018', name: 'Voyaging Star Chassis Set (Skin Xe Aemeath 25$)', price: 525000, img: 'assets/images/games/pkg/wuwa_chassis_voyaging.webp', tag: 'topup',    desc: 'Skin Xe 25$' },
        { id: '40000000-0000-0000-0000-000000000019', name: 'Crystal Sky Chassis Set (Skin Xe Hiyuki 25$)', price:  525000, img: 'assets/images/games/pkg/wuwa_chassis_crystal.webp', tag: 'topup',      desc: 'Skin Xe 25$' },
        { id: '40000000-0000-0000-0000-000000000020', name: "Shaftpost Yard's Radiant Chest (30$)",         price:  630000, img: 'assets/images/games/pkg/wuwa_radiant_30.webp', tag: 'topup',      desc: 'Bundle 30$' }
    ],
    'wuwa-login': 'wuwa',

    // ---------- 4. ZENLESS ZONE ZERO (15 GÓI - HOYOLAB LOGIN) ----------
    'zzz': [
        { id: '30000000-0000-0000-0000-000000000001', name: 'Hội Viên Inter-Knot (Thẻ Tháng)',              price:  105000, img: 'assets/images/games/pkg/zzz_monthly.webp', tag: 'monthly',    desc: 'Thẻ tháng 30 ngày' },
        { id: '30000000-0000-0000-0000-000000000008', name: 'Kế Hoạch Trưởng Thành (BP Thường)',            price:  210000, img: 'assets/images/games/pkg/zzz_bp_std.webp', tag: 'battlepass', desc: 'Battle Pass Thường' },
        { id: '30000000-0000-0000-0000-000000000009', name: 'Kế Hoạch Cao Cấp (BP VIP)',                    price:  420000, img: 'assets/images/games/pkg/zzz_bp_vip.webp', tag: 'battlepass', desc: 'Battle Pass VIP' },
        { id: '30000000-0000-0000-0000-000000000002', name: '60 Film Trắng Đen',                            price:   25000, img: 'assets/images/games/pkg/zzz_60.webp',   tag: 'topup',      desc: '' },
        { id: '30000000-0000-0000-0000-000000000003', name: '300 + 30 Film Trắng Đen',                      price:  105000, img: 'assets/images/games/pkg/zzz_300.webp',  tag: 'topup',      desc: '' },
        { id: '30000000-0000-0000-0000-000000000004', name: '980 + 110 Film Trắng Đen',                     price:  315000, img: 'assets/images/games/pkg/zzz_980.webp',  tag: 'topup',      desc: '' },
        { id: '30000000-0000-0000-0000-000000000005', name: '1980 + 260 Film Trắng Đen',                    price:  630000, img: 'assets/images/games/pkg/zzz_1980.webp', tag: 'topup',      desc: '' },
        { id: '30000000-0000-0000-0000-000000000006', name: '3280 + 600 Film Trắng Đen',                    price: 1050000, img: 'assets/images/games/pkg/zzz_3280.webp', tag: 'topup',      desc: '' },
        { id: '30000000-0000-0000-0000-000000000007', name: '6480 + 1600 Film Trắng Đen',                   price: 2050000, img: 'assets/images/games/pkg/zzz_6480.webp', tag: 'topup',      desc: '' },
        { id: '30000000-0000-0000-0000-000000000010', name: 'Full Combo Tất Cả Gói x2 Film Trắng Đen',      price: 4200000, img: 'assets/images/games/pkg/zzz_full_combo.webp', tag: 'topup',      desc: 'Trọn bộ 60 → 6480' },
        { id: '30000000-0000-0000-0000-000000000011', name: 'Phiếu Thưởng Truy Tìm Ánh Sáng (4$)',          price:   85000, img: 'assets/images/games/pkg/zzz_light_voucher.webp', tag: 'topup',      desc: 'Bundle 4$' },
        { id: '30000000-0000-0000-0000-000000000012', name: 'Hộp "Lời Mời Chân Thành"',                     price:  105000, img: 'assets/images/games/pkg/zzz_box_chan_thanh.webp', tag: 'topup',      desc: 'Hộp 5$' },
        { id: '30000000-0000-0000-0000-000000000013', name: 'Hộp "Lời Mời Yêu Thích"',                      price:  210000, img: 'assets/images/games/pkg/zzz_box_yeu_thich.webp', tag: 'topup',      desc: 'Hộp 10$' },
        { id: '30000000-0000-0000-0000-000000000014', name: 'Hộp "Lời Mời Độc Quyền"',                      price:  315000, img: 'assets/images/games/pkg/zzz_box_doc_quyen.webp', tag: 'topup',      desc: 'Hộp 15$' },
        { id: '30000000-0000-0000-0000-000000000015', name: 'Lời Mời Thịnh Cảnh (15$)',                     price:  320000, img: 'assets/images/games/pkg/zzz_thinh_canh.webp', tag: 'topup',      desc: 'Bundle 15$' }
    ],
    'zzz-login': 'zzz',

    // ---------- 5. GIRLS' FRONTLINE 2: EXILIUM (10 GÓI) ----------
    'gfl2': [
        { id: '50000000-0000-0000-0000-000000000001', name: 'Monthly Incremental Contract (2$)',            price:   50000, img: 'assets/images/games/pkg/gfl2_monthly_2.webp', tag: 'monthly',    desc: 'Gói tháng 2$' },
        { id: '50000000-0000-0000-0000-000000000002', name: 'Monthly Crystal Contract (Thẻ Tháng 5$)',      price:  115000, img: 'assets/images/games/pkg/gfl2_monthly_5.webp', tag: 'monthly',    desc: 'Thẻ tháng 30 ngày' },
        { id: '50000000-0000-0000-0000-000000000003', name: "Hunter's Path (BP Thường)",                    price:  230000, img: 'assets/images/games/pkg/gfl2_bp_std.webp', tag: 'battlepass', desc: 'Battle Pass Thường' },
        { id: '50000000-0000-0000-0000-000000000004', name: "Broker's Path (BP VIP)",                       price:  460000, img: 'assets/images/games/pkg/gfl2_bp_vip.webp', tag: 'battlepass', desc: 'Battle Pass VIP' },
        { id: '50000000-0000-0000-0000-000000000005', name: '60 Credit Token',                              price:   25000, img: 'assets/images/games/pkg/gfl2_60.webp', tag: 'topup',      desc: '' },
        { id: '50000000-0000-0000-0000-000000000006', name: '300 + 30 Credit Token',                        price:  115000, img: 'assets/images/games/pkg/gfl2_300.webp', tag: 'topup',      desc: '' },
        { id: '50000000-0000-0000-0000-000000000007', name: '980 + 110 Credit Token',                       price:  345000, img: 'assets/images/games/pkg/gfl2_980.webp', tag: 'topup',      desc: '' },
        { id: '50000000-0000-0000-0000-000000000008', name: '1980 + 260 Credit Token',                      price:  690000, img: 'assets/images/games/pkg/gfl2_1980.webp', tag: 'topup',      desc: '' },
        { id: '50000000-0000-0000-0000-000000000009', name: '3280 + 600 Credit Token',                      price: 1150000, img: 'assets/images/games/pkg/gfl2_3280.webp', tag: 'topup',      desc: '' },
        { id: '50000000-0000-0000-0000-000000000010', name: '6480 + 1600 Credit Token',                     price: 2300000, img: 'assets/images/games/pkg/gfl2_6480.webp', tag: 'topup',      desc: '' }
    ],
    'gfl2-login': 'gfl2',

    // ---------- 6. ARKNIGHTS: ENDFIELD (20 GÓI) ----------
    'endfield': [
        { id: '60000000-0000-0000-0000-000000000001', name: 'Thẻ Tháng',                                    price:  105000, img: 'assets/images/games/pkg/endfield_monthly.webp', tag: 'monthly',    desc: 'Thẻ tháng 30 ngày' },
        { id: '60000000-0000-0000-0000-000000000002', name: 'Giao Thức Tuỳ Chỉnh (Battle Pass)',            price:  220000, img: 'assets/images/games/pkg/endfield_bp.webp', tag: 'battlepass', desc: 'Battle Pass' },
        { id: '60000000-0000-0000-0000-000000000003', name: '6 Origeometry (2$)',                           price:   50000, img: 'assets/images/games/pkg/endfield_6.webp', tag: 'topup',      desc: '' },
        { id: '60000000-0000-0000-0000-000000000004', name: '21 Origeometry (9$)',                          price:  210000, img: 'assets/images/games/pkg/endfield_21.webp', tag: 'topup',      desc: '' },
        { id: '60000000-0000-0000-0000-000000000005', name: '34 Origeometry (13$)',                         price:  290000, img: 'assets/images/games/pkg/endfield_34.webp', tag: 'topup',      desc: '' },
        { id: '60000000-0000-0000-0000-000000000006', name: '57 Origeometry (21$)',                         price:  465000, img: 'assets/images/games/pkg/endfield_57.webp', tag: 'topup',      desc: '' },
        { id: '60000000-0000-0000-0000-000000000007', name: '92 Origeometry (34$)',                         price:  750000, img: 'assets/images/games/pkg/endfield_92.webp', tag: 'topup',      desc: '' },
        { id: '60000000-0000-0000-0000-000000000008', name: '194 Origeometry (70$)',                        price: 1550000, img: 'assets/images/games/pkg/endfield_194.webp', tag: 'topup',      desc: '' },
        { id: '60000000-0000-0000-0000-000000000009', name: 'Kho Vũ Khí Tầm Nhìn Lớn (1$)',                 price:   25000, img: 'assets/images/games/pkg/endfield_arsenal_1.webp', tag: 'topup',      desc: 'Bundle 1$' },
        { id: '60000000-0000-0000-0000-000000000010', name: 'Gói Sưu Tập (1$)',                             price:   25000, img: 'assets/images/games/pkg/endfield_arsenal_1.webp', tag: 'topup',      desc: 'Bundle 1$' },
        { id: '60000000-0000-0000-0000-000000000011', name: 'Gói Vật Tư Hàng Tuần (5$)',                    price:  110000, img: 'assets/images/games/pkg/endfield_weekly_5.webp', tag: 'topup',      desc: 'Bundle 5$' },
        { id: '60000000-0000-0000-0000-000000000012', name: 'Gói Cập Nhật Thông Tin Định Danh (5$)',        price:  110000, img: 'assets/images/games/pkg/endfield_weekly_5.webp', tag: 'topup',      desc: 'Bundle 5$' },
        { id: '60000000-0000-0000-0000-000000000013', name: 'Gói Phiếu Kho Vũ Khí Giá Trị (14$)',           price:  320000, img: 'assets/images/games/pkg/endfield_arsenal_14.webp', tag: 'topup',      desc: 'Bundle 14$' },
        { id: '60000000-0000-0000-0000-000000000014', name: 'Gói Hỗ Trợ HR (15$)',                          price:  335000, img: 'assets/images/games/pkg/endfield_hr_15.webp', tag: 'topup',      desc: 'Bundle 15$' },
        { id: '60000000-0000-0000-0000-000000000015', name: 'Gói Vật Tư Tháng (15$)',                       price:  340000, img: 'assets/images/games/pkg/endfield_monthly_supply_15.webp', tag: 'topup',      desc: 'Bundle 15$' },
        { id: '60000000-0000-0000-0000-000000000016', name: 'Gói Chiêu Mộ (15$)',                           price:  340000, img: 'assets/images/games/pkg/endfield_recruit_15.webp', tag: 'topup',      desc: 'Bundle 15$' },
        { id: '60000000-0000-0000-0000-000000000017', name: 'Gói Kho Vũ Khí Lễ Hội Giảm Giá (17$)',         price:  385000, img: 'assets/images/games/pkg/endfield_festival_17.webp', tag: 'topup',      desc: 'Bundle 17$' },
        { id: '60000000-0000-0000-0000-000000000018', name: 'Gói Đa Năng (20$)',                            price:  450000, img: 'assets/images/games/pkg/endfield_versatile_20.webp', tag: 'topup',      desc: 'Bundle 20$' },
        { id: '60000000-0000-0000-0000-000000000019', name: 'Gói Dòng Giao Thức (30$)',                     price:  680000, img: 'assets/images/games/pkg/endfield_protocol_30.webp', tag: 'topup',      desc: 'Bundle 30$' },
        { id: '60000000-0000-0000-0000-000000000020', name: 'Gói Mừng Đồng Hành (45$)',                     price:  990000, img: 'assets/images/games/pkg/endfield_protocol_30.webp', tag: 'topup',      desc: 'Bundle 45$' }
    ],
    'endfield-login': 'endfield',

    // ---------- 7. WHERE WINDS MEET (18 GÓI) ----------
    'wwm': [
        { id: '70000000-0000-0000-0000-000000000001', name: 'Monthly Pass (Thẻ Tháng)',                     price:   100000, img: 'assets/images/games/pkg/wwm_monthly.webp', tag: 'monthly',    desc: 'Thẻ tháng 30 ngày' },
        { id: '70000000-0000-0000-0000-000000000002', name: 'Elite Battle Pass (BP Thường)',                price:   205000, img: 'assets/images/games/pkg/wwm_bp_std.webp', tag: 'battlepass', desc: 'Battle Pass Thường' },
        { id: '70000000-0000-0000-0000-000000000003', name: 'Premium Battle Pass (BP VIP)',                 price:   405000, img: 'assets/images/games/pkg/wwm_bp_vip.webp', tag: 'battlepass', desc: 'Battle Pass VIP' },
        { id: '70000000-0000-0000-0000-000000000004', name: 'Bộ Ngoại Hình Thanh Ngọc Ấn (10$ - Cần mở BP)',price:   210000, img: 'assets/images/games/pkg/wwm_bp_vip.webp', tag: 'topup',      desc: 'Skin 10$' },
        { id: '70000000-0000-0000-0000-000000000005', name: '60 Echo Beads',                                price:    25000, img: 'assets/images/games/pkg/wwm_60.webp', tag: 'topup',      desc: '' },
        { id: '70000000-0000-0000-0000-000000000006', name: '180 Echo Beads',                               price:    65000, img: 'assets/images/games/pkg/wwm_60.webp', tag: 'topup',      desc: '' },
        { id: '70000000-0000-0000-0000-000000000007', name: '300 + 30 Echo Beads',                          price:   105000, img: 'assets/images/games/pkg/wwm_300.webp', tag: 'topup',      desc: '' },
        { id: '70000000-0000-0000-0000-000000000008', name: '600 + 68 Echo Beads',                          price:   205000, img: 'assets/images/games/pkg/wwm_600.webp', tag: 'topup',      desc: '' },
        { id: '70000000-0000-0000-0000-000000000009', name: '900 + 115 Echo Beads',                         price:   305000, img: 'assets/images/games/pkg/wwm_900.webp', tag: 'topup',      desc: '' },
        { id: '70000000-0000-0000-0000-000000000010', name: '1800 + 268 Echo Beads',                        price:   610000, img: 'assets/images/games/pkg/wwm_1800.webp', tag: 'topup',      desc: '' },
        { id: '70000000-0000-0000-0000-000000000011', name: '3000 + 458 Echo Beads (Xếp hàng ưu đãi)',     price:   950000, img: 'assets/images/games/pkg/wwm_3000.webp', tag: 'topup',      desc: 'Gói ưu đãi theo hàng đợi' },
        { id: '70000000-0000-0000-0000-000000000012', name: '3000 + 458 Echo Beads (Nạp nhanh)',            price:  1010000, img: 'assets/images/games/pkg/wwm_3000.webp', tag: 'topup',      desc: 'Xử lý nhanh' },
        { id: '70000000-0000-0000-0000-000000000013', name: '6000 + 1200 Echo Beads (Xếp hàng ưu đãi)',    price:  1900000, img: 'assets/images/games/pkg/wwm_6000.webp', tag: 'topup',      desc: 'Gói ưu đãi theo hàng đợi' },
        { id: '70000000-0000-0000-0000-000000000014', name: '6000 + 1200 Echo Beads (Nạp nhanh)',           price:  2020000, img: 'assets/images/games/pkg/wwm_6000.webp', tag: 'topup',      desc: 'Xử lý nhanh' },
        { id: '70000000-0000-0000-0000-000000000015', name: 'Full Tất Cả Các Gói Echo Beads',               price:  4250000, img: 'assets/images/games/pkg/wwm_full_combo.webp', tag: 'topup',      desc: 'Full Pack' },
        { id: '70000000-0000-0000-0000-000000000016', name: 'Combo 3 Gói [6000 + 1200] Echo Beads',         price:  5950000, img: 'assets/images/games/pkg/wwm_12000.webp', tag: 'topup',      desc: 'Combo 3 gói' },
        { id: '70000000-0000-0000-0000-000000000017', name: 'Combo 5 Gói [6000 + 1200] Echo Beads',         price:  9850000, img: 'assets/images/games/pkg/wwm_12000.webp', tag: 'topup',      desc: 'Combo 5 gói' },
        { id: '70000000-0000-0000-0000-000000000018', name: 'Combo 10 Gói [6000 + 1200] Echo Beads',        price: 19500000, img: 'assets/images/games/pkg/wwm_12000.webp', tag: 'topup',      desc: 'Combo 10 gói' }
    ],
    'wwm-login': 'wwm',

    // ---------- 8. REVERSE: 1999 (20 GÓI) ----------
    'reverse1999': [
        { id: '80000000-0000-0000-0000-000000000001', name: 'Roaring Month (Thẻ Tháng)',                    price:  115000, img: 'assets/images/games/pkg/r1999_monthly.webp', tag: 'monthly',    desc: 'Thẻ tháng 30 ngày' },
        { id: '80000000-0000-0000-0000-000000000002', name: "Collector's Edition (BP Thường)",              price:  230000, img: 'assets/images/games/pkg/r1999_bp_std.webp', tag: 'battlepass', desc: 'Battle Pass Thường' },
        { id: '80000000-0000-0000-0000-000000000003', name: 'Deluxe Edition (BP VIP)',                      price:  345000, img: 'assets/images/games/pkg/r1999_bp_vip.webp', tag: 'battlepass', desc: 'Battle Pass VIP' },
        { id: '80000000-0000-0000-0000-000000000004', name: 'Skin Brume',                                   price:  230000, img: 'assets/images/games/pkg/r1999_skin_1.webp', tag: 'topup',      desc: 'Trang phục' },
        { id: '80000000-0000-0000-0000-000000000005', name: 'Skin Enigma',                                  price:  230000, img: 'assets/images/games/pkg/r1999_skin_2.webp', tag: 'topup',      desc: 'Trang phục' },
        { id: '80000000-0000-0000-0000-000000000006', name: 'Skin Ms.Stranger',                             price:  230000, img: 'assets/images/games/pkg/r1999_skin_3.webp', tag: 'topup',      desc: 'Trang phục' },
        { id: '80000000-0000-0000-0000-000000000007', name: '60 Crystal Drops',                             price:   25000, img: 'assets/images/games/pkg/r1999_60.webp', tag: 'topup',      desc: '' },
        { id: '80000000-0000-0000-0000-000000000008', name: '300 + 30 Crystal Drops',                       price:  115000, img: 'assets/images/games/pkg/r1999_300.webp', tag: 'topup',      desc: '' },
        { id: '80000000-0000-0000-0000-000000000009', name: '980 + 150 Crystal Drops',                      price:  345000, img: 'assets/images/games/pkg/r1999_980.webp', tag: 'topup',      desc: '' },
        { id: '80000000-0000-0000-0000-000000000010', name: '1980 + 400 Crystal Drops',                     price:  690000, img: 'assets/images/games/pkg/r1999_1980.webp', tag: 'topup',      desc: '' },
        { id: '80000000-0000-0000-0000-000000000011', name: '3280 + 800 Crystal Drops',                     price: 1150000, img: 'assets/images/games/pkg/r1999_3280.webp', tag: 'topup',      desc: '' },
        { id: '80000000-0000-0000-0000-000000000012', name: '6480 + 1900 Crystal Drops',                    price: 2250000, img: 'assets/images/games/pkg/r1999_6480.webp', tag: 'topup',      desc: '' },
        { id: '80000000-0000-0000-0000-000000000013', name: 'Gói nạp 1$ bất kỳ (Ghi tên gói ở ghi chú)',    price:   25000, img: 'assets/images/games/pkg/r1999_pack_small.webp', tag: 'topup',      desc: 'Gói tùy chọn' },
        { id: '80000000-0000-0000-0000-000000000014', name: 'Gói nạp 3$ bất kỳ (Ghi tên gói ở ghi chú)',    price:   70000, img: 'assets/images/games/pkg/r1999_pack_small.webp', tag: 'topup',      desc: 'Gói tùy chọn' },
        { id: '80000000-0000-0000-0000-000000000015', name: 'Gói nạp 4$ bất kỳ (Ghi tên gói ở ghi chú)',    price:   95000, img: 'assets/images/games/pkg/r1999_pack_small.webp', tag: 'topup',      desc: 'Gói tùy chọn' },
        { id: '80000000-0000-0000-0000-000000000016', name: 'Gói nạp 5$ bất kỳ (Ghi tên gói ở ghi chú)',    price:  115000, img: 'assets/images/games/pkg/r1999_pack_small.webp', tag: 'topup',      desc: 'Gói tùy chọn' },
        { id: '80000000-0000-0000-0000-000000000017', name: 'Gói nạp 9$ bất kỳ (Ghi tên gói ở ghi chú)',    price:  210000, img: 'assets/images/games/pkg/r1999_pack_mid.webp', tag: 'topup',      desc: 'Gói tùy chọn' },
        { id: '80000000-0000-0000-0000-000000000018', name: 'Gói nạp 10$ bất kỳ (Ghi tên gói ở ghi chú)',   price:  230000, img: 'assets/images/games/pkg/r1999_pack_mid.webp', tag: 'topup',      desc: 'Gói tùy chọn' },
        { id: '80000000-0000-0000-0000-000000000019', name: 'Gói nạp 11$ bất kỳ (Ghi tên gói ở ghi chú)',   price:  255000, img: 'assets/images/games/pkg/r1999_pack_large.webp', tag: 'topup',      desc: 'Gói tùy chọn' },
        { id: '80000000-0000-0000-0000-000000000020', name: 'Gói nạp 15$ bất kỳ (Ghi tên gói ở ghi chú)',   price:  330000, img: 'assets/images/games/pkg/r1999_pack_large.webp', tag: 'topup',      desc: 'Gói tùy chọn' }
    ],
    'reverse1999-login': 'reverse1999',

    // ---------- 9. NEVERNESS TO EVERNESS (20 GÓI) ----------
    'nte': [
        { id: '90000000-0000-0000-0000-000000000001', name: 'Riftcrystal Permit (Thẻ Tháng)',               price:  100000, img: 'assets/images/games/pkg/nte_monthly.webp', tag: 'monthly',    desc: 'Thẻ tháng 30 ngày' },
        { id: '90000000-0000-0000-0000-000000000002', name: 'Elite Hunter Supplies (Battle Pass 10$)',       price:  200000, img: 'assets/images/games/pkg/nte_bp_std.webp', tag: 'battlepass', desc: 'Battle Pass 10$' },
        { id: '90000000-0000-0000-0000-000000000003', name: 'Honor Hunter Supplies (Battle Pass 20$)',       price:  400000, img: 'assets/images/games/pkg/nte_bp_vip.webp', tag: 'battlepass', desc: 'Battle Pass 20$' },
        { id: '90000000-0000-0000-0000-000000000004', name: '60 Riftcrystal',                               price:   25000, img: 'assets/images/games/pkg/nte_60.webp', tag: 'topup',      desc: '' },
        { id: '90000000-0000-0000-0000-000000000005', name: '300 Riftcrystal',                              price:  100000, img: 'assets/images/games/pkg/nte_300.webp', tag: 'topup',      desc: '' },
        { id: '90000000-0000-0000-0000-000000000006', name: '980 Riftcrystal',                              price:  300000, img: 'assets/images/games/pkg/nte_980.webp', tag: 'topup',      desc: '' },
        { id: '90000000-0000-0000-0000-000000000007', name: '1980 Riftcrystal',                             price:  600000, img: 'assets/images/games/pkg/nte_1980.webp', tag: 'topup',      desc: '' },
        { id: '90000000-0000-0000-0000-000000000008', name: '3280 Riftcrystal',                             price: 1000000, img: 'assets/images/games/pkg/nte_3280.webp', tag: 'topup',      desc: '' },
        { id: '90000000-0000-0000-0000-000000000009', name: '6480 Riftcrystal',                             price: 1950000, img: 'assets/images/games/pkg/nte_6480.webp', tag: 'topup',      desc: '' },
        { id: '90000000-0000-0000-0000-000000000010', name: 'Single Roll Bundle (1$)',                      price:   25000, img: 'assets/images/games/pkg/nte_single_roll.webp', tag: 'topup',      desc: 'Bundle 1$' },
        { id: '90000000-0000-0000-0000-000000000011', name: 'Limited Press Arc Pack (3$)',                  price:   60000, img: 'assets/images/games/pkg/nte_limited_press.webp', tag: 'topup',      desc: 'Bundle 3$' },
        { id: '90000000-0000-0000-0000-000000000012', name: 'Diversified Assets Pack (5$)',                 price:  100000, img: 'assets/images/games/pkg/nte_diversified.webp', tag: 'topup',      desc: 'Bundle 5$' },
        { id: '90000000-0000-0000-0000-000000000013', name: 'Connection Bond Bundle (6$)',                  price:  120000, img: 'assets/images/games/pkg/nte_connection_bond.webp', tag: 'topup',      desc: 'Bundle 6$' },
        { id: '90000000-0000-0000-0000-000000000014', name: 'Treasure Bond Bundle (6$)',                    price:  120000, img: 'assets/images/games/pkg/nte_treasure_bond.webp', tag: 'topup',      desc: 'Bundle 6$' },
        { id: '90000000-0000-0000-0000-000000000015', name: 'De-noise Sustain Pack (10$)',                  price:  200000, img: 'assets/images/games/pkg/nte_denoise.webp', tag: 'topup',      desc: 'Bundle 10$' },
        { id: '90000000-0000-0000-0000-000000000016', name: 'Forward Momentum Skin Bundle (10$)',           price:  200000, img: 'assets/images/games/pkg/nte_forward_skin.webp', tag: 'topup',      desc: 'Skin Bundle 10$' },
        { id: '90000000-0000-0000-0000-000000000017', name: 'Dial Dice Pack (15$)',                         price:  300000, img: 'assets/images/games/pkg/nte_dial_dice.webp', tag: 'topup',      desc: 'Bundle 15$' },
        { id: '90000000-0000-0000-0000-000000000018', name: 'Echo Research Pack (15$)',                     price:  300000, img: 'assets/images/games/pkg/nte_echo_research.webp', tag: 'topup',      desc: 'Bundle 15$' },
        { id: '90000000-0000-0000-0000-000000000019', name: 'Resolve Research Pack (15$)',                  price:  300000, img: 'assets/images/games/pkg/nte_resolve_research.webp', tag: 'topup',      desc: 'Bundle 15$' },
        { id: '90000000-0000-0000-0000-000000000020', name: 'Resolve Dice Pack (15$)',                      price:  300000, img: 'assets/images/games/pkg/nte_resolve_dice.webp', tag: 'topup',      desc: 'Bundle 15$' }
    ],
    'nte-login': 'nte',

    // ---------- 10. ĐẤU LA ĐẠI LỤC: THẾ GIỚI SĂN HỒN (15 GÓI) ----------
    'daula': [
        { id: 'a0000000-0000-0000-0000-000000000001', name: 'Thẻ Tháng Cổ Điển (5$)',                       price:  120000, img: 'assets/images/games/pkg/daula_monthly.webp', tag: 'monthly',    desc: 'Thẻ tháng' },
        { id: 'a0000000-0000-0000-0000-000000000002', name: 'Thẻ Tháng Đặc Quyền (10$)',                    price:  240000, img: 'assets/images/games/pkg/daula_monthly.webp', tag: 'monthly',    desc: 'Thẻ tháng đặc quyền' },
        { id: 'a0000000-0000-0000-0000-000000000003', name: 'Thẻ Vĩnh Viễn (20$)',                          price:  460000, img: 'assets/images/games/pkg/daula_monthly.webp', tag: 'monthly',    desc: 'Thẻ vĩnh viễn' },
        { id: 'a0000000-0000-0000-0000-000000000004', name: 'Quà Tháng Bậc Linh (6$)',                      price:  145000, img: 'assets/images/games/pkg/daula_monthly.webp', tag: 'battlepass', desc: 'Quà tháng / BP' },
        { id: 'a0000000-0000-0000-0000-000000000005', name: 'Quà Tháng Bậc Thiên (15$)',                    price:  360000, img: 'assets/images/games/pkg/daula_monthly.webp', tag: 'battlepass', desc: 'Quà tháng / BP' },
        { id: 'a0000000-0000-0000-0000-000000000006', name: '6 Xu Hải Thần (1$)',                           price:   25000, img: 'assets/images/games/pkg/daula_xu.webp', tag: 'topup',      desc: '' },
        { id: 'a0000000-0000-0000-0000-000000000007', name: '18 Xu Hải Thần (3$)',                          price:   75000, img: 'assets/images/games/pkg/daula_xu.webp', tag: 'topup',      desc: '' },
        { id: 'a0000000-0000-0000-0000-000000000008', name: '30 Xu Hải Thần (5$)',                          price:  120000, img: 'assets/images/games/pkg/daula_xu.webp', tag: 'topup',      desc: '' },
        { id: 'a0000000-0000-0000-0000-000000000009', name: '45 Xu Hải Thần (7$)',                          price:  170000, img: 'assets/images/games/pkg/daula_xu.webp', tag: 'topup',      desc: '' },
        { id: 'a0000000-0000-0000-0000-000000000010', name: '68 Xu Hải Thần (10$)',                         price:  240000, img: 'assets/images/games/pkg/daula_xu.webp', tag: 'topup',      desc: '' },
        { id: 'a0000000-0000-0000-0000-000000000011', name: '78 Xu Hải Thần (12$)',                         price:  290000, img: 'assets/images/games/pkg/daula_xu.webp', tag: 'topup',      desc: '' },
        { id: 'a0000000-0000-0000-0000-000000000012', name: '128 Xu Hải Thần (20$)',                        price:  480000, img: 'assets/images/games/pkg/daula_xu.webp', tag: 'topup',      desc: '' },
        { id: 'a0000000-0000-0000-0000-000000000013', name: '198 Xu Hải Thần (30$)',                        price:  720000, img: 'assets/images/games/pkg/daula_xu.webp', tag: 'topup',      desc: '' },
        { id: 'a0000000-0000-0000-0000-000000000014', name: '328 Xu Hải Thần (50$)',                        price: 1200000, img: 'assets/images/games/pkg/daula_xu.webp', tag: 'topup',      desc: '' },
        { id: 'a0000000-0000-0000-0000-000000000015', name: '648 Xu Hải Thần (100$)',                       price: 2350000, img: 'assets/images/games/pkg/daula_xu.webp', tag: 'topup',      desc: '' }
    ],
    'daula-login': 'daula',

    // ---------- 11. UMAMUSUME: PRETTY DERBY (5 GÓI - +15%) ----------
    'umamusume': [
        { id: 'b0000000-0000-0000-0000-000000000002', name: 'Daily Carats Pack',                            price:  160000, img: 'assets/images/games/pkg/uma_daily.webp', tag: 'monthly', desc: 'Gói hàng ngày' },
        { id: 'b0000000-0000-0000-0000-000000000001', name: 'Rookie Starter Pack A',                        price:   90000, img: 'assets/images/games/pkg/uma_rookie.webp', tag: 'topup',   desc: 'Gói tân thủ' },
        { id: 'b0000000-0000-0000-0000-000000000003', name: '1500 Carats (Limited)',                        price:  310000, img: 'assets/images/games/pkg/uma_1500.webp', tag: 'topup',   desc: 'Giới hạn' },
        { id: 'b0000000-0000-0000-0000-000000000004', name: 'Any 20.99$ Pack',                              price:  470000, img: 'assets/images/games/pkg/uma_2099.webp', tag: 'topup',   desc: 'Gói 20.99$' },
        { id: 'b0000000-0000-0000-0000-000000000005', name: '7500 Carats (Limited)',                        price: 1500000, img: 'assets/images/games/pkg/uma_7500.webp', tag: 'topup',   desc: 'Giới hạn' }
    ],
    'umamusume-login': 'umamusume',

    // ---------- DEFAULT fallback ----------
    'default': []
};

// 2. TICKER
// ==========================================
function initTicker() {
    document.querySelectorAll('.ng-ticker-wrap').forEach(ticker => ticker.remove());
}
// 3. SLIDER (Catalog Page)
// ==========================================
let slideIndex = 0;
let slideInterval;

function goSlide(index) {
    const track = document.getElementById('sliderTrack');
    const dots  = document.querySelectorAll('.ng-dot');
    if (!track) return;
    const total = track.children.length;
    slideIndex = ((index % total) + total) % total;
    track.style.transform = `translateX(-${slideIndex * 100}%)`;
    dots.forEach((d, i) => d.classList.toggle('active', i === slideIndex));
}

function slideTo(dir) {
    goSlide(slideIndex + dir);
    resetSlideTimer();
}

function startSlider() {
    if (!document.getElementById('sliderTrack')) return;
    goSlide(0);
}

function resetSlideTimer() {
    if (slideInterval) clearInterval(slideInterval);
}

// ==========================================
// 5. CATALOG RENDERING + FILTER
// ==========================================
async function initCatalogPage() {
    startSlider();
    showCatalogMessage('gridFeatured', 'Đang tải danh mục...');
    document.querySelectorAll('a[href*="zalo.me"]').forEach(a => a.href = ZALO_LINK);

    const availableFeatured = GAMES_CATALOG.featured.slice();
    renderPortrait(availableFeatured);
    if (!availableFeatured.length) showCatalogMessage('gridFeatured', 'Hiện chưa có game nào mở bán.');

    const searchInput = document.getElementById('gameSearch');
    if (searchInput) {
        searchInput.addEventListener('input', event => {
            const query = event.target.value.toLowerCase().trim();
            document.querySelectorAll('.ng-card-portrait').forEach(card => {
                const title = card.querySelector('.ng-card-portrait-title');
                card.style.display = (title?.innerText || '').toLowerCase().includes(query) ? '' : 'none';
            });
        });
    }
}
function renderPortrait(data) {
    const grid = document.getElementById('gridFeatured');
    if (!grid) return;
    grid.innerHTML = data.map(game => `
        <a href="napgame-detail.html?game=${game.id}" class="ng-card-portrait">
            <img src="${game.image}" alt="${game.name}" onerror="this.src='assets/images/logo.jpg'">
            <div class="ng-card-portrait-info">
                ${game.badge ? `<div class="ng-card-portrait-badge ${game.badgeCls}">${game.badge}</div>` : ''}
                <div class="ng-card-portrait-title">${game.name}</div>
                <div class="ng-card-portrait-btn">Nạp Ngay</div>
            </div>
        </a>
    `).join('');
}
// 6. DETAIL PAGE LOGIC
// ==========================================
let currentSelectedPackage = null;
let currentGameId = 'default';
let activeTabFilter = 'all';

function getPackagePresentation(packageId, packageName) {
    for (const value of Object.values(GAME_PACKAGES)) {
        if (Array.isArray(value)) {
            const match = value.find(item => item.id === packageId || (packageName && item.name === packageName));
            if (match) return match;
        }
    }
    return {};
}

// Pick game-specific catalog artwork when older rows contain only generic assets.
function getPackageImage(gameName, packageId, packageName, tag) {
    const presentation = getPackagePresentation(packageId, packageName);
    if (presentation.img) return presentation.img;
    const gameKey = Object.entries(GAME_INFO).find(([, info]) => info.name === gameName)?.[0]?.replace('-login', '');
    if (gameKey && ['genshin', 'hsr', 'zzz', 'wuwa'].includes(gameKey)) {
        const prefix = gameKey === 'genshin' ? 'crystals' : gameKey;
        const match = String(packageName || '').match(/(?:^|\s)(60|300|980|1980|3280|6480)(?:\s|\+|$)/);
        if (tag === 'monthly') {
            const monthly = { genshin:'genshin_welkin_pkg.webp', hsr:'hsr_pass.webp', zzz:'zzz_pass.webp', wuwa:'wuwa_pass.webp' }[gameKey];
            return `assets/images/games/${monthly}`;
        }
        if (tag === 'battlepass' && gameKey === 'genshin') {
            if (packageId === '10000000-0000-0000-0000-000000000010' || /bài\s*ca|hymn/i.test(packageName || '')) {
                return 'assets/images/games/genshin_bp_hymn_pkg.webp';
            }
            return 'assets/images/games/genshin_bp_pearl_pkg.webp';
        }
        if (tag === 'battlepass' && gameKey === 'hsr') return 'assets/images/games/hsr_bp.webp';
        if (match) {
            if (gameKey === 'genshin') return `assets/images/games/genshin_crystals_${match[1]}_pkg.webp`;
            return `assets/images/games/${prefix}_${match[1]}.webp`;
        }
        if (gameKey === 'genshin' && /full\s*pack|toàn\s*bộ/i.test(packageName || '')) return 'assets/images/games/genshin_crystals_all_pkg.webp';
        if (gameKey === 'genshin') return 'assets/images/games/genshin_card.jpg';
    }
    return Object.values(GAME_INFO).find(info => info.name === gameName)?.icon || 'assets/images/logo.jpg';
}

// Load active catalog rows; names, ids, and prices come from database, with fallback for offline/preview
async function loadActivePackages(gameName) {
    const gameKey = Object.entries(GAME_INFO).find(([, info]) => info.name === gameName)?.[0]?.replace('-login', '') || 'genshin';
    const fallbackList = (GAME_PACKAGES[gameKey] || []).slice();
    if (!fallbackList.length || !supabaseClient) {
        return fallbackList;
    }
    try {
        const { data, error } = await supabaseClient.from('packages')
            .select('id,game,name,price,active')
            .eq('game', gameName)
            .eq('active', true)
            .order('price', { ascending: true });
        if (error || !data || data.length === 0) {
            return fallbackList;
        }
        // Build lookup from official price sheet so visual order & updated prices stay consistent
        const fbById = new Map(fallbackList.map(item => [item.id, item]));
        const dbPackages = data
            .filter(row => row && typeof row.name === 'string' && Number.isFinite(Number(row.price)) && Number(row.price) > 0)
            .map(row => {
                const presentation = fbById.get(row.id) || getPackagePresentation(row.id, row.name);
                return {
                    ...presentation,
                    id: row.id,
                    name: presentation.name || row.name,
                    price: Number(row.price),
                    img: getPackageImage(gameName, row.id, row.name, presentation.tag || 'topup'),
                    tag: presentation.tag || 'topup'
                };
            });

        const dbMap = new Map();
        dbPackages.forEach(pkg => {
            dbMap.set(pkg.id, pkg);
            if (pkg.name) dbMap.set(pkg.name, pkg);
        });

        const result = [];
        const seenIds = new Set();
        fallbackList.forEach(fb => {
            const dbMatch = dbMap.get(fb.id) || dbMap.get(fb.name);
            if (dbMatch) {
                result.push(dbMatch);
                seenIds.add(dbMatch.id);
                seenIds.add(fb.id);
            } else {
                result.push(fb);
                seenIds.add(fb.id);
            }
        });

        dbPackages.forEach(pkg => {
            if (!seenIds.has(pkg.id)) {
                result.push(pkg);
                seenIds.add(pkg.id);
            }
        });

        return result.length ? result : fallbackList;
    } catch (_) {
        return fallbackList;
    }
}

// Build an allowlisted, non-sensitive return URL for the selected top-up package.
function buildTopupReturnPath(packageId) {
    const supportedGames = Object.keys(GAME_INFO).filter(k => k !== 'default');
    if (!supportedGames.includes(currentGameId) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(packageId || '')) return '';
    const params = new URLSearchParams({ game: currentGameId, package: packageId });
    return '/napgame-detail.html?' + params.toString();
}

// Return guests to the selected package after account authentication.
function continueTopupAfterLogin() {
    const returnPath = buildTopupReturnPath(currentSelectedPackage?.id);
    if (!returnPath) {
        showCheckoutMessage('Không thể giữ lại gói này. Vui lòng tải lại danh mục và chọn lại.');
        return;
    }
    window.location.href = 'login.html?form=login&next=' + encodeURIComponent(returnPath);
}

function showCatalogMessage(containerId, message) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const status = document.createElement('div');
    status.setAttribute('role', 'status');
    status.className = 'ng-catalog-status';
    status.textContent = message;
    container.replaceChildren(status);
}

async function initDetailPage() {
    const params = new URLSearchParams(window.location.search);
    const rawGameParam = (params.get('game') || 'genshin').toLowerCase();
    const rawTypeParam = (params.get('type') || 'login').toLowerCase();
    currentGameId = Object.hasOwn(GAME_INFO, rawGameParam) ? rawGameParam : 'default';
    const gameInfo = GAME_INFO[currentGameId] || GAME_INFO.default;
    const themeGameId = currentGameId.replace('-login', '');
    document.body.dataset.game = themeGameId;
    const detailHeader = document.querySelector('.ng-detail-header');
    if (detailHeader) detailHeader.dataset.game = themeGameId;

    document.title = `${gameInfo.name} - Nạp Game | NAMCUMZ`;
    const breadcrumb = document.getElementById('breadcrumbGame');
    if (breadcrumb) breadcrumb.textContent = gameInfo.name;
    const icon = document.getElementById('detailGameIcon');
    if (icon) { icon.src = gameInfo.icon; icon.alt = gameInfo.name; icon.onerror = () => { icon.src = 'assets/images/logo.jpg'; }; }
    const cover = document.getElementById('detailGameCover');
    if (cover && gameInfo.card) {
        cover.style.backgroundImage = "url(" + gameInfo.card + ")";
    }
    const priceSheetDetails = document.getElementById('genshinPriceSheetDetails');
    if (priceSheetDetails) priceSheetDetails.hidden = themeGameId !== 'genshin';

    const formCfg = GAME_FORM_CONFIG[themeGameId] || GAME_FORM_CONFIG.genshin;
    const serverSel = document.getElementById('formServer');
    if (serverSel && Array.isArray(formCfg.servers)) {
        serverSel.innerHTML = formCfg.servers.map((srv, idx) =>
            `<option value="${srv}"${idx === 0 ? ' selected' : ''}>${srv}</option>`
        ).join('');
    }
    const methodSel = document.getElementById('formLoginMethod');
    if (methodSel && Array.isArray(formCfg.loginMethods)) {
        methodSel.innerHTML = formCfg.loginMethods.map((m, idx) =>
            `<option value="${m}"${idx === 0 ? ' selected' : ''}>${m}</option>`
        ).join('');
    }
    const userInp = document.getElementById('formUsername');
    if (userInp && formCfg.accountPlaceholder) userInp.placeholder = formCfg.accountPlaceholder;
    const uidInp = document.getElementById('formUID');
    if (uidInp && formCfg.uidPlaceholder) {
        uidInp.placeholder = formCfg.uidPlaceholder;
        uidInp.inputMode = formCfg.uidNumericOnly ? 'numeric' : 'text';
    }
    const noticeBox = document.getElementById('gameLoginNotice');
    const noticeText = document.getElementById('gameLoginNoticeText');
    if (noticeBox && noticeText) {
        if (formCfg.notice) {
            noticeText.textContent = formCfg.notice;
            noticeBox.hidden = false;
        } else {
            noticeBox.hidden = true;
        }
    }
    const name = document.getElementById('detailGameName');
    if (name) name.textContent = gameInfo.name;
    const badge = document.getElementById('detailTypeBadge');
    if (badge) {
        badge.textContent = rawTypeParam === 'uid' ? 'Nạp UID (Đang bảo trì)' : 'Nạp Login';
        badge.className = 'ng-detail-type-badge ng-type-login';
    }
    if (window.currentUser) {
        const phone = document.getElementById('formPhone');
        if (phone && !phone.value) phone.value = window.currentUser.phone || '';
    }

    const requestedPackageId = params.get('package') || '';
    let packages = rawTypeParam === 'uid' ? [] : (GAME_PACKAGES[themeGameId] || []).slice();
    if (!packages.length) {
        renderUnsupportedGame(gameInfo);
        return;
    }
    const restoredPackage = requestedPackageId ? packages.find(pkg => pkg.id === requestedPackageId) : null;
    currentSelectedPackage = restoredPackage || null;
    renderPackages(packages, 'all');
    updateCart();

    try {
        const livePackages = await loadActivePackages(gameInfo.name);
        if (livePackages && livePackages.length) {
            packages = livePackages;
            currentSelectedPackage = requestedPackageId ? packages.find(pkg => pkg.id === requestedPackageId) : (currentSelectedPackage || null);
            renderPackages(packages, 'all');
            updateCart();
        }
    } catch (error) {
        console.warn('Lấy giá từ cache:', error);
    }
    document.querySelectorAll('.ng-tab-btn[data-tab]').forEach(button => {
        button.addEventListener('click', () => {
            document.querySelectorAll('.ng-tab-btn[data-tab]').forEach(tab => { tab.classList.remove('active'); tab.setAttribute('aria-pressed', 'false'); });
            button.classList.add('active');
            button.setAttribute('aria-pressed', 'true');
            activeTabFilter = button.dataset.tab;
            renderPackages(packages, activeTabFilter);
        });
    });
    document.querySelectorAll('.ng-btn-zalo').forEach(button => {
        button.onclick = () => window.open(ZALO_LINK, '_blank');
    });
    renderReviews();
    loadSavedAccounts();
}
// Give unavailable catalogs a clear return path and prevent checkout.
function renderUnsupportedGame(gameInfo) {
    currentSelectedPackage = null;
    showCatalogMessage('pkgGrid', gameInfo && gameInfo.name !== 'Game Top-up'
        ? `Dịch vụ nạp cho ${gameInfo.name} hiện đang bảo trì cập nhật bảng giá. Quý khách vui lòng chọn Nạp Genshin Impact (Login) hoặc liên hệ Zalo CSKH 0763.550.673 để được hỗ trợ.`
        : 'Dịch vụ này hiện đang bảo trì cập nhật bảng giá. Vui lòng chọn Nạp Genshin Impact (Login) hoặc liên hệ Zalo CSKH.');
    const status = document.querySelector('#pkgGrid .ng-catalog-status');
    if (status) {
        const link = document.createElement('a');
        link.className = 'ng-support-link';
        link.href = 'napgame-detail.html?game=genshin&type=login';
        link.textContent = '→ Chuyển sang Nạp Genshin Impact (Đang mở)';
        const homeLink = document.createElement('a');
        homeLink.className = 'ng-support-link';
        homeLink.style.marginLeft = '16px';
        homeLink.href = '/index.html#recharge-game-list';
        homeLink.textContent = '← Về trang chủ';
        status.append(document.createElement('br'), link, homeLink);
    }
    document.querySelectorAll('.ng-pkg-tabs, .ng-order-steps, #orderInfoBlock, #paymentBlock, .ng-col-right, .ng-mobile-bar').forEach(element => { element.hidden = true; });
    ['btnSubmitOrder', 'mobileBarBtn'].forEach(id => {
        const button = document.getElementById(id);
        if (button) button.disabled = true;
    });
}
// Render database catalog data with text nodes so package names cannot inject markup.
// Render active package data as safe, native radio choices.
function renderPackages(packages, filter) {
    const grid = document.getElementById('pkgGrid');
    if (!grid) return;
    const filtered = filter === 'all' ? packages : packages.filter(pkg => pkg.tag === filter);
    if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'ng-catalog-status';
        empty.textContent = 'Không có gói nào trong danh mục này.';
        grid.replaceChildren(empty);
        return;
    }

    const cards = filtered.map(pkg => {
        const card = document.createElement('label');
        card.className = 'ng-pkg-card';
        card.style.display = 'block';
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'selectedPackage';
        radio.value = pkg.id;
        radio.setAttribute('aria-label', `${pkg.name} ${pkg.price.toLocaleString('vi-VN')} đ`);
        radio.style.cssText = 'position:absolute;opacity:0;width:1px;height:1px;';
        radio.checked = currentSelectedPackage?.id === pkg.id;
        card.appendChild(radio);
        const image = document.createElement('img');
        image.className = 'ng-pkg-img';
        image.src = pkg.img || (pkg.tag === 'monthly' ? 'assets/images/topup/pass.svg' : pkg.tag === 'battlepass' ? 'assets/images/topup/battlepass.svg' : 'assets/images/topup/crystals.svg');
        image.onerror = () => { image.src = pkg.tag === 'monthly' ? 'assets/images/topup/pass.svg' : pkg.tag === 'battlepass' ? 'assets/images/topup/battlepass.svg' : 'assets/images/topup/crystals.svg'; };
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        const packageName = document.createElement('span');
        packageName.className = 'ng-pkg-name';
        packageName.textContent = pkg.name;
        const price = document.createElement('span');
        price.className = 'ng-pkg-price';
        price.textContent = pkg.price.toLocaleString('vi-VN') + 'đ';
        card.append(image, packageName, price);

        radio.addEventListener('change', () => {
            if (!radio.checked) return;
            currentSelectedPackage = pkg;
            grid.querySelectorAll('.ng-pkg-card').forEach(item => item.classList.remove('selected'));
            card.classList.add('selected');
            updateCart();
        });
        if (radio.checked) card.classList.add('selected');
        return card;
    });
    grid.replaceChildren(...cards);
}
function renderReviews() {
    const list = document.getElementById('reviewList');
    if (!list) return;
    const note = document.createElement('p');
    note.textContent = 'Đánh giá đã xác minh sẽ hiển thị sau khi có đơn được nghiệm thu.';
    list.replaceChildren(note);
}
function updateCart() {
    const summaryPkg = document.getElementById('summaryPkgName');
    const summaryTotal = document.getElementById('summaryTotal');
    const emptyCt  = document.getElementById('emptyCart');
    const filledCt = document.getElementById('filledCart');

    if (!currentSelectedPackage) {
        if (emptyCt)  emptyCt.style.display  = '';
        if (filledCt) filledCt.style.display = 'none';
        if (summaryPkg) summaryPkg.textContent = 'Chưa chọn gói';
        if (summaryTotal) summaryTotal.textContent = '0đ';
        return;
    }
    const packageError = document.getElementById('packageError');
    if (packageError) packageError.hidden = true;
    const totalAmount = currentSelectedPackage.price * currentQuantity;
    const priceStr = totalAmount.toLocaleString('vi-VN') + 'đ';

    if (emptyCt)  emptyCt.style.display  = 'none';
    if (filledCt) filledCt.style.display = '';

    const nameEl  = document.getElementById('cartPkgName');
    const priceEl = document.getElementById('cartPkgPrice');
    const totalEl = document.getElementById('cartTotalPrice');
    const imgEl   = document.getElementById('cartPkgImg');
    const btnEl   = document.getElementById('btnSubmitOrder');

    if (nameEl)  nameEl.textContent  = currentSelectedPackage.name;
    if (priceEl) priceEl.textContent = currentSelectedPackage.price.toLocaleString('vi-VN') + 'đ';
    if (totalEl) totalEl.textContent = priceStr;
    if (summaryPkg) summaryPkg.textContent = currentSelectedPackage.name;
    if (summaryTotal) summaryTotal.textContent = priceStr;
    if (imgEl) {
        imgEl.src = currentSelectedPackage.img || (currentSelectedPackage.tag === 'monthly' ? 'assets/images/topup/pass.svg' : currentSelectedPackage.tag === 'battlepass' ? 'assets/images/topup/battlepass.svg' : 'assets/images/topup/crystals.svg');
        imgEl.onerror = () => { imgEl.src = 'assets/images/topup/crystals.svg'; };
    }
    if (btnEl)   btnEl.disabled = false;

    const mobileName = document.getElementById('mobileBarName');
    const mobilePrice = document.getElementById('mobileBarPrice');
    if (mobileName) mobileName.textContent = currentSelectedPackage.name;
    const mobileBar   = document.getElementById('mobileBar');
    const mobileBtn   = document.getElementById('mobileBarBtn');
    if (mobileBar) mobileBar.classList.add('has-selection');
    if (mobilePrice) mobilePrice.textContent = priceStr;
    if (mobileBtn)   mobileBtn.disabled = false;
    syncTopupAccountLink();
}

// Show a field error and connect it to the affected control.
function setFieldError(fieldId, errorId, message) {
    const field = document.getElementById(fieldId);
    const error = document.getElementById(errorId);
    if (field) field.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (error) {
        error.textContent = message;
        error.hidden = !message;
    }
}

// Show order status in the page without interrupting keyboard or screen reader flow.
function showCheckoutMessage(message, state = 'error') {
    const status = document.getElementById('checkoutMessage');
    if (!status) return;
    status.textContent = message;
    status.dataset.state = state;
    status.hidden = !message;
}

// Explain current promo availability without claiming a discount.
function applyPromo() {
    const input = document.getElementById('promoInput');
    const error = document.getElementById('promoError');
    if (!input || !error) return;
    const code = input.value.trim();
    error.textContent = code ? 'Hiện chưa hỗ trợ áp dụng mã giảm giá trực tuyến. Tổng tiền không thay đổi.' : 'Vui lòng nhập mã giảm giá.';
    error.hidden = false;
    input.setAttribute('aria-invalid', 'true');
}

// Submit the selected database package through the existing secure order API.
async function submitDetailOrder() {
    showCheckoutMessage('');
    setFieldError('formUsername', 'usernameError', '');
    setFieldError('formPassword', 'passwordError', '');
    setFieldError('formPhone', 'phoneError', '');
    setFieldError('formUID', 'uidError', '');
    const packageError = document.getElementById('packageError');
    if (packageError) packageError.hidden = true;

    if (!currentSelectedPackage?.id) {
        if (packageError) {
            packageError.textContent = 'Vui lòng chọn một gói nạp.';
            packageError.hidden = false;
            packageError.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
        return;
    }
    if (!window.currentUser?.id) {
        continueTopupAfterLogin();
        return;
    }

    const server = (document.getElementById('formServer')?.value || 'Asia').trim();
    const loginMethod = (document.getElementById('formLoginMethod')?.value || 'Hoyoverse').trim();
    const account = (document.getElementById('formUsername')?.value || '').trim();
    const password = document.getElementById('formPassword')?.value || '';
    const phone = (document.getElementById('formPhone')?.value || '').trim();
    const rawNotes = (document.getElementById('formNotes')?.value || '').trim();
    const themeGameId = currentGameId.replace('-login', '');
    const formCfg = GAME_FORM_CONFIG[themeGameId] || GAME_FORM_CONFIG.genshin;
    const rawUidVal = (document.getElementById('formUID')?.value || '').trim();
    const uidVal = formCfg.uidNumericOnly ? rawUidVal.replace(/\s+/g, '') : rawUidVal;
    let notes = rawNotes;
    if (uidVal) {
        notes = `[UID: ${uidVal}] ` + (notes ? notes : '');
    }
    if (currentQuantity > 1) {
        notes = `[SL: ${currentQuantity}] ` + (notes ? notes : '');
    }
    let firstInvalid = null;
    if (!account) { setFieldError('formUsername', 'usernameError', 'Vui lòng nhập email hoặc tên đăng nhập.'); firstInvalid ||= 'formUsername'; }
    if (uidVal && formCfg.uidNumericOnly && !/^\d{9,10}$/.test(uidVal)) {
        setFieldError('formUID', 'uidError', 'UID gồm 9 hoặc 10 chữ số (VD: 812345678).');
        firstInvalid ||= 'formUID';
    } else if (uidVal && !formCfg.uidNumericOnly && (uidVal.length < 3 || uidVal.length > 40)) {
        setFieldError('formUID', 'uidError', 'UID / Tên nhân vật cần từ 3 đến 40 ký tự.');
        firstInvalid ||= 'formUID';
    }
    if (!password) { setFieldError('formPassword', 'passwordError', 'Vui lòng nhập mật khẩu tài khoản game.'); firstInvalid ||= 'formPassword'; }
    if (!phone || !/^[0-9+ .()\-]{8,25}$/.test(phone)) {
        setFieldError('formPhone', 'phoneError', 'Vui lòng nhập số điện thoại Zalo hợp lệ (8-15 chữ số).');
        firstInvalid ||= 'formPhone';
    }
    if (firstInvalid) {
        document.getElementById(firstInvalid)?.focus();
        showCheckoutMessage('Vui lòng kiểm tra các trường được đánh dấu.');
        return;
    }

    const btn = document.getElementById('btnSubmitOrder');
    const mobileBtn = document.getElementById('mobileBarBtn');
    const originalText = btn?.innerHTML || '';
    const mobileText = mobileBtn?.textContent || 'Đặt hàng';
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = 'Đang tạo đơn...'; }
    if (mobileBtn) { mobileBtn.disabled = true; mobileBtn.setAttribute('aria-busy', 'true'); mobileBtn.textContent = 'Đang xử lý...'; }
    try {
        const client = supabaseClient;
        if (!client) throw new Error('Không tìm thấy kết nối hệ thống.');
        const { data: authData, error: authError } = await client.auth.getUser();
        if (authError || !authData?.user?.id || authData.user.id !== window.currentUser.id) {
            throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại rồi thử tạo đơn.');
        }

        // Save UID/Server to user_game_accounts if checkbox is checked (never stores password)
        const saveCheckbox = document.getElementById('saveAccountCheckbox');
        if (saveCheckbox?.checked && uidVal) {
            try {
                const { data: existing } = await client
                    .from('user_game_accounts')
                    .select('id')
                    .eq('user_id', authData.user.id)
                    .eq('uid', uidVal)
                    .limit(1);
                if (!existing || !existing.length) {
                    await client.from('user_game_accounts').insert({
                        user_id: authData.user.id,
                        game: (GAME_INFO[currentGameId] || GAME_INFO.default).name,
                        uid: uidVal,
                        server,
                        nickname: account.split('@')[0].slice(0, 40) || 'Traveler',
                        notes: `Login: ${loginMethod}`
                    });
                }
            } catch (_) {}
        }

        const order = await OrderAPI.topup(client, authData.user.id, currentSelectedPackage.id, server, loginMethod, account, password, phone, notes);
        showCheckoutMessage('Đã tạo đơn. Đang chuyển đến trang thanh toán...', 'success');
        window.location.href = `checkout.html?order=${encodeURIComponent(order.order_code || order.id)}`;
    } catch (err) {
        console.error('Lỗi tạo đơn nạp game:', err);
        showCheckoutMessage(err.message?.includes('Authenticated owner required') ? 'Không xác định được chủ đơn. Vui lòng tải lại trang và thử lại; nếu vẫn lỗi, liên hệ CSKH.' : (err.message || 'Không thể tạo đơn. Vui lòng kiểm tra lại hoặc liên hệ Zalo.'));
    } finally {
        if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = originalText; }
        if (mobileBtn) { mobileBtn.disabled = false; mobileBtn.removeAttribute('aria-busy'); mobileBtn.textContent = mobileText; }
    }
}

// ==========================================
// INIT ROUTER
// ==========================================
// Keep the shared top-up header aligned with the actual Supabase session.
function syncTopupAccountLink() {
    const signedIn = Boolean(window.currentUser?.id);
    const returnPath = currentSelectedPackage?.id ? buildTopupReturnPath(currentSelectedPackage.id) : window.location.pathname + window.location.search;
    const href = signedIn ? '/dashboard.html' : '/login.html?form=login&next=' + encodeURIComponent(returnPath);
    const name = localStorage.getItem('username') || window.currentUser?.user_metadata?.display_name || 'Tài khoản';
    [document.getElementById('ngAccountLink'), document.getElementById('lpMobileAccount')].forEach(link => {
        if (!link) return;
        link.href = href;
        link.textContent = signedIn ? name + ' / Đơn hàng' : 'Đăng nhập / Đăng ký';
        link.title = signedIn ? 'Mở tài khoản và đơn hàng' : 'Đăng nhập để tiếp tục';
    });
}
window.addEventListener('namcumz-auth-updated', syncTopupAccountLink);
document.addEventListener('DOMContentLoaded', () => {
    syncTopupAccountLink();

    initTicker();
    if (document.getElementById('sliderTrack')) initCatalogPage();
    if (document.getElementById('pkgGrid')) initDetailPage();
    initZaloWidget();
    document.querySelectorAll('.ng-faq-question').forEach((button, index) => {
        const answer = button.nextElementSibling;
        if (!answer) return;
        answer.id = 'faqAnswer' + index;
        answer.hidden = true;
        button.setAttribute('aria-controls', answer.id);
        button.setAttribute('aria-expanded', 'false');
        button.addEventListener('click', () => {
            const opening = button.getAttribute('aria-expanded') !== 'true';
            button.classList.toggle('active', opening);
            button.setAttribute('aria-expanded', String(opening));
            answer.hidden = !opening;
        });
    });
});

// ==========================================
// 8. FLOATING ZALO WIDGET
// ==========================================
function initZaloWidget() {
    if (document.getElementById('nc-ai-btn') || document.querySelector('.lp-support-float')) return;
    const link = document.createElement('a');
    link.className = 'ng-zalo-float';
    link.href = ZALO_LINK;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Liên hệ Zalo CSKH');
    link.innerHTML = '<i class="fa-regular fa-comment-dots" aria-hidden="true"></i><span>CSKH</span>';
    document.body.appendChild(link);
}
