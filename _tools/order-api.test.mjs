import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
// Exercise request behavior without network or a real authenticated account.
function api() {
 const context={window:{},crypto:webcrypto,setTimeout,clearTimeout};
 vm.runInNewContext(readFileSync(new URL('../assets/js/order-api.js',import.meta.url),'utf8'),context);
 return context.window.OrderAPI;
}
test('concurrent duplicate creates share one request and omit caller-controlled owner/price',async()=>{
 const service=api();let calls=0;let args;
 const client={rpc:async(name,payload)=>{calls++;args=payload;assert.equal(name,'create_order');await new Promise(r=>setTimeout(r,5));return {data:{id:'order'}};}};
 const results=await Promise.all([service.create(client,'alice','goal','Asia'),service.create(client,'alice','goal','Asia')]);
 assert.equal(calls,1);assert.equal(results[0].id,results[1].id);
 assert.deepEqual(Object.keys(args).sort(),['p_content','p_request','p_server']);
});
test('uncertain outcome retries same request; confirmed success permits a new request',async()=>{
 const service=api();const requests=[];let failed=true;
 const client={rpc:async(_,p)=>{requests.push(p.p_request);if(failed){failed=false;throw Error('network');}return {data:{id:'order'}};}};
 await assert.rejects(service.create(client,'alice','goal','Asia'));
 await service.create(client,'alice','goal','Asia');
 await service.create(client,'alice','goal','Asia');
 assert.equal(requests[0],requests[1]);assert.notEqual(requests[1],requests[2]);
});
test('empty response is not success and retains retry identity',async()=>{
 const service=api();const requests=[];
 const client={rpc:async(_,p)=>{requests.push(p.p_request);return {data:requests.length===1?[]:{id:'order'}};}};
 await assert.rejects(service.create(client,'alice','goal','Asia'));
 await service.create(client,'alice','goal','Asia');assert.equal(requests[0],requests[1]);
});
test('version and authentication are required; action sends server version',async()=>{
 const service=api();let calls=0;
 const client={rpc:async(_,p)=>{calls++;assert.equal(p.p_version,7);assert.equal(p.p_action,'payment');return {data:{id:'order'}};}};
 await assert.rejects(service.action(client,'alice',{id:'order'},'payment'));
 await assert.rejects(service.action(client,null,{id:'order',version:7},'payment'));
 await service.action(client,'alice',{id:'order',version:7},'payment',{amount:100});assert.equal(calls,1);
});
test('actor identities never share a retry key',async()=>{
 const service=api();const requests=[];
 const client={rpc:async(_,p)=>{requests.push(p.p_request);return {error:{message:'offline'}};}};
 await assert.rejects(service.create(client,'alice','goal','Asia'));
 await assert.rejects(service.create(client,'bob','goal','Asia'));
 assert.notEqual(requests[0],requests[1]);
});

test('chat and support RPCs never send a client-selected sender or owner',async()=>{
 const service=api();const calls=[];
 const client={rpc:async(name,p)=>{calls.push({name,p});return {data:{id:'record'}};}};
 await service.message(client,'alice','order','hello','order/alice/photo.png');
 await service.ticket(client,'alice','order','issue','description');
 assert.equal(calls[0].name,'send_order_message');
 assert.equal(calls[0].p.p_attachment,'order/alice/photo.png');
 assert.equal(calls[1].name,'create_ticket');
 for(const call of calls){assert.equal('sender_id' in call.p,false);assert.equal('user_id' in call.p,false);}
});

test('topup RPC validates arguments and transmits parameters',async()=>{
 const service=api();let called=false;
 const client={rpc:async(name,p)=>{
  called=true;
  assert.equal(name,'create_topup_order');
  assert.equal(p.p_package,'pkg-uuid');
  assert.equal(p.p_server,'Asia');
  assert.equal(p.p_login_method,'Hoyoverse');
  assert.equal(p.p_account,'player1');
  assert.equal(p.p_password,'secret123');
  assert.equal(p.p_phone,'0987654321');
  assert.equal(p.p_notes,'note');
  assert.ok(p.p_request);
  return {data:{id:'topup-order-1'}};
 }};
 await assert.rejects(service.topup(client,'alice','','Asia','Hoyoverse','acc','pass','0987'));
 await assert.rejects(service.topup(client,'alice','pkg-uuid','InvalidServer','Hoyoverse','acc','pass','0987'));
 const res = await service.topup(client,'alice','pkg-uuid','Asia','Hoyoverse','player1','secret123','0987654321','note');
 assert.equal(called,true);
 assert.equal(res.id,'topup-order-1');
 for (const extraSrv of ['SEA', 'Global', 'Steam PC']) {
  const srvRes = await service.topup({ rpc: async (_n, p) => ({ data: { id: 'srv-' + p.p_server } }) }, 'alice', 'pkg-uuid', extraSrv, 'Kuro Games', 'player1', 'secret123', '0987654321', '');
  assert.equal(srvRes.id, 'srv-' + extraSrv);
 }
});

