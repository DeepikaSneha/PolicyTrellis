import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { handleAuth } from './auth.mjs';
import { localDatabase } from './sqlite.mjs';

const db = localDatabase();
const base = 'https://eversure.example.test';
const email = 'synthetic@example.test';
const original = 'demo-original-12';
const replacement = 'demo-replacement-19';

async function call(path,body = {},cookie = '',origin = base) {
  const method = path === 'session' || path === 'details-read' ? 'GET' : 'POST';
  const response = await handleAuth(new Request(base + '/api/auth/' + (path === 'details-read' ? 'details' : path),{
    method,headers:{'content-type':'application/json',origin,cookie},
    ...(method === 'GET' ? {} : {body:JSON.stringify(body)}),
  }),{DB:db});
  return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie'),cache:response.headers.get('cache-control')};
}
test('creates an account, protects profile with the session, changes credentials and signs out',async () => {
  assert.equal((await call('profile',{name:'Imposter'})).status,401);
  assert.equal((await call('register',{email,name:'Sample',password:original},'','https://other.test')).status,403);
  const registered = await call('register',{email,name:'Sample',password:original});
  assert.equal(registered.status,200);
  assert.match(registered.cookie,/HttpOnly; SameSite=Strict; Secure/);
  const cookie = registered.cookie.split(';')[0];
  assert.equal((await call('session',{},cookie)).data.account.email,email);
  assert.equal((await call('register',{email,name:'Duplicate',password:original})).status,409);
  assert.equal((await call('profile',{name:'Updated profile'},cookie)).data.account.name,'Updated profile');
  assert.equal((await call('password',{currentPassword:'incorrect-password',newPassword:replacement},cookie)).status,401);
  const session2 = await call('login',{email,password:original});
  assert.equal(session2.status,200);
  assert.equal((await call('password',{currentPassword:original,newPassword:replacement},cookie)).status,200);
  assert.equal((await call('session',{},session2.cookie.split(';')[0])).data.account,null);
  assert.equal((await call('login',{email,password:original})).status,401);
  assert.equal((await call('login',{email,password:replacement})).status,200);
  const passkey = await call('passkey-registration-options',{},cookie);
  assert.equal(passkey.status,200);
  assert.match(passkey.data.challengeId,/^[a-zA-Z0-9_-]{30}$/);
  assert.equal(passkey.data.options.rp.id,'eversure.example.test');
  assert.equal((await call('passkey-register',{challengeId:passkey.data.challengeId,response:{id:'invalid'}},cookie)).status,400);
  assert.equal((await call('passkey-register',{challengeId:passkey.data.challengeId,response:{id:'invalid'}},cookie)).status,400);
  assert.equal((await call('logout',{},cookie)).status,200);
  assert.equal((await call('session',{},cookie)).data.account,null);
});

test('contact details persist across sessions and are isolated from other accounts and the chat session view', async () => {
  const a = {email:'profile-a@example.test',name:'Test Member A',password:original};
  const b = {email:'profile-b@example.test',name:'Test Member B',password:original};
  const first = await call('register',a);
  const second = await call('register',b);
  const firstCookie = first.cookie.split(';')[0];
  const secondCookie = second.cookie.split(';')[0];
  assert.equal((await call('details-read')).status,401);
  assert.equal((await call('details',{phone:'502-555-0100'})).status,401);
  assert.deepEqual((await call('details-read',{},firstCookie)).data.details,{});

  const form = { phone:'+1 (502) 555-0100', address1:'  100 Test Street  ', address2:'Suite 4', city:'Louisville',
    state:'KY', zip:'40202-0123', contactMethod:'phone', insuranceInterest:'home' };
  const save = await call('details',{...form,accountId:second.data.account.id},firstCookie);
  assert.equal(save.status,200);
  assert.equal(save.cache,'no-store');
  assert.deepEqual(save.data.details,{...form,address1:'100 Test Street'});
  const firstSession = await call('session',{},firstCookie);
  assert.deepEqual(Object.keys(firstSession.data.account).sort(),['email','id','name','passkeys']);
  assert.deepEqual((await call('details-read',{},secondCookie)).data.details,{});
  assert.equal((await call('details',{...form,phone:'123'},firstCookie)).status,400);
  assert.equal((await call('details',{...form,zip:'wrong'},firstCookie)).status,400);
  assert.equal((await call('details',{...form,state:'XX'},firstCookie)).status,400);
  assert.equal((await call('details',{...form,insuranceInterest:'unknown'},firstCookie)).status,400);
  assert.equal((await call('details',{...form,city:'x'.repeat(81)},firstCookie)).status,400);
  assert.equal((await call('details',{...form,phone:'() -'},firstCookie)).status,400);
  assert.equal((await call('details',{...form,phone:''},firstCookie)).status,400);
  assert.equal((await call('details',{...form,city:'Untrusted'},firstCookie,'https://other.test')).status,403);
  assert.equal((await call('details-read',{},firstCookie)).data.details.city,'Louisville');
  await call('logout',{},firstCookie);
  assert.equal((await call('details-read',{},firstCookie)).status,401);
  const login = await call('login',a);
  const newCookie = login.cookie.split(';')[0];
  assert.equal((await call('details-read',{},newCookie)).data.details.phone,form.phone);
  assert.equal((await call('details',{...form,address2:'',contactMethod:'email',phone:''},newCookie)).data.details.address2,'');
  assert.equal((await call('details-read',{},newCookie)).data.details.phone,'');
});
