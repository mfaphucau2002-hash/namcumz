/**
 * NAMCUMZ — HOMEPAGE CORE SCRIPT
 * High-performance ambient particles, Banner slider, Podium, Live ticker, Eco mode, Widgets
 */

(function() {
    'use strict';

    // Set by initAnimeParticles so Eco Mode can resume the canvas loop when switched off.
    let restartAnimeParticles = null;

    /* ================= 1. CANVAS AMBIENT PARTICLES ================= */
    function initAnimeParticles() {
        const canvas = document.getElementById('anime-particles');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        let width = canvas.width = window.innerWidth;
        let height = canvas.height = window.innerHeight;

        let isMobile = window.innerWidth < 768;
        let particles = [];
        let isRunning = false;
        let rafId = 0;
        let lastFrameTime = 0;

        function createParticles() {
            particles = [];
            isMobile = window.innerWidth < 768;
            const rawCount = Math.floor(width / 45);
            // Giảm 60% số lượng hạt trên thiết bị di động (giữ lại 40%)
            const count = isMobile ? Math.max(5, Math.floor(rawCount * 0.4)) : Math.min(35, rawCount);

            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    radius: isMobile ? (Math.random() * 1.6 + 0.8) : (Math.random() * 2 + 1),
                    color: Math.random() > 0.5 ? 'rgba(0, 242, 254, ' : 'rgba(247, 37, 133, ',
                    alpha: Math.random() * 0.6 + 0.2,
                    vx: (Math.random() - 0.5) * (isMobile ? 0.25 : 0.4),
                    vy: (Math.random() - 0.5) * (isMobile ? 0.25 : 0.4)
                });
            }
        }

        createParticles();

        window.addEventListener('resize', () => {
            width = canvas.width = window.innerWidth;
            height = canvas.height = window.innerHeight;
            createParticles();
        }, { passive: true });

        // Tần số quét: 30 FPS trên mobile để tiết kiệm pin và chống nóng máy; 60 FPS trên desktop
        function tick(timestamp) {
            if (!isRunning || document.hidden || document.body.classList.contains('perf-eco-mode')) {
                isRunning = false;
                return;
            }

            const targetInterval = isMobile ? 33.33 : 16.66; // 30 FPS vs 60 FPS
            const elapsed = timestamp - lastFrameTime;

            if (elapsed >= targetInterval) {
                lastFrameTime = timestamp - (elapsed % targetInterval);

                ctx.clearRect(0, 0, width, height);
                ctx.shadowBlur = isMobile ? 0 : 8;
                for (let i = 0; i < particles.length; i++) {
                    const p = particles[i];
                    p.x += p.vx;
                    p.y += p.vy;
                    if (p.x < 0) p.x = width;
                    if (p.x > width) p.x = 0;
                    if (p.y < 0) p.y = height;
                    if (p.y > height) p.y = 0;

                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                    ctx.fillStyle = p.color + p.alpha + ')';
                    // Tắt shadowBlur trên mobile để tối ưu GPU fill-rate vượt bậc
                    if (!isMobile) {
                        ctx.shadowColor = p.color + '0.8)';
                    }
                    ctx.fill();
                }
            }

            rafId = requestAnimationFrame(tick);
        }

        function startLoop() {
            if (isRunning || document.hidden || document.body.classList.contains('perf-eco-mode')) return;
            isRunning = true;
            lastFrameTime = performance.now();
            rafId = requestAnimationFrame(tick);
        }

        function stopLoop() {
            isRunning = false;
            ctx.clearRect(0, 0, width, height);
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
        }

        // Page Visibility API: Dừng hoàn toàn vòng lặp khi chuyển tab
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                stopLoop();
            } else {
                startLoop();
            }
        });

        restartAnimeParticles = startLoop;
        startLoop();
    }

    /* ================= 2. ECO MODE TOGGLE ================= */
    if (typeof window.applyEcoMode !== 'function') {
        window.applyEcoMode = function(on) {
            const isEco = Boolean(on);
            document.body.classList.toggle('perf-eco-mode', isEco);
            try {
                localStorage.setItem('namcumz_eco_mode', isEco ? '1' : '0');
            } catch (_) {}
            const btns = document.querySelectorAll('.perf-toggle-btn, #lpEcoToggle');
            btns.forEach(b => {
                b.setAttribute('aria-pressed', String(isEco));
                b.classList.toggle('active', isEco);
            });
            if (!isEco && typeof restartAnimeParticles === 'function') restartAnimeParticles();
            return isEco;
        };
    }

    if (typeof window.toggleEcoMode !== 'function') {
        window.toggleEcoMode = function(e) {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            const next = !document.body.classList.contains('perf-eco-mode');
            return window.applyEcoMode(next);
        };
    }

    function initEcoMode() {
        let isEco = false;
        try {
            isEco = localStorage.getItem('namcumz_eco_mode') === '1' || localStorage.getItem('duck_eco_mode') === '1';
        } catch (_) {}
        window.applyEcoMode(isEco);
    }

    /* ================= 3. BANNER SLIDER ================= */
    function initBannerSlider() {
        const track = document.getElementById('donate-slider');
        const dotsContainer = document.getElementById('slider-dots');
        if (!track || !dotsContainer) return;

        const slides = track.querySelectorAll('img');
        if (!slides || slides.length === 0) return;

        let currentIndex = 0;
        let slideInterval = null;

        dotsContainer.innerHTML = '';
        slides.forEach((_, idx) => {
            const dot = document.createElement('div');
            dot.classList.add('slider-dot');
            if (idx === 0) dot.classList.add('active');
            dot.addEventListener('click', () => {
                goToSlide(idx);
                resetInterval();
            });
            dotsContainer.appendChild(dot);
        });

        const dots = dotsContainer.querySelectorAll('.slider-dot');

        function goToSlide(index) {
            currentIndex = index;
            track.style.transform = `translateX(-${currentIndex * 100}%)`;
            dots.forEach((d, i) => {
                d.classList.toggle('active', i === currentIndex);
            });
        }

        function nextSlide() {
            if (document.hidden || document.body.classList.contains('perf-eco-mode')) return;
            currentIndex = (currentIndex + 1) % slides.length;
            goToSlide(currentIndex);
        }

        function resetInterval() {
            clearInterval(slideInterval);
            slideInterval = setInterval(nextSlide, 5000);
        }

        resetInterval();

        // Stop autoplay while the tab is hidden or the user prefers reduced motion.
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) clearInterval(slideInterval);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) clearInterval(slideInterval);
            else if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) resetInterval();
        });

        // Pause on mouse hover
        const wrapper = track.parentElement;
        if (wrapper) {
            wrapper.addEventListener('mouseenter', () => clearInterval(slideInterval));
            wrapper.addEventListener('mouseleave', resetInterval);
        }
    }

        /* ================= 4. LIVE TICKER RUNNER ================= */
    function initOrdersTicker() {
        const track = document.getElementById('ticker-marquee-track');
        if (!track) return;

        const bar = document.getElementById('cyber-ticker-bar');
        if (bar) {
            bar.addEventListener('mouseenter', () => {
                track.style.animationPlayState = 'paused';
            });
            bar.addEventListener('mouseleave', () => {
                track.style.animationPlayState = 'running';
            });
        }
    }