test('createDeposit sends stable request identity and validates limits', async () => {
 const service = api();
 let calledRpc = null;
 let receivedPayload = null;
 const client = {
  rpc: async (name, payload) => {
   calledRpc = name;
   receivedPayload = payload;
   return { data: { id: 'deposit-order-1', order_code: 'NCZ-DEP-001', amount: payload.p_amount } };
  }
 };

 await assert.rejects(service.createDeposit(null, 'alice', 20000));
 await assert.rejects(service.createDeposit(client, null, 20000));
 await assert.rejects(service.createDeposit(client, 'alice', 5000), /tối thiểu/);
 await assert.rejects(service.createDeposit(client, 'alice', 60000000), /tối đa/);

 const order = await service.createDeposit(client, 'alice', 20000);
 assert.equal(calledRpc, 'create_deposit_order');
 assert.equal(receivedPayload.p_amount, 20000);
 assert.deepEqual(Object.keys(receivedPayload).sort(), ['p_amount','p_request']);
 assert.ok(receivedPayload.p_request);
 assert.equal(order.id, 'deposit-order-1');
 assert.equal(order.amount, 20000);
});

test('claimDailyCheckin, payByWallet, and cancelPayment call direct RPCs without p_request', async () => {
 const service = api();
 const calls = [];
 const client = {
  rpc: async (name, payload) => {
   calls.push({ name, payload });
   if (name === 'claim_daily_checkin') return { data: { success: true, reward: 500 } };
   if (name === 'pay_order_by_wallet') return { data: { success: true, order_id: payload.p_order_id, paid_amount: 50000 } };
   if (name === 'cancel_order_payment') return { data: { success: true, order_id: payload.p_order_id, status: 'CANCELLED' } };
   return { data: {} };
  }
 };

 const checkin = await service.claimDailyCheckin(client, 'alice');
 assert.equal(checkin.success, true);
 assert.equal(checkin.reward, 500);

 const pay = await service.payByWallet(client, 'alice', 'ord-123');
 assert.equal(pay.success, true);
 assert.equal(pay.order_id, 'ord-123');

 const cancel = await service.cancelPayment(client, 'alice', 'ord-123');
 assert.equal(cancel.success, true);
 assert.equal(cancel.status, 'CANCELLED');

 for (const call of calls) {
  if (call.payload) {
   assert.equal('p_request' in call.payload, false);
  }
 }
});

test('OrderAPI triggers non-blocking keepalive notification with orderId only and never leaks credentials', async () => {
 const fetchCalls = [];
 const context = {
  window: {},
  crypto: webcrypto,
  setTimeout,
  clearTimeout,
  fetch: async (url, init) => {
   fetchCalls.push({ url, init, body: JSON.parse(init.body) });
   return { ok: true, status: 200 };
  }
 };
 vm.runInNewContext(readFileSync(new URL('../assets/js/order-api.js', import.meta.url), 'utf8'), context);
 const service = context.window.OrderAPI;
 const client = {
  auth: {
   getSession: async () => ({ data: { session: { access_token: 'jwt-test-token' } } })
  },
  rpc: async (name, payload) => {
   if (name === 'create_topup_order') return { data: { id: 'ord-topup-1' } };
   if (name === 'create_deposit_order') return { data: { id: 'ord-dep-1', amount: payload.p_amount } };
   if (name === 'pay_order_by_wallet') return { data: { success: true, order_id: payload.p_order_id } };
   return { data: { id: 'ord-boost-1' } };
  }
 };

 await service.topup(client, 'alice', 'pkg-uuid', 'Asia', 'Hoyoverse', 'player1', 'topsecret_pw', '0987654321', 'note');
 await service.create(client, 'alice', 'La Hoan', 'Asia');
 await service.createDeposit(client, 'alice', 50000);
 await service.payByWallet(client, 'alice', 'ord-topup-1');

 assert.equal(fetchCalls.length, 4);
 assert.equal(fetchCalls[0].url, '/api/notifications/order');
 assert.equal(fetchCalls[0].init.keepalive, true);
 assert.equal(fetchCalls[0].init.headers.Authorization, 'Bearer jwt-test-token');
 assert.deepEqual(fetchCalls[0].body, { orderId: 'ord-topup-1', event: 'order_created' });
 assert.deepEqual(fetchCalls[1].body, { orderId: 'ord-boost-1', event: 'order_created' });
 assert.deepEqual(fetchCalls[2].body, { orderId: 'ord-dep-1', event: 'order_created' });
 assert.deepEqual(fetchCalls[3].body, { orderId: 'ord-topup-1', event: 'payment_confirmed' });

 for (const call of fetchCalls) {
  assert.ok(!JSON.stringify(call.body).includes('topsecret_pw'));
 }

 // Notification failure must never reject order creation
 context.fetch = async () => { throw new Error('network down'); };
 const order = await service.create(client, 'alice', 'La Hoan 2', 'Asia');
 assert.equal(order.id, 'ord-boost-1');
});

