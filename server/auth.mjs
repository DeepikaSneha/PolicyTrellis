import { cleanProfileDetails } from '../shared/profile-details.js';
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from '@simplewebauthn/server';

const cookieName = 'eversure_session';
const encoder = new TextEncoder();
const base64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const decode = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
const random = size => base64(crypto.getRandomValues(new Uint8Array(size)))
  .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const hash = async value => base64(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
const expiry = seconds => Date.now() + seconds * 1000;
const statement = (db, sql, ...args) => db.prepare(sql).bind(...args);
const json = (body, status = 200, headers = {}) => Response.json(body, {
  status, headers: { 'cache-control':'no-store', ...headers },
});
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const cleanEmail = value => typeof value === 'string' && value.length <= 254 && emailPattern.test(value.trim())
  ? value.trim().toLowerCase() : '';
const cleanName = value => typeof value === 'string' && value.trim().length <= 50 ? value.trim() : '';
const strongPassword = value => typeof value === 'string' && value.length >= 12 && value.length <= 128;

async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  return base64(await crypto.subtle.deriveBits({
    name:'PBKDF2',salt:encoder.encode(salt),iterations:100_000,hash:'SHA-256'
  },key,256));
}
function equal(a,b) {
  let difference = a.length ^ b.length;
  for (let i=0; i<a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
function activeCookie(request, value, age) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return cookieName + '=' + value + '; Max-Age=' + age + '; Path=/; HttpOnly; SameSite=Strict' + secure;
}
function sessionToken(request) {
  return request.headers.get('cookie')?.split(/;\s*/).find(pair => pair.startsWith(cookieName+'='))?.slice(cookieName.length+1) ?? '';
}
async function session(request, db) {
  const token = sessionToken(request);
  if (!/^[a-zA-Z0-9_-]{40,50}$/.test(token)) return null;
  const tokenHash = await hash(token);
  const row = await statement(db,`
    SELECT a.id,a.email,a.name,a.salt,a.password_hash
    FROM member_sessions s JOIN member_accounts a ON a.id=s.account_id
    WHERE s.token_hash=? AND s.expires>?
  `,tokenHash,Date.now()).first();
  return row && {...row,tokenHash};
}
async function viewAccount(db, account) {
  const result = await statement(db,'SELECT COUNT(*) AS count FROM member_passkeys WHERE account_id=?',account.id).first();
  return {id:account.id,email:account.email,name:account.name,passkeys:result.count};
}
async function startSession(request, db, account) {
  const token = random(32);
  const seconds = 86400;
  const formerToken = sessionToken(request);
  if (formerToken) await statement(db,'DELETE FROM member_sessions WHERE token_hash=?',await hash(formerToken)).run();
  await statement(db,'INSERT INTO member_sessions (token_hash, account_id, expires) VALUES (?,?,?)',await hash(token),account.id,expiry(seconds)).run();
  return json({account:await viewAccount(db,account)},200,{'set-cookie':activeCookie(request,token,seconds)});
}
async function rateLimited(request, db, endpoint, email = '', limit = 10) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const scope = await hash(endpoint + ':' + ip + ':' + email);
  const window = Math.floor(Date.now() / (15 * 60 * 1000));
  const result = await statement(db,`
      INSERT INTO auth_attempts(scope,window,count) VALUES (?,?,1)
      ON CONFLICT(scope) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,
      window=excluded.window RETURNING count
    `, scope, window).first();
  return result.count > limit;
}
async function challenge(db, account, purpose, options) {
  const id = random(22);
  await statement(db,'INSERT INTO member_challenges VALUES (?,?,?,?,?)',id,account.id,options.challenge,purpose,expiry(180)).run();
  return json({challengeId:id,options});
}
async function consumeChallenge(db,id,purpose) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{30}$/.test(id)) return null;
  return statement(db,'DELETE FROM member_challenges WHERE id=? AND purpose=? AND expires>? RETURNING account_id, challenge',id,purpose,Date.now()).first();
}
async function keysFor(db,id) {
  return (await statement(db,'SELECT * FROM member_passkeys WHERE account_id=?',id).all()).results;
}
const keyDescriptors = keys => keys.map(key => ({id:key.id,transports:JSON.parse(key.transports)}));
const passkeyError = () => json({error:'Passkey could not be verified. Try again or sign in with your account password.'},400);