/* ================= 5. FLASH SALE COUNTDOWN WIDGET ================= */
    function initFlashSaleWidget() {
        const widget = document.getElementById('nc-flash-sale-pill-widget') || document.getElementById('duck-flash-sale-pill-widget');
        const timerEl = document.getElementById('fsw-timer');
        if (!widget || !timerEl) return;

        let totalSeconds = 1 * 3600 + 37 * 60 + 41; // 01:37:41

        function updateDisplay() {
            if (totalSeconds <= 0) {
                totalSeconds = 2 * 3600;
            }
            const h = Math.floor(totalSeconds / 3600);
            const m = Math.floor((totalSeconds % 3600) / 60);
            const s = totalSeconds % 60;
            timerEl.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
            totalSeconds--;
        }

        updateDisplay();
        setInterval(updateDisplay, 1000);

        widget.classList.add('active');

        window.closeFlashSaleWidget = function(e) {
            if (e) e.stopPropagation();
            widget.style.display = 'none';
        };
    }

    /* ================= 6. FLOATING SUPPORT WIDGET ================= */
    window.closeNamcumzSupportTooltip = function(e) {
        if (e) e.stopPropagation();
        const tooltip = document.getElementById('namcumz-support-tooltip');
        if (tooltip) tooltip.style.display = 'none';
    };

    window.toggleNamcumzSupportWindow = function() {
        // Open Zalo customer service
        window.open('https://zalo.me/0763550673', '_blank');
    };

    /* ================= 6B. MAINTENANCE SERVICE NOTIFICATION ================= */
    let maintToastTimer = null;
    window.notifyServiceMaintenance = function(serviceName) {
        let toast = document.getElementById('ncMaintToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'ncMaintToast';
            toast.className = 'nc-maint-toast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            document.body.appendChild(toast);
        }
        const safeName = String(serviceName || 'Dịch vụ này').replace(/[<>]/g, '');
        toast.innerHTML =
            '<div class="nc-maint-toast-icon"><i class="fas fa-pause-circle"></i></div>' +
            '<div class="nc-maint-toast-body">' +
                '<strong>' + safeName + ': tạm ngưng nhận đơn</strong>' +
                '<span>Shop hiện chỉ mở đơn cho <b>Genshin Impact</b> (nạp qua Login và cày thuê). Các tựa game khác sẽ mở lại sau khi chốt bảng giá mới.</span>' +
                '<div class="nc-maint-toast-actions">' +
                    '<a href="/caythue.html?game=genshin" class="nc-maint-toast-btn primary"><i class="fas fa-compass"></i> Cày thuê Genshin</a>' +
                    '<a href="/napgame-detail.html?game=genshin&type=login" class="nc-maint-toast-btn secondary"><i class="fas fa-gem"></i> Nạp Genshin</a>' +
                    '<a href="https://zalo.me/0763550673" target="_blank" rel="noopener noreferrer" class="nc-maint-toast-btn secondary"><i class="fas fa-comment-dots"></i> Zalo 0763.550.673</a>' +
                '</div>' +
            '</div>' +
            '<button type="button" class="nc-maint-toast-close" aria-label="Đóng thông báo">&times;</button>';
        const closeBtn = toast.querySelector('.nc-maint-toast-close');
        if (closeBtn) closeBtn.onclick = () => toast.classList.remove('is-visible');
        requestAnimationFrame(() => toast.classList.add('is-visible'));
        clearTimeout(maintToastTimer);
        maintToastTimer = setTimeout(() => toast.classList.remove('is-visible'), 6000);
    };

    
    /* ================= 6C. SUPERDESIGN M1 CATEGORY TAB FILTER ================= */
    window.filterHomeServices = function(category, btnEl) {
        const tabs = document.querySelectorAll('.nc-sd1-filter-tab');
        tabs.forEach(t => t.classList.toggle('active', t === btnEl || t.getAttribute('data-filter') === category));

        const spotlight = document.getElementById('ncSpotlightGrid');
        const caythueGrid = document.getElementById('game-list');
        const caythueTitle = caythueGrid ? caythueGrid.previousElementSibling?.previousElementSibling : null;
        const napgameGrid = document.getElementById('recharge-game-list');
        const napgameTitle = document.getElementById('recharge-heading');
        const cardGrid = document.getElementById('card-game-list');
        const cardTitle = cardGrid ? cardGrid.previousElementSibling?.previousElementSibling : null;

        const showAll = !category || category === 'all';
        if (spotlight) spotlight.style.display = (showAll || category === 'caythue' || category === 'napgame') ? '' : 'none';

        if (caythueGrid) caythueGrid.style.display = (showAll || category === 'caythue') ? '' : 'none';
        if (caythueTitle && caythueTitle.classList.contains('section-title')) {
            caythueTitle.style.display = (showAll || category === 'caythue') ? '' : 'none';
        }

        if (napgameGrid) napgameGrid.style.display = (showAll || category === 'napgame') ? '' : 'none';
        if (napgameTitle) napgameTitle.style.display = (showAll || category === 'napgame') ? '' : 'none';

        if (cardGrid) cardGrid.style.display = (showAll || category === 'thegame') ? '' : 'none';
        if (cardTitle && cardTitle.classList.contains('section-title')) {
            cardTitle.style.display = (showAll || category === 'thegame') ? '' : 'none';
        }
    };

    /* ================= 7. MOBILE MENU ================= */
    window.toggleMobileMenu = function(e) {
        if (e) e.preventDefault();
        const nav = document.querySelector('.nav-links');
        const toggle = document.getElementById('mobile-menu');
        if (nav && toggle) {
            nav.classList.toggle('active');
            toggle.classList.toggle('is-active');
        }
    };

    document.querySelectorAll('.nav-links a').forEach(a => {
        a.addEventListener('click', () => {
            const nav = document.querySelector('.nav-links');
            const toggle = document.getElementById('mobile-menu');
            if (nav && toggle && nav.classList.contains('active')) {
                nav.classList.remove('active');
                toggle.classList.remove('is-active');
            }
        });
    });

    /* ================= 8. NAV DROPDOWN & ANNOUNCEMENT BAR ================= */
    window.closeAnnouncementBar = function() {
        const bar = document.getElementById('lpAnnouncementBar');
        if (bar) {
            bar.classList.add('is-closing');
            try { sessionStorage.setItem('namcumz_announcement_closed', '1'); } catch (_) {}
            setTimeout(() => { if (bar.parentNode) bar.parentNode.removeChild(bar); }, 250);
        }
    };

    try {
        if (sessionStorage.getItem('namcumz_announcement_closed') === '1') {
            const bar = document.getElementById('lpAnnouncementBar');
            if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
        }
    } catch (_) {}

    window.toggleNavDropdown = function(e, btn) {
        if (e) e.stopPropagation();
        const parent = btn.closest('.nav-dropdown');
        if (parent) {
            parent.classList.toggle('open');
            parent.classList.toggle('active');
        }
    };

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.nav-dropdown')) {
            document.querySelectorAll('.nav-dropdown.active, .nav-dropdown.open').forEach(d => {
                d.classList.remove('active');
                d.classList.remove('open');
            });
        }
    });

    /* ================= 9. AUTH STATE & MODAL INTEGRATION ================= */
    window.handleAuthOrProfile = function(e) {
        if (e) e.preventDefault();
        let user = null;
        try {
            const keys = Object.keys(localStorage);
            for (const k of keys) {
                if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
                    const data = JSON.parse(localStorage.getItem(k));
                    if (data && data.user) {
                        user = data.user;
                        break;
                    }
                }
            }
        } catch (_) {}
        user = user || window.currentUser || window.NAMCUMZ_PUBLIC_USER;
        if (user) {
            window.location.href = '/profile.html';
        } else {
            window.openAuthModal(e);
        }
    };

    function syncAuthState() {
        let user = null;
        try {
            const keys = Object.keys(localStorage);
            for (const k of keys) {
                if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
                    const data = JSON.parse(localStorage.getItem(k));
                    if (data && data.user) {
                        user = data.user;
                        break;
                    }
                }
            }
        } catch (_) {}
        user = user || window.currentUser || window.NAMCUMZ_PUBLIC_USER;

        const authActions = document.getElementById('lpAuthActions');
        const mobileAccount = document.getElementById('lpMobileAccount');

        const cachedName = localStorage.getItem('username');
        const displayName = (user && (cachedName || user.user_metadata?.display_name || (user.email ? user.email.split('@')[0] : 'Tài khoản'))) || 'Tài khoản';
        const label = `${displayName} / Đơn hàng`;

        if (authActions) {
            authActions.innerHTML = `
                <a class="lp-button lp-button-primary lp-header-cta" href="${user ? '/profile.html' : '/login.html?form=login'}" id="lpAccountCta" onclick="handleAuthOrProfile(event)">
                    ${label}
                </a>
            `;
        }
        if (mobileAccount) {
            mobileAccount.textContent = label;
            mobileAccount.href = user ? '/profile.html' : '/login.html?form=login';
        }
    }

    window.addEventListener('namcumz-auth-updated', syncAuthState);
    setTimeout(syncAuthState, 50);

    window.openAuthModal = function(e) {
        if (e) e.preventDefault();
        const overlay = document.getElementById('lpAuthOverlay');
        const frame = document.getElementById('lpAuthFrame');
        if (overlay && frame) {
            frame.src = '/login.html?form=login&embed=1';
            overlay.hidden = false;
        } else {
            window.location.href = '/login.html?form=login';
        }
    };

    window.closeAuthModal = function() {
        const overlay = document.getElementById('lpAuthOverlay');
        const frame = document.getElementById('lpAuthFrame');
        if (overlay) overlay.hidden = true;
        if (frame) frame.src = 'about:blank';
        syncAuthState();
    };

    // Close on overlay background click
    document.addEventListener('DOMContentLoaded', () => {
        const overlay = document.getElementById('lpAuthOverlay');
        if (overlay) {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) window.closeAuthModal();
            });
        }
        const closeBtn = document.querySelector('[data-auth-close]');
        if (closeBtn) {
            closeBtn.addEventListener('click', window.closeAuthModal);
        }
    });

    /* ================= INITIALIZATION ================= */
    function initWorkingHoursStatus() {
        const hour = new Date().getHours();
        const isOpen = hour >= 7 && hour < 23;
        const statusEls = document.querySelectorAll('.contact-status, #footerWorkingStatus');
        statusEls.forEach(el => {
            if (isOpen) {
                el.style.color = '#10b981';
                el.innerHTML = '<i class="fas fa-circle" style="font-size: 0.55rem; margin-right: 4px;"></i> ĐANG MỞ CỬA';
            } else {
                el.style.color = '#ef4444';
                el.innerHTML = '<i class="fas fa-circle" style="font-size: 0.55rem; margin-right: 4px;"></i> ĐÃ ĐÓNG CỬA';
            }
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        initAnimeParticles();
        initEcoMode();
        initBannerSlider();
        initOrdersTicker();
        initFlashSaleWidget();
        initWorkingHoursStatus();
        syncAuthState();
    });

})();
