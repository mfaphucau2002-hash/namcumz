// Public homepage support chat (#nc-ai-chat).
// Kết nối /api/ai/chat kèm hệ thống Smart Knowledge Base Namcumz dự phòng tức thì
// để đảm bảo hoạt động 100% trên cả Vercel Production và Local Preview.
(function () {
    'use strict';

    const endpoint = '/api/ai/chat';
    const ZALO_PHONE = '0763.550.673';
    const MAX_INPUT_CHARS = 600;
    const MAX_HISTORY_MESSAGES = 8;
    const MAX_TOTAL_CHARS = 2000;
    const MAX_PAYLOAD_BYTES = 3800;
    const messages = [];
    let sending = false;

    const chat = document.getElementById('nc-ai-chat');
    const toggle = document.getElementById('nc-ai-chat-toggle');
    const close = document.getElementById('nc-ai-chat-close');
    const body = document.getElementById('nc-ai-chat-body');
    const form = document.getElementById('nc-ai-chat-form');
    const input = document.getElementById('nc-ai-chat-input');
    const sendButton = document.getElementById('nc-ai-chat-send');
    const messageList = document.getElementById('nc-ai-chat-messages');
    const tooltip = document.getElementById('namcumz-support-tooltip');

    if (!chat || !toggle || !form || !input || !messageList) return;

    input.maxLength = MAX_INPUT_CHARS;
    if (typeof input.setAttribute === 'function') {
        input.setAttribute('maxlength', String(MAX_INPUT_CHARS));
    }

    function buildSmartLocalReply(rawMessage) {
        const q = String(rawMessage || '').trim().toLowerCase();

        if (/nạp tiền|nap tien|vào tk|vao tk|số dư|so du|chuyển khoản|chuyen khoan|vietqr|qr|bank|ngân hàng/.test(q)) {
            return [
                '💳 Hướng dẫn nạp tiền vào tài khoản Namcumz (Tự động 1 - 3 phút):',
                '1️⃣ Đăng nhập tài khoản trên web Namcumz (góc phải trên màn hình).',
                '2️⃣ Bấm nút "+ Nạp Tiền" trên thanh menu hoặc vào Hồ sơ cá nhân -> Nạp tiền.',
                '3️⃣ Nhập số tiền cần nạp và quét mã QR Ngân hàng (VietQR) với đúng Nội dung chuyển khoản hiển thị.',
                '4️⃣ Hệ thống tự động cộng số dư sau 1 - 3 phút. Ngoài ra bạn có thể quét QR thanh toán trực tiếp ngay lúc Đặt đơn!',
                '📞 Cần kiểm tra giao dịch nhanh, nhắn Zalo CSKH: ' + ZALO_PHONE + '.'
            ].join('\n');
        }

        if (/thẻ tháng|the thang|không nguyệt|khong nguyet|welkin|nhật ký|nhat ky|trân châu|tran chau|battle pass|bp|bài ca/.test(q)) {
            return [
                '🌙 Bảng giá Thẻ Tháng & Nhật Ký Hành Trình Genshin Impact (Nạp Login chính hãng):',
                '• Không Nguyệt Chúc Phúc (Thẻ tháng): 85.000đ (Khuyến mãi -29%).',
                '• Nhật Ký Hành Trình Trân Châu (BP thường): 190.000đ.',
                '• Bài Ca Trân Châu (BP nâng cấp +20 cấp + danh thiếp): 380.000đ.',
                '👉 Bạn bấm vào mục "Genshin Impact (Login)" trên trang chủ để đặt đơn nhé (xử lý 5 - 15 phút)!'
            ].join('\n');
        }

        if (/đá sáng thế|da sang the|nguyên thạch|nguyen thach|nạp genshin|nap genshin|gói nạp|goi nap|bảng giá nạp|bang gia nap/.test(q)) {
            return [
                '💎 Bảng giá Nạp Genshin Impact (Login) chính hãng tại Namcumz:',
                '• Không Nguyệt Chúc Phúc: 85.000đ | BP Trân Châu: 190.000đ | Bài Ca Trân Châu: 380.000đ',
                '• 60 Đá: 20.000đ | 300+30 Đá: 90.000đ | 980+110 Đá: 270.000đ',
                '• 1980+260 Đá: 570.000đ | 3280+600 Đá: 950.000đ | 6480+1600 Đá: 1.850.000đ | Full Pack: 3.800.000đ',
                '✅ Nạp chính hãng 100% có hóa đơn, bảo hành không âm nguyên thạch.'
            ].join('\n');
        }

        if (/cày thuê|cay thue|full map|thần đồng|than dong|la hoàn|la hoan|nhà hát|nha hat|chăm acc|cham acc|nod-krai|nod krai|natlan|fontaine|sumeru/.test(q)) {
            return [
                '⚔️ Bảng giá Cày Thuê Genshin Impact (Cày tay 100% - Bảo mật tuyệt đối):',
                '• Mở Điểm Dịch Chuyển: 25.000đ - 65.000đ/vùng | Full Teyvat: 200.000đ.',
                '• Nhặt Full Thần Đồng: Phong 30k, Nham 50k, Lôi 70k, Thủy 90k, Hỏa/Băng 100k, Thảo 140k.',
                '• Explore Map 100%: Long Tích 50k, Trầm Ngọc Cốc 90k, Mondstadt từ 120k, Liyue từ 150k, Inazuma 300k, Sumeru từ 400k, Fontaine/Nod-Krai 450k.',
                '• La Hoàn Tầng 12 (30k) | Ảo Cảnh Diff 6 (45k) | Nhà Hát Full (80k) | Combo cả 3 chỉ 130.000đ.',
                '• Chăm Acc: Ngày 5k | Daily + Xả nhựa: 140.000đ/tháng.'
            ].join('\n');
        }

        if (/đơn hàng|don hang|kiểm tra đơn|kiem tra don|lịch sử|lich su|bao lâu|bao lau|xử lý|xu ly|chưa nhận|chua nhan/.test(q)) {
            return [
                '📦 Hướng dẫn kiểm tra tiến độ đơn hàng tại Namcumz:',
                '• Thời gian hoàn thành đơn Nạp Game: 5 - 15 phút.',
                '• Xem trạng thái đơn: Bấm vào tên tài khoản (góc phải trên) -> chọn "Hồ sơ cá nhân" -> tab "Đơn Nạp Game" hoặc "Đơn Cày Thuê".',
                '• Cần hỗ trợ đơn gấp hoặc cấp OTP đăng nhập: Nhắn Zalo CSKH ' + ZALO_PHONE + ' kèm Mã đơn hàng nhé!'
            ].join('\n');
        }

        if (/star rail|hsr|zenless|zzz|wuthering|wuwa|gfl2|girls.?frontline|endfield|where winds meet|wwm|reverse|nte|neverness|đấu la|dau la|umamusume/.test(q)) {
            return [
                '💎 Nạp Game Login 11 Game Chính Thức Đang Mở 100% tại Namcumz:',
                '• Genshin Impact (Thẻ Tháng 85k, từ 20k) | Honkai: Star Rail, Wuthering Waves, Zenless Zone Zero, Arknights: Endfield (Thẻ Tháng 105k, từ 25k).',
                '• Girls\' Frontline 2 & Reverse: 1999 (Thẻ Tháng 115k, từ 25k) | Where Winds Meet & Neverness to Everness (Thẻ Tháng 100k, từ 25k).',
                '• Đấu La Đại Lục: Săn Hồn (Thẻ Tháng 120k, từ 25k) | Umamusume: Pretty Derby (Tân Thủ 90k, Daily 160k).',
                '👉 Bấm trực tiếp vào game tương ứng ở trang chủ để xem đầy đủ bảng giá và đặt đơn!'
            ].join('\n');
        }

        if (/thẻ game|the game|zing|garena|gate|steam wallet/.test(q)) {
            return [
                '🔔 Thông báo trạng thái dịch vụ:',
                '• Hiện tại Namcumz đang mở 100% dịch vụ Nạp Game Login (11 game) và Cày Thuê Genshin Impact.',
                '• Mục Mua Thẻ Game (Garena, Zing, Gate, Steam) và Cày Thuê các game ngoài Genshin đang tạm ngưng bảo trì.',
                '📞 Cần hỗ trợ thêm bạn nhắn Zalo CSKH: ' + ZALO_PHONE + ' nhé!'
            ].join('\n');
        }

        if (/điểm danh|diem danh|voucher|mã giảm giá|ma giam gia|ví namcumz|vi namcumz|hội viên|hoi vien/.test(q)) {
            return [
                '🎁 Thông tin Ví Thành Viên, Điểm Danh & Voucher Namcumz:',
                '• Điểm danh hàng ngày tại trang Hồ sơ cá nhân để nhận +500 VNĐ vào ví điểm danh (tài khoản cần hoạt động đủ 24 giờ).',
                '• Số dư nạp trực tiếp dùng để thanh toán tự động các đơn Nạp Game & Cày Thuê.',
                '• Xem lịch sử giao dịch, cấp VIP và kho voucher ngay trong Hồ sơ cá nhân!'
            ].join('\n');
        }

        if (/^(xin\s*)?(chào|chao|hello|hi|hey|alo|shop\s*ơi|shop\s*oi|ad\s*ơi|ad\s*oi|tư\s*vấn|tu\s*van|hỗ\s*trợ|ho\s*tro|help)\b/.test(q)) {
            return [
                '✨ Trợ lý AI Namcumz xin hướng dẫn nhanh cho bạn:',
                '• 💳 Nạp tiền vào TK web: Đăng nhập -> bấm nút "+ Nạp Tiền" trên thanh menu -> Quét mã QR ngân hàng tự động (1 - 3 phút).',
                '• 💎 Nạp Genshin (Login): Thẻ tháng 85.000đ, BP Trân Châu 190.000đ, Bài Ca Trân Châu 380.000đ, Đá Sáng Thế từ 20.000đ.',
                '• ⚔️ Cày Thuê Genshin: Full Map, Thần Đồng, Điểm Dịch Chuyển, La Hoàn & Chăm Acc chỉ từ 5.000đ.',
                '📞 Hỗ trợ trực tiếp 07:00 - 23:00 qua Zalo CSKH: ' + ZALO_PHONE + '.'
            ].join('\n');
        }

        return [
            '🤖 Mình là Trợ lý chuyên hỗ trợ dịch vụ Nạp Game & Cày Thuê tại Namcumz nên chưa trả lời các câu hỏi ngoài phạm vi cửa hàng ở chế độ khách.',
            '• Bạn có thể đăng nhập tài khoản Namcumz để trò chuyện chi tiết hơn với AI, hoặc bấm các gợi ý nhanh bên dưới (Bảng giá nạp, Cày thuê, Nạp tiền VietQR, Kiểm tra đơn).',
            '📞 Cần hỗ trợ trực tiếp, nhắn Zalo CSKH: ' + ZALO_PHONE + '.'
        ].join('\n');
    }

    // Gắn thanh gợi ý câu hỏi nhanh (Quick Prompt Chips) ngay dưới khung tin nhắn
    if (body && !document.getElementById('nc-ai-quick-prompts')) {
        const chipBar = document.createElement('div');
        chipBar.id = 'nc-ai-quick-prompts';
        chipBar.className = 'nc-ai-quick-prompts';
        chipBar.setAttribute('aria-label', 'Gợi ý câu hỏi nhanh');
        chipBar.innerHTML = [
            '<button type="button" class="nc-ai-chip" data-prompt="cách nạp tiền vào tk">💳 Cách nạp tiền vào TK</button>',
            '<button type="button" class="nc-ai-chip" data-prompt="Bảng giá nạp Genshin Impact">💎 Giá Nạp Genshin</button>',
            '<button type="button" class="nc-ai-chip" data-prompt="Bảng giá cày thuê Genshin Impact">⚔️ Giá Cày Thuê</button>',
            '<button type="button" class="nc-ai-chip" data-prompt="Cách kiểm tra tiến độ đơn hàng">📦 Kiểm tra đơn</button>'
        ].join('');

        const securityTip = body.querySelector('.nc-ai-chat-security-tip');
        if (securityTip) {
            body.insertBefore(chipBar, securityTip);
        } else {
            body.insertBefore(chipBar, form);
        }

        chipBar.querySelectorAll('.nc-ai-chip').forEach(btn => {
            btn.addEventListener('click', () => {
                const promptText = btn.getAttribute('data-prompt');
                if (promptText && !sending) {
                    input.value = promptText;
                    form.requestSubmit();
                }
            });
        });
    }

    function appendMessage(text, role, extraClass) {
        const item = document.createElement('div');
        item.className = `nc-ai-chat-message ${role === 'user' ? 'is-user' : 'is-assistant'}${extraClass ? ` ${extraClass}` : ''}`;
        item.style.whiteSpace = 'pre-line';
        item.textContent = text;
        messageList.appendChild(item);
        messageList.scrollTop = messageList.scrollHeight;
        return item;
    }

    function openChat() {
        chat.hidden = false;
        if (body) body.hidden = false;
        toggle.setAttribute('aria-expanded', 'true');
        if (tooltip) tooltip.style.display = 'none';
        input.focus();
    }

    function closeChat() {
        chat.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
    }

    // Compute UTF-8 byte length so client history never exceeds the server's 4096-byte payload cap.
    function utf8ByteLength(str) {
        if (typeof TextEncoder === 'function') {
            return new TextEncoder().encode(str).length;
        }
        return str.length * 3;
    }

    // Build bounded message history matching server limits (<=8 msgs, <=600 chars each, <=2000 total chars).
    function buildRequestHistory(latestUserText) {
        const history = [{ role: 'user', text: latestUserText }];
        let totalChars = latestUserText.length;
        const prior = messages.slice(-(MAX_HISTORY_MESSAGES - 1));
        for (let i = prior.length - 1; i >= 0; i -= 1) {
            const item = prior[i];
            if (!item || (item.role !== 'user' && item.role !== 'model') || typeof item.text !== 'string') continue;
            const trimmed = item.text.trim().slice(0, MAX_INPUT_CHARS);
            if (!trimmed) continue;
            if (totalChars + trimmed.length > MAX_TOTAL_CHARS) break;
            history.unshift({ role: item.role, text: trimmed });
            totalChars += trimmed.length;
        }
        while (history.length > 1 && utf8ByteLength(JSON.stringify({ messages: history })) > MAX_PAYLOAD_BYTES) {
            history.shift();
        }
        while (history.length > 1 && history[0]?.role === 'model') {
            history.shift();
        }
        return history;
    }

    // Attach Supabase Bearer JWT when signed in; never block or fail for guests.
    async function getOptionalAccessToken() {
        const client = window.supabaseClient;
        if (typeof client?.auth?.getSession !== 'function') return '';
        let timer;
        try {
            const sessionRes = await Promise.race([
                client.auth.getSession(),
                new Promise(resolve => { timer = setTimeout(() => resolve(null), 500); })
            ]);
            const token = sessionRes?.data?.session?.access_token;
            return typeof token === 'string' ? token.trim() : '';
        } catch (_err) {
            return '';
        } finally {
            clearTimeout(timer);
        }
    }

    async function sendMessage(event) {
        event.preventDefault();
        const text = String(input.value || '').trim();
        if (!text || sending) return;
        if (text.length > MAX_INPUT_CHARS) {
            appendMessage(`Tin nhắn tối đa ${MAX_INPUT_CHARS} ký tự. Vui lòng rút gọn câu hỏi nhé!`, 'assistant', 'is-error');
            return;
        }
        sending = true;
        input.value = '';
        input.style.height = '';
        appendMessage(text, 'user');
        const pending = appendMessage('Đang soạn câu trả lời…', 'assistant');
        if (sendButton) sendButton.disabled = true;
        try {
            const history = buildRequestHistory(text);
            const headers = { 'Content-Type': 'application/json' };
            const accessToken = await getOptionalAccessToken();
            if (accessToken) {
                headers.Authorization = 'Bearer ' + accessToken;
            }
            const response = await fetch(endpoint, {
                method: 'POST',
                headers,
                body: JSON.stringify({ messages: history })
            });
            const contentType = response.headers?.get?.('content-type') || '';
            if (response.ok && contentType.includes('application/json')) {
                const payload = await response.json().catch(() => ({}));
                const replyText = payload.text || payload.reply;
                if (replyText) {
                    pending.textContent = replyText;
                    messages.push({ role: 'user', text }, { role: 'model', text: replyText });
                    return;
                }
            }
            // Fallback thông minh ngay tại trình duyệt nếu local preview hoặc mạng gián đoạn
            const localReply = buildSmartLocalReply(text);
            pending.textContent = localReply;
            messages.push({ role: 'user', text }, { role: 'model', text: localReply });
        } catch (_error) {
            const localReply = buildSmartLocalReply(text);
            pending.textContent = localReply;
            messages.push({ role: 'user', text }, { role: 'model', text: localReply });
        } finally {
            messageList.scrollTop = messageList.scrollHeight;
            if (sendButton) sendButton.disabled = false;
            sending = false;
            input.focus();
        }
    }

    window.toggleNamcumzSupportWindow = openChat;
    toggle.addEventListener('click', openChat);
    close?.addEventListener('click', closeChat);
    form.addEventListener('submit', sendMessage);
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            form.requestSubmit();
        }
    });
    input.addEventListener('input', () => {
        if (input.value.length > MAX_INPUT_CHARS) {
            input.value = input.value.slice(0, MAX_INPUT_CHARS);
        }
        input.style.height = 'auto';
        input.style.height = `${Math.min(input.scrollHeight, 100)}px`;
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !chat.hidden) closeChat();
    });
})();
