// Offline regression checks: no credentials, network, or production writes.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
let checks = 0;
function check(name, fn) { fn(); checks++; console.log('PASS ' + name); }
for (const file of fs.readdirSync(path.join(root, 'assets/js')).filter(f => f.endsWith('.js'))) {
 check('JS syntax: ' + file, () => {
  const r = spawnSync(process.execPath, ['--check', path.join(root, 'assets/js', file)], {encoding:'utf8'});
  assert.equal(r.status, 0, r.error?.message || r.stderr);

 });
}
for (const file of fs.readdirSync(root).filter(f => f.endsWith('.html'))) {
 const html = fs.readFileSync(path.join(root, file), 'utf8');
 check('inline scripts: ' + file, () => {
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
   if (!/\bsrc\s*=|application\/ld\+json|type\s*=\s*["']module/i.test(m[1])) new vm.Script(m[2], {filename:file});
  }
 });
 if (html.includes('assets/js/app.js')) check('config before app: ' + file, () => {
  assert.ok(html.indexOf('assets/js/runtime-config.js') >= 0);
  assert.ok(html.indexOf('assets/js/runtime-config.js') < html.indexOf('assets/js/app.js'));
 });
}
for (const file of fs.readdirSync(path.join(root,'assets/css')).filter(f => f.endsWith('.css'))) {
 check('no NUL: '+file, () => assert.ok(!fs.readFileSync(path.join(root,'assets/css',file)).includes(0)));
}
const source = fs.readFileSync(path.join(root,'assets/js/app.js'),'utf8');
const elements = {};
const callbacks = {};
const storage = new Map();
const context = vm.createContext({
 window: {}, location:{hostname:'localhost'}, console,
 localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
 document:{getElementById:id=>elements[id]||null,addEventListener:(name,fn)=>callbacks[name]=fn,
 createElement:()=>({setAttribute(){}}),body:{prepend(){}},querySelectorAll:()=>[]},
 IntersectionObserver: class { observe(){} disconnect(){} },
 setTimeout(){},setInterval(){},alert(){},requestAnimationFrame(){},performance:{now:()=>0}
});
vm.runInContext(source,context);
check('guest cannot own a null-ID order or rate it',()=>{
 elements.grid = {innerHTML:'',insertAdjacentHTML(_,html){this.innerHTML+=html;},querySelectorAll:()=>[]};
 storage.set('isLoggedIn','true'); storage.set('userRole','super_admin');
 context.window.renderOrders([{id:'test',user_id:null,booster_id:null,status:'hoan_thanh',price:12345}], 'grid');
 assert.ok(!elements.grid.innerHTML.includes('data-val="12345"'));
 assert.ok(!elements.grid.innerHTML.includes('openRatingModal'));
});
check('chat HTML and attribute payloads are encoded',()=>{
 elements.chatMessages={insertAdjacentHTML(_,html){this.html=html;}};
 vm.runInContext(`appendMessage({sender_name:'<svg onload=alert(1)>',message:'<img src=x onerror=alert(1)> IMAGE:https://example.com/a" onerror="alert(2)'})`,context);
 const html=elements.chatMessages.html;
 assert.ok(!html.includes('<svg'));
 assert.ok(!html.includes('<img src=x'));
 assert.ok(!html.includes(' onerror="alert(2)'));
});
check('local preview without staging never creates a DB client',()=>{
 context.window.supabase={createClient(){throw new Error('Unexpected database connection');}};
 callbacks.DOMContentLoaded();
});
check('public auth bridge cannot be overwritten',()=>{
 context.window.currentUser={id:'forged'};
 assert.equal(context.window.currentUser,null);
});
check('login cannot promote the admin username',()=>assert.ok(!source.includes("user.toLowerCase() === 'admin'")));
check('top-up checkout cannot write plaintext credentials',()=>{
 const topup=fs.readFileSync(path.join(root,'assets/js/napgame.js'),'utf8');
 assert.ok(!topup.includes("from('orders').insert"));
});
check('staging customer sees approval and actual progress without legacy actions',()=>{
 context.window.NAMCUMZ_CONFIG={environment:'staging'};
 vm.runInContext("currentUser={id:'alice'}; verifiedRole='customer';",context);
 context.window.renderOrders([{id:'test',user_id:'alice',status:'cho_xu_ly',price:12000,version:1,progress:17,quote_accepted:false}], 'grid');
 assert.ok(elements.grid.innerHTML.includes('approve_quote'));
 assert.ok(elements.grid.innerHTML.includes('17%'));
 assert.ok(!elements.grid.innerHTML.includes('changeOrderStatus'));
});
check('staging admin actions replace direct edit/delete and escape result notes',()=>{
 vm.runInContext("currentUser={id:'admin'}; verifiedRole='admin';",context);
 context.window.renderOrders([{id:'test',user_id:'alice',kind:'boost',status:'cho_xu_ly',price:12000,version:1,paid_amount:0,quote_accepted:true,result_note:'<img src=x onerror=alert(1)>'}], 'grid');
 assert.ok(elements.grid.innerHTML.includes('&quot;quote&quot;'));
 assert.ok(elements.grid.innerHTML.includes('&quot;payment&quot;'));
 assert.ok(!elements.grid.innerHTML.includes('openEditOrderModal'));
 assert.ok(!elements.grid.innerHTML.includes('deleteOrder'));
 assert.ok(!elements.grid.innerHTML.includes('<img src=x'));
});
check('staging cancelled order has no workflow controls',()=>{
 context.window.renderOrders([{id:'test',user_id:'alice',kind:'boost',status:'cho_xu_ly',cancelled:true}], 'grid');
 assert.ok(elements.grid.innerHTML.includes('Đã hủy'));
 assert.ok(!elements.grid.innerHTML.includes('runOrderAction'));
});
check('credential fields never enter inline JavaScript',()=>{
 const admin=fs.readFileSync(path.join(root,'admin.html'),'utf8');
 assert.ok(!admin.includes("onclick=\"navigator.clipboard.writeText('${esc(data.account_"));
 assert.ok(admin.includes('data-copy-value="${esc(data.account_username)}"'));
 assert.ok(admin.includes('data-toggle-password="credPass"'));
 assert.ok(!source.includes("onclick=\"navigator.clipboard.writeText('${escapeHtml(data.account_"));
 assert.ok(source.includes('data-copy-value="${escapeHtml(data.account_username)}"'));
 assert.ok(source.includes('data-toggle-password="viewCredPassField"'));
});
check('credential viewer uses encrypted RPC only',()=>{
 const admin=fs.readFileSync(path.join(root,'admin.html'),'utf8');
 const app=source;
 const migration=fs.readFileSync(path.join(root,'_db/production_002_credentials_encryption.sql'),'utf8');
 assert.ok(admin.includes("rpc('get_order_credentials'"));
 assert.ok(app.includes("rpc('get_order_credentials'"));
 assert.ok(!admin.includes("from('order_credentials')"));
 assert.ok(!app.includes("from('order_credentials')"));
 assert.ok(app.includes("modal.classList.add('active')") && !app.includes("id=\"viewCredModal\" style=\"display:none"), 'dashboard viewCredModal must toggle .active class so .modal-overlay opacity becomes 1');
 assert.ok(migration.includes('account_password_ciphertext'));
 assert.ok(migration.includes('DROP COLUMN account_password'));
 assert.ok(migration.includes("vault.decrypted_secrets"));
});check('top-up checkout uses initialized shared Supabase client',()=>{
 const napgame=fs.readFileSync(path.join(root,'assets/js/napgame.js'),'utf8');
 assert.ok(napgame.includes('const client = supabaseClient;'));
 assert.ok(!napgame.includes('window.supabaseClient'));
});
check('game passwords preserve intentional whitespace',()=>{
 const napgame=fs.readFileSync(path.join(root,'assets/js/napgame.js'),'utf8');
 const release=fs.readFileSync(path.join(root,'_db/production_001_release.sql'),'utf8');
 assert.ok(napgame.includes("const password = document.getElementById('formPassword')?.value || '';"));
 assert.ok(release.includes('clean_pass text := p_password;'));
 assert.ok(!release.includes('clean_pass text := trim(p_password);'));
});
check('unsupported game packages never fall back to another game',()=>{
 const napgame=fs.readFileSync(path.join(root,'assets/js/napgame.js'),'utf8');
 assert.ok(napgame.includes("'default': []"));
 assert.ok(napgame.includes('if (!packages.length) {'));
 assert.ok(napgame.includes('renderUnsupportedGame(gameInfo);'));
});
check('profile review and claim inputs are encoded and server-owned',()=>{
 const profile=fs.readFileSync(path.join(root,'profile.html'),'utf8');
 assert.ok(profile.includes('${esc(order.review_comment || \'\')}'));
 assert.ok(!profile.includes('p_user_id: currentUserId'));
});check('cancelled orders move to a separate tab and leave active counts',()=>{
 const dashboard=fs.readFileSync(path.join(root,'dashboard.html'),'utf8');
 const admin=fs.readFileSync(path.join(root,'admin.html'),'utf8');
 assert.ok(source.includes("if (currentTab === 'cancelled')"));
 assert.ok(source.includes('if (order.cancelled) return false;'));
 assert.ok(source.includes('counts.cancelled++'));
 assert.ok(dashboard.includes("window.filterByTab('cancelled')"));
 assert.ok(admin.includes('if (!order.cancelled) {'));
});
check('order workflow and cancellation use the custom dialog',()=>{
 const actionStart=source.indexOf('window.runOrderAction = async function');
 const actionEnd=source.indexOf('// Encode untrusted text before inserting into HTML templates.',actionStart);
 const action=source.slice(actionStart,actionEnd);
 const admin=fs.readFileSync(path.join(root,'admin.html'),'utf8');
 assert.ok(action.includes('window.showOrderDialog'));
 assert.ok(!/\b(prompt|confirm|alert)\s*\(/.test(action));
 assert.ok(action.includes("title:'Cập nhật tiến độ'"));
 assert.ok(admin.includes("variant:'prompt', title:'Lý do hủy đơn'"));
 assert.ok(admin.includes('await loadAdminTable();'));
});
check('AI chat prices match catalog and no debug hook or static secret exists',()=>{
 const apiChat=fs.readFileSync(path.join(root,'api/ai/chat.js'),'utf8');
 const clientChat=fs.readFileSync(path.join(root,'assets/js/ai-chat.js'),'utf8');
 for (const src of [apiChat, clientChat]) {
  assert.ok(src.includes('90.000đ'), '300+30 crystals must be 90.000đ');
  assert.ok(src.includes('570.000đ'), '1980+260 crystals must be 570.000đ');
  assert.ok(src.includes('950.000đ'), '3280+600 crystals must be 950.000đ');
  assert.ok(!src.includes('95.000đ'), 'must not contain outdated 95.000đ price');
  assert.ok(!src.includes('580.000đ'), 'must not contain outdated 580.000đ price');
  assert.ok(!src.includes('920.000đ'), 'must not contain outdated 920.000đ price');
  assert.ok(src.includes('140.000đ/tháng'), 'monthly daily care must match 140.000đ/tháng');
 }
 assert.ok(!clientChat.includes('demoAi'), 'client ai-chat must not ship demoAi debug hook');
 assert.ok(!apiChat.includes('namcumz-ai-public-secret'), 'api chat must not hardcode public HMAC fallback secret');
});
check('profile.js has clean formatting and no duplicate order filter assignment',()=>{
 const profileJs=fs.readFileSync(path.join(root,'assets/js/profile.js'),'utf8');
 const filterMatches=profileJs.match(/state\.orders\s*=\s*\(data\s*\|\|\s*\[\]\)\.filter\(o\s*=>\s*o\.kind\s*!==\s*'deposit'\);/g)||[];
 assert.equal(filterMatches.length, 1, 'state.orders deposit filter should appear exactly once');
 assert.ok(!profileJs.includes("</div><div>` : '<div>'"), 'rating block in profile.js must not use unbalanced dummy div tags');
 assert.ok(profileJs.includes("window.OrderAPI.action(window.supabaseClient, state.user.id, order, 'review'"), 'profile.js rating submission must use OrderAPI.action(..., review)');
 assert.ok(!profileJs.includes(", 'rate',"), 'profile.js must not call invalid rate action');
 assert.ok(!profileJs.includes('TỔNG THANH TOÁN</span>'), 'profile.js modal must not display misleading 0 VND due under TỔNG THANH TOÁN');
});
check('hero banner images are optimized under 350KB each',()=>{
 for (const name of ['banner2.jpg','banner3.jpg','banner4.jpg','banner5.jpg']) {
  const stat=fs.statSync(path.join(root,'assets/images/store',name));
  assert.ok(stat.size < 350 * 1024, `${name} should be under 350KB (got ${stat.size} bytes)`);
 }
});
check('frontend never calls Telegram Bot API directly or ships placeholder bot tokens',()=>{
 for (const file of fs.readdirSync(path.join(root, 'assets/js')).filter(f => f.endsWith('.js'))) {
  const content = fs.readFileSync(path.join(root, 'assets/js', file), 'utf8');
  assert.ok(!content.includes('api.telegram.org'), `${file} must not call api.telegram.org directly`);
  assert.ok(!content.includes('YOUR_BOT_TOKEN_HERE'), `${file} must not contain placeholder Telegram token`);
 }
});
check('admin panel exposes topup credentials viewer, payment recording, CSV export, and tickets tab loader',()=>{
 const admin=fs.readFileSync(path.join(root,'admin.html'),'utf8');
 assert.ok(admin.includes("viewAdminCredentials('${esc(order.id)}')"), 'admin table must render Xem TK button');
 assert.ok(admin.includes("adminRecordPayment('${esc(order.id)}')"), 'admin table must render Thu tien button');
 assert.ok(admin.includes("kind !== 'deposit'"), 'admin table must not expose manual payment recording on wallet deposit orders');
 assert.ok(admin.includes('exportAdminOrdersCsv'), 'admin panel must support CSV export');
 assert.ok(admin.includes("tabId === 'tickets'") && admin.includes('window.loadTicketsTable()'), 'tickets tab must safely call loadTicketsTable');
 assert.ok(admin.includes('data-respond-ticket="${esc(t.id)}"') && !admin.includes("openRespondModal('${esc(t.id)}', '${esc(t.response"), 'ticket response must never enter inline onclick JS');
 assert.ok(!admin.includes('Next.js Dashboard'), 'admin panel must not point to outdated Next.js Dashboard text');
 assert.ok(admin.includes("adminCompleteOrder('${esc(order.id)}')"), 'admin table must render Hoan thanh button');
 assert.ok(admin.includes('window.adminCompleteOrder =') && admin.includes("order, 'complete'"), 'admin panel must implement adminCompleteOrder via OrderAPI.action complete');
 assert.ok(fs.existsSync(path.join(root, '_db/production_015_admin_complete_order.sql')), 'production_015_admin_complete_order.sql must exist');
 assert.ok(fs.existsSync(path.join(root, '_db/production_015_verify.sql')), 'production_015_verify.sql must exist');
});
check('CSP removes unpkg, allows Turnstile, uses local Supabase fallback, and restricts ACAO',()=>{
 const vercel=fs.readFileSync(path.join(root,'vercel.json'),'utf8');
 assert.ok(!vercel.includes('unpkg.com'), 'vercel.json must not whitelist unpkg.com');
 assert.ok(vercel.includes('https://challenges.cloudflare.com'), 'vercel.json CSP must allow Cloudflare Turnstile');
 assert.ok(vercel.includes('"Access-Control-Allow-Origin"') && vercel.includes('https://gachanhanh.com'), 'vercel.json must restrict ACAO to production domain');
 assert.ok(!source.includes('unpkg.com'), 'app.js must not load unpkg.com without SRI');
assert.ok(source.includes('/assets/vendor/supabase.min.js'), 'app.js must use local vendor supabase fallback');
 assert.ok(fs.existsSync(path.join(root,'assets/vendor/supabase.min.js')), 'local vendor supabase bundle must exist');
});
check('G2 emblem, webp assets, CSS pruning, and theme-settings border-active fix',()=>{
 const webpLimits = [
  ['assets/images/logo-emblem.webp', 80 * 1024],
  ['assets/images/homepage-hero.webp', 350 * 1024],
  ['assets/images/store/nap_zzz.webp', 80 * 1024],
  ...['welkin','bp_pearl','bp_hymn','crystals_60','crystals_300','crystals_980','crystals_1980','crystals_3280','crystals_6480','crystals_all']
   .map(n => [`assets/images/games/genshin_${n}_pkg.webp`, 100 * 1024])
 ];
 for (const [rel, maxBytes] of webpLimits) {
  const full = path.join(root, rel);
  assert.ok(fs.existsSync(full), `${rel} must exist`);
  const size = fs.statSync(full).size;
  assert.ok(size < maxBytes, `${rel} must be under ${Math.round(maxBytes/1024)}KB (got ${size} bytes)`);
 }
 const tsJs = fs.readFileSync(path.join(root,'assets/js/theme-settings.js'),'utf8');
 assert.ok(!tsJs.includes("replace('#', 'rgba(')"), 'theme-settings.js must not produce invalid hex rgba()');
 const idxHtml = fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.ok(idxHtml.includes('nc-emblem') && idxHtml.includes('homepage-hero.webp') && idxHtml.includes('nap_zzz.webp'), 'index.html must use nc-emblem and optimized webp assets');
 assert.ok(idxHtml.includes('Be+Vietnam+Pro:wght@400;500;600;700;800'), 'index.html must load Be Vietnam Pro 800 weight');
 assert.ok(!idxHtml.includes('—'), 'index.html must not contain decorative em-dashes');
 assert.ok(!idxHtml.includes('Nhà Lữ Hành'), 'index.html must not contain generic Nhà Lữ Hành filler');
 const homeCss = fs.readFileSync(path.join(root,'assets/css/home-page.css'),'utf8');
 for (const dead of ['vip5ShimmerGold', 'duckModalPulse', 'vwmGlowPulse', 'vluMythicFlameBox', 'ncRainbowTextFlow', 'ncRainbowFloatFlow']) {
  assert.ok(!homeCss.includes(dead), `home-page.css must not contain dead/rainbow keyframe ${dead}`);
 }
});
check('Genshin avatar catalog, wallet copy, and picker safety guards are intact',()=>{
 const catalogJs = fs.readFileSync(path.join(root, 'assets/js/genshin-avatars.js'), 'utf8');
 const catalogCtx = vm.createContext({ window: {} });
 catalogCtx.window = catalogCtx;
 vm.runInContext(catalogJs, catalogCtx);
 const cat = catalogCtx.GENSHIN_AVATAR_CATALOG;
 assert.ok(cat && Array.isArray(cat.chars) && cat.chars.length >= 100, 'genshin-avatars.js must have >= 100 characters');
 assert.equal(cat.costumes.length, 28, 'genshin-avatars.js must have 28 official costumes');
 assert.ok(cat.costumes.every(([, name]) => !/(Trang phục Wic|Fruhling|Studentin)/i.test(name)), 'costume names must not expose raw internal codenames');
 assert.ok(cat.costumes.some(([, name]) => name === 'Kamisato Ayaka · Thư Từ Hoa Xuân'), 'must use exact Vietnamese costume name for Ayaka');
 assert.ok(cat.costumes.some(([, name]) => name === 'Hu Tao · Tuyết Phủ Hồng Đào'), 'must use exact Vietnamese costume name for Hu Tao');
 assert.ok(Array.isArray(cat.stickers) && cat.stickers.length >= 800, 'genshin-avatars.js must have >= 800 stickers');
 const defaultFile = path.join(root, String(cat.defaultAvatar || '').replace(/^\/+/, ''));
 assert.ok(fs.existsSync(defaultFile), `defaultAvatar file must exist: ${defaultFile}`);

 const profileHtml = fs.readFileSync(path.join(root, 'profile.html'), 'utf8');
 assert.ok(profileHtml.includes('Ví của bạn'), 'profile.html wallet card must say Ví của bạn');
 assert.ok(!profileHtml.includes('Ví Namcumz'), 'profile.html must not say Ví Namcumz');
 assert.ok(/<input\b[^>]*type="text"[^>]*id="settingsAvatarUrl"|<input\b[^>]*id="settingsAvatarUrl"[^>]*type="text"/i.test(profileHtml), 'settingsAvatarUrl must use type="text" to allow /assets/... paths');
 assert.ok(!/id="hubVipPerksModal"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>\s*<\/div>\s*<\/div>/i.test(profileHtml), 'profile.html must not have stray closing divs after hubVipPerksModal');

 const profileJs = fs.readFileSync(path.join(root, 'assets/js/profile.js'), 'utf8');
 assert.ok(profileJs.includes('GENSHIN_AVATAR_CATALOG') && profileJs.includes('isSafeAvatarUrl'), 'profile.js must use GENSHIN_AVATAR_CATALOG and isSafeAvatarUrl');
 const safeSlice = profileJs.slice(profileJs.indexOf('function isSafeAvatarUrl'), profileJs.indexOf('function bindAvatarErrorFallback'));
 const safeCtx = vm.createContext({ URL });
 vm.runInContext(safeSlice, safeCtx);
 assert.equal(safeCtx.isSafeAvatarUrl('https://evil.example/x.png'), false, 'isSafeAvatarUrl must reject external hosts blocked by CSP');
 assert.equal(safeCtx.isSafeAvatarUrl('/assets/images/avatars/genshin/chars/paimon.webp'), true, 'isSafeAvatarUrl must allow local Genshin avatars');

 const boosterHtml = fs.readFileSync(path.join(root, 'booster.html'), 'utf8');
 assert.ok(boosterHtml.includes("if (!raw) return '';"), 'booster.html safeUrl must return empty string for blank avatar_url');
 const rankingJs = fs.readFileSync(path.join(root, 'assets/js/landing-ranking.js'), 'utf8');
 assert.ok(rankingJs.includes('row.avatar_url') && !rankingJs.includes("avatar.src='/assets/images/logo.jpg'"), 'landing-ranking.js must read row.avatar_url instead of hardcoding logo.jpg');
});
check('11-game Login top-up catalog, assets, home cards, and SQL migration 016 are aligned',()=>{
 const napJs = fs.readFileSync(path.join(root, 'assets/js/napgame.js'), 'utf8');
 const napCtx = vm.createContext({});
 vm.runInContext(napJs.slice(napJs.indexOf('const GAMES_CATALOG = {'), napJs.indexOf('// 2. TICKER')) + '\nthis.__OUT = { GAMES_CATALOG, GAME_INFO, GAME_PACKAGES };', napCtx);
 const { GAMES_CATALOG, GAME_INFO, GAME_PACKAGES } = napCtx.__OUT;
 assert.equal(GAMES_CATALOG.featured.length, 11, 'GAMES_CATALOG.featured must expose all 11 Login games');
 let totalPkgs = 0;
 for (const g of GAMES_CATALOG.featured) {
  assert.ok(fs.existsSync(path.join(root, g.image)), `Missing card image: ${g.image}`);
  assert.ok(fs.existsSync(path.join(root, GAME_INFO[g.id].icon)), `Missing icon image: ${GAME_INFO[g.id].icon}`);
  const list = GAME_PACKAGES[g.id];
  assert.ok(Array.isArray(list) && list.length > 0, `Game ${g.id} must have packages`);
  totalPkgs += list.length;
 }
 assert.equal(totalPkgs, 165, 'All 11 Login games must total 165 packages');
 assert.equal(GAME_PACKAGES.genshin[0].price, 85000, 'Genshin Welkin price must remain 85000');
 assert.ok(fs.existsSync(path.join(root, '_db/production_016_topup_catalog.sql')), 'production_016_topup_catalog.sql must exist');
 assert.ok(fs.existsSync(path.join(root, '_db/production_016_verify.sql')), 'production_016_verify.sql must exist');
 const idxHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
 const rechargeBlock = idxHtml.slice(idxHtml.indexOf('id="recharge-game-list"'), idxHtml.indexOf('<!-- 3. DANH MỤC MUA THẺ GAME -->'));
 assert.ok(!rechargeBlock.includes('· UID'), 'Home recharge section must not render UID maintenance cards');
 assert.ok(rechargeBlock.includes('game=umamusume&type=login') && rechargeBlock.includes('game=wwm&type=login'), 'Home recharge section must link new Login games');
});
console.log(`${checks} checks passed; browser/staging/DB permissions are NOT covered.`);