export async function handleAuth(request, env) {
  const db = env.DB;
  if (!db) return json({error:'Member access did not respond. Please try again.'},503);
  const url = new URL(request.url);
  const route = url.pathname.replace('/api/auth/','');
  try {
    const person = await session(request,db);
    if (request.method === 'GET' && route === 'session') return json({account:person ? await viewAccount(db,person) : null});
    if (request.method === 'GET' && route === 'details') {
      if (!person) return json({error:'Sign in to view your profile details.'},401);
      const saved = await statement(db,'SELECT details FROM member_contact_details WHERE account_id=?',person.id).first();
      return json({details:saved ? JSON.parse(saved.details) : {}});
    }
    if (request.method !== 'POST') return json({error:'Method not allowed.'},405);
    if (request.headers.get('origin') !== url.origin) return json({
      error:'This request came from a different address than the configured website. Open the current PolicyTrellis website and try again.',
    },403);
    const announcedSize = Number(request.headers.get('content-length') || '0');
    if (announcedSize > 24_000) return json({error:'Request too large.'},413);
    const raw = await request.text();
    if (raw.length > 24_000) return json({error:'Request too large.'},413);
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({error:'Invalid request.'},400);
    if (route === 'register') {
      const email = cleanEmail(body.email);
      const name = cleanName(body.name);
      if (!email || !name || !strongPassword(body.password)) return json({error:'Enter a name, email and a password of 12 to 128 characters.'},400);
      if (await rateLimited(request,db,route,'',12)) return json({error:'Please wait before trying again.'},429);
      const salt = random(24);
      const id = crypto.randomUUID();
      const encrypted = await passwordHash(body.password,salt);
      const row = await statement(db,'INSERT OR IGNORE INTO member_accounts VALUES (?,?,?,?,?) RETURNING id,email,name',id,email,name,salt,encrypted).first();
      if (!row) return json({error:'An account already exists for this email. Sign in instead.'},409);
      return startSession(request,db,row);
    }
    if (route === 'login') {
      const email = cleanEmail(body.email);
      if (!email || !strongPassword(body.password)) return json({error:'Email or password is incorrect.'},401);
      if (await rateLimited(request,db,route,email)) return json({error:'Please wait before trying again.'},429);
      const account = await statement(db,'SELECT * FROM member_accounts WHERE email=?',email).first();
      const actual = await passwordHash(body.password,account?.salt ?? 'eversure-dummy-account');
      if (!account || !equal(actual,account.password_hash)) return json({error:'Email or password is incorrect.'},401);
      return startSession(request,db,account);
    }
    if (route === 'logout') {
      if (person) await statement(db,'DELETE FROM member_sessions WHERE token_hash=?',person.tokenHash).run();
      return json({account:null},200,{'set-cookie':activeCookie(request,'',0)});
    }
    if (route === 'passkey-options') {
      const email = cleanEmail(body.email);
      if (!email) return json({error:'Enter your account email.'},400);
      if (await rateLimited(request,db,route,email)) return json({error:'Please wait before trying again.'},429);
      const account = await statement(db,'SELECT id FROM member_accounts WHERE email=?',email).first();
      const keys = account ? await keysFor(db,account.id) : [];
      if (!keys.length) return passkeyError();
      return challenge(db,account,'login',await generateAuthenticationOptions({rpID:url.hostname,
        allowCredentials:keyDescriptors(keys),userVerification:'required'}));
    }
    if (route === 'passkey-login') {
      if (await rateLimited(request,db,route,'',30)) return json({error:'Please wait before trying again.'},429);
      const pending = await consumeChallenge(db,body.challengeId,'login');
      if (!pending || typeof body.response?.id !== 'string') return passkeyError();
      const key = await statement(db,'SELECT * FROM member_passkeys WHERE id=? AND account_id=?',body.response.id,pending.account_id).first();
      if (!key) return passkeyError();
      try {
        const result = await verifyAuthenticationResponse({response:body.response,
          expectedChallenge:pending.challenge,expectedOrigin:url.origin,expectedRPID:url.hostname,
          credential:{id:key.id,publicKey:decode(key.public_key),counter:key.counter,transports:JSON.parse(key.transports)}});
        if (!result.verified) return passkeyError();
        await statement(db,'UPDATE member_passkeys SET counter=? WHERE id=? AND counter<=?',result.authenticationInfo.newCounter,key.id,result.authenticationInfo.newCounter).run();
        const account = await statement(db,'SELECT id,email,name FROM member_accounts WHERE id=?',key.account_id).first();
        return startSession(request,db,account);
      } catch { return passkeyError(); }
    }
    if (!person) return json({error:'Sign in to continue.'},401);
    if (route === 'details') {
      const {details,error} = cleanProfileDetails(body);
      if (error) return json({error},400);
      await statement(db,`
        INSERT INTO member_contact_details (account_id, details, updated_at) VALUES (?,?,?)
        ON CONFLICT(account_id) DO UPDATE SET details=excluded.details, updated_at=excluded.updated_at
      `,person.id,JSON.stringify(details),Date.now()).run();
      return json({details});
    }
    if (route === 'profile') {
      const name = cleanName(body.name);
      if (!name) return json({error:'Enter a display name.'},400);
      await statement(db,'UPDATE member_accounts SET name=? WHERE id=?',name,person.id).run();
      return json({account:await viewAccount(db,{...person,name})});
    }
    if (route === 'password') {
      if (!strongPassword(body.currentPassword) || !strongPassword(body.newPassword))
        return json({error:'Enter your current and new passwords. Use at least 12 characters.'},400);
      if (await rateLimited(request,db,route,person.email)) return json({error:'Please wait before trying again.'},429);
      if (!equal(await passwordHash(body.currentPassword,person.salt),person.password_hash))
        return json({error:'The current password is incorrect.'},401);
      const salt = random(24);
      await db.batch([
        statement(db,'UPDATE member_accounts SET salt=?,password_hash=? WHERE id=?',salt,await passwordHash(body.newPassword,salt),person.id),
        statement(db,'DELETE FROM member_sessions WHERE account_id=? AND token_hash<>?',person.id,person.tokenHash),
      ]);
      return json({ok:true});
    }
    if (route === 'passkey-registration-options') {
      if (await rateLimited(request,db,route,person.email)) return json({error:'Please wait before trying again.'},429);
      return challenge(db,person,'registration',await generateRegistrationOptions({
        rpName:'PolicyTrellis Insurance',rpID:url.hostname,userName:person.email,userDisplayName:person.name,
        userID:encoder.encode(person.id),attestationType:'none',excludeCredentials:keyDescriptors(await keysFor(db,person.id)),
        authenticatorSelection:{residentKey:'preferred',userVerification:'required'},supportedAlgorithmIDs:[-7,-257],
      }));
    }
    if (route === 'passkey-register') {
      const pending = await consumeChallenge(db,body.challengeId,'registration');
      if (pending?.account_id !== person.id || !body.response) return passkeyError();
      try {
        const result = await verifyRegistrationResponse({response:body.response,expectedChallenge:pending.challenge,
          expectedOrigin:url.origin,expectedRPID:url.hostname,requireUserVerification:true});
        if (!result.verified || !result.registrationInfo) return passkeyError();
        const {credential} = result.registrationInfo;
        await statement(db,'INSERT INTO member_passkeys VALUES (?,?,?,?,?)',credential.id,person.id,
          base64(credential.publicKey),credential.counter,JSON.stringify(credential.transports ?? [])).run();
        return json({account:await viewAccount(db,person)});
      } catch { return passkeyError(); }
    }
    return json({error:'Page not found.'},404);
  } catch (error) {
    return json({error:error instanceof SyntaxError ? 'Invalid request.' : 'The member service did not complete the request. Please try again.'},error instanceof SyntaxError ? 400 : 503);
  }
}
