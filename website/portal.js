import { listApplicationDocuments, saveApplicationDocument, removeApplicationDocument } from '/shared/application-documents.js';
import { profileFields, stateCodes } from '/shared/profile-details.js';
import { company, signInHelp } from '/shared/company.js';
import { recordKey, sessionKey, claimReference, findClaim, nextInstallment } from '/shared/member-records.js';
import { serviceGroups, serviceGuidance } from '/shared/service-guidance.js';
const USD = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD'});
const format = amount => USD.format(amount);
const states = ['Submitted','In review','Resolved'];
const page = document.querySelector('#app');
const identity = document.querySelector('#identity');
const notice = document.querySelector('#notice');
document.querySelector('#footer-email').href = 'mailto:' + company.email;
document.querySelector('#footer-email').textContent = company.email;
document.querySelector('#footer-location').textContent = company.location;
const accountRoutes = ['account','profile','details','documents','password','policies','claims','billing'];

function storeGet(storage, key, fallback) {
  try { return JSON.parse(window[storage].getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function storeSet(storage, key, value) {
  try { window[storage].setItem(key, JSON.stringify(value)); }
  catch { return false; }
  return true;
}
function identifier(prefix) {
  return prefix + '-' + (globalThis.crypto?.randomUUID?.().split('-')[0] ??
    Math.random().toString(36).slice(2,10)).toUpperCase();
}
function dateText(value) {
  return new Intl.DateTimeFormat('en-US', {dateStyle:'medium'}).format(new Date(value + 'T12:00:00'));
}
function localDay(date = new Date()) {
  return [date.getFullYear(),date.getMonth()+1,date.getDate()]
    .map((value,index) => String(value).padStart(index ? 2 : 4,'0')).join('-');
}
let profiles = storeGet('localStorage', recordKey, {});
profiles.empty ??= {name:'Guest',policies:[],claims:[]};
let signedIn = storeGet('sessionStorage',sessionKey,null);
if (signedIn === 'member') signedIn = null;
let account = null;
let pending = null;
let claimFormOpen = false;
let message = '';
const member = () => Object.hasOwn(profiles,signedIn) ? profiles[signedIn] : null;
const productFor = id => products.find(product => product.id === id);
const planName = planLabel;
function escape(text) {
  return String(text).replace(/[&<>"']/g, character => (
    {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]
  ));
}
function notify(text) { message = text; }
function saveProfiles() {
  if (!storeSet('localStorage',recordKey,profiles)) {
    message += ' This browser didn’t save your changes. Changes last until this page is closed.';
  }
}
function go(route) {
  const target = '#' + route;
  if (location.hash === target) render();
  else location.hash = target;
}
const button = (text, href, secondary = false) =>
  `<a class="button${secondary ? ' secondary' : ''}" href="#${href}">${text}</a>`;
const typeNames = {health:'Health & wellness',pet:'Veterinary care',auto:'Vehicle protection',renters:'Personal belongings',life:'Family protection',home:'Home & property'};
const catalog = ['auto','home','health','renters','pet','life'].map(productFor);
const summaryCards = () => catalog.map(product =>
  `<article class="card"><span class="card-type">${typeNames[product.id]}</span><h3>${product.name}</h3>
    <p>${product.purpose}</p><a href="#guide/${product.id}">Explore ${product.label.toLowerCase()} coverage</a></article>`
).join('');
function memberActivity(person) {
  if (!person?.policies.length) return `<section class="preview"><h2>Need insurance?</h2>
    <p>Compare plans and estimate your payments before applying for coverage.</p>
    ${button('Explore plans','coverage',true)}</section>`;
  return `<section class="preview"><h2>Your policies</h2><div class="table-wrap"><table>
    <thead><tr><th>Policy</th><th>Next payment</th><th>Claim activity</th></tr></thead><tbody>
    ${person.policies.map(policy => {
      const next = nextInstallment(policy);
      const claims = person.claims.filter(item=>item.policy===policy.id);
      return `<tr><td>${escape(productFor(policy.product)?.name ?? 'Insurance')}<br>${planName(policy.level)}</td>
        <td>${next ? format(policy.premium) + '<br>' + dateText(next.due) : 'No payment due'}</td>
        <td>${claims.length ? claims.map(claim=>escape(claim.kind) + ' · ' + escape(claim.status)).join('<br>') : 'No claims'}</td></tr>`;
    }).join('')}</tbody></table></div>${button('Open policies','policies',true)}</section>`;
}
function landing() {
 return `<section class="hero"><div class="wrap hero-grid"><div>
   <h1>Understand your insurance. Manage it in one place.</h1>
   <p>Compare coverage for your car, home, health, pet, and family. Manage policies, claims, and billing in the member center.</p>
   <div class="actions">${button('Prepare for a quote','guidance/quotes')}${button('Explore coverage','coverage',true)}</div></div>
   ${memberActivity(member())}
 </div></section>
 <nav class="wrap quick" aria-label="Common insurance tasks">
   <a href="#policies"><strong>View your policy</strong><span>Coverage details and payment progress</span></a>
   <a href="#policies/id-card"><strong>Find an auto ID card</strong><span>Proof-of-insurance guidance and sample cards</span></a>
   <a href="#claims"><strong>File or track a claim</strong><span>Report an incident or check a status</span></a>
   <a href="#billing"><strong>Billing &amp; payments</strong><span>Premium installments and receipts</span></a>
   <a href="#guidance/service/roadside"><strong>Roadside help</strong><span>Steps to request service from your provider</span></a>
   <a href="#guidance/service"><strong>Insurance help</strong><span>Policy changes, billing, repairs, and claim payments</span></a>
 </nav>
 <section class="section tone"><div class="wrap"><h2>Explore insurance</h2>
   <p class="intro">Compare coverage, eligibility, document checklists, and planning costs.</p><div class="cards">${summaryCards()}</div>
 </div></section>
 <section class="section" id="how-it-works"><div class="wrap"><h2>How it works</h2><p class="intro">From exploring coverage to managing your policy.</p>
  <div class="cards"><article class="card"><h3>Explore</h3><p>Compare coverage types, limits, and exclusions.</p><a href="#coverage">Explore insurance</a></article>
  <article class="card"><h3>Get guidance</h3><p>Learn what to prepare and how to estimate your costs.</p><a href="#guidance">Get guidance</a></article>
  <article class="card"><h3>Manage</h3><p>Review policies, track claims, and review payment history.</p><a href="#account">Manage your account</a></article></div>
 </div></section>
 <section class="section tone"><div class="wrap"><h2>Claims support</h2><p class="intro">See what to prepare, how to file, and how to read your claim status.</p><div class="actions">${button('File or track a claim','claims')}${button('Read the claim guide','guidance/claims',true)}</div></div></section>
 <section class="section"><div class="wrap"><h2>About PolicyTrellis</h2><p class="intro">PolicyTrellis helps you compare coverage and organize insurance information.</p><a href="#about">About PolicyTrellis</a></div></section>`;
}
function layout(title, description, body) {
  return `<div class="wrap page"><h1 class="page-title" tabindex="-1">${title}</h1><p class="intro">${description}</p>${body}</div>`;
}
function coverage() {
  return layout('Explore insurance','Choose a category for coverage, eligibility, documents and calculators.',`<div class="cards">${summaryCards()}</div>`);
}
function applicationChecklists() {
  return `<div class="panel"><h3>Documents for an insurance application</h3>
    <p>Select a coverage type for the details to prepare, documents an insurer may request, and separate claim checklists.</p>
    <nav class="topics" aria-label="Document checklists">${catalog.map(product => `<a href="#guide/${product.id}/documents">${product.label}</a>`).join('')}</nav></div>`;
}
function serviceSection(id, title, openItem) {
  return `<section class="panel"><h3>${title}</h3>${serviceGuidance.filter(item => item.group === id).map(item =>
    `<details id="service-${item.id}" ${item.id === openItem ? 'open' : ''}><summary>${item.title}</summary><p>${item.text}</p>
      ${item.action ? `<p><a href="#${item.action[1]}">${item.action[0]}</a></p>` : ''}</details>`).join('')}</section>`;
}
function guideInfo(topic = '', section = '') {
  if (topic === 'quotes') return layout('Prepare for an insurance quote','Choose coverage, compare estimates, and gather the information your insurer needs.', `
    <div class="cards">${catalog.map(product => `<article class="card"><h3>${product.name}</h3><p>${product.quote}</p>
      <div class="actions"><a href="#guide/${product.id}/estimates">Calculate an estimate</a><a href="#guide/${product.id}/documents">Check documents</a></div></article>`).join('')}</div>
    ${serviceSection('shopping','Comparing quotes and coverage')}
    <p class="fine">A licensed insurer confirms your rate and start date. Share personal or financial documents through its secure application.</p>`);
  if (topic === 'service') return layout('Insurance help','Find answers about insurance quotes, policy documents, bills, claims, and roadside help.', `
    <nav class="topics" aria-label="Insurance help actions">${button('Prepare for a quote','guidance/quotes',true)}
      ${button('Find an auto ID card','policies/id-card',true)}${button('File or track a claim','claims',true)}${button('Contact PolicyTrellis','contact',true)}</nav>
    ${serviceGroups.map(([id,title]) => serviceSection(id,title,section)).join('')}`);
  if (topic === 'recovery') return layout('Sign-in help','Find your account email and get back into PolicyTrellis.',`
    <section class="panel"><h3>Forgot your email or password?</h3><p>${signInHelp}</p>
      <div class="actions">${button('Go to sign-in','signin')}${button('Contact PolicyTrellis','contact',true)}</div></section>
    <section class="panel"><h3>Already signed in?</h3><p>Use Password settings to update your password.</p>${button('Change password','password',true)}</section>`);
  if (topic === 'claims') return layout('Claims guide','File a claim, find your CLM reference, or check a claim’s status.',`
    <div class="duo">
      <section class="panel"><h3>File a claim</h3><ol class="step-list"><li>Find the policy covering the incident or service.</li><li>Record what happened and when. Keep relevant bills, photos, receipts, reports, or repair estimates.</li><li>Follow your insurer’s filing instructions and deadlines. Save the CLM reference after filing in PolicyTrellis.</li></ol>${button('File a claim','claims/new')}</section>
      <section class="panel"><h3>Track a claim</h3><ol class="step-list"><li>Find the CLM reference in your filing confirmation.</li><li>Sign in and enter the reference in the claim tracker.</li><li>Review the status and follow any document requests from your insurer.</li></ol>${button('Track a claim','claims')}</section>
    </div>
    <section class="panel"><h3>Documents for a claim</h3>
      <nav class="topics" aria-label="Claim document checklists">${catalog.map(product => `<a href="#guide/${product.id}/documents?focus=claim">${product.label} claim documents</a>`).join('')}</nav></section>
    ${serviceSection('claims','After you file and roadside help')}
    ${applicationChecklists()}
    <section class="panel"><h3>Frequently asked questions</h3>
      <details><summary>What is a CLM reference?</summary><p>${claimReferenceHelp}</p></details>
      <details><summary>What does “In review” mean?</summary><p>The claim is being assessed. The insurer may ask for additional records before making a coverage or payment decision.</p></details>
      <details><summary>Where should I submit medical bills or identity documents?</summary><p>Use the secure submission method provided by your insurer. Keep personal documents out of chat.</p></details>
    </section>`);
  if (topic === 'documents') return layout('Insurance application checklists','Get ready to apply for the coverage you want.',`
    <section class="panel"><h3>Prepare an application</h3><p>${verificationEstimate}</p><ol class="step-list">
      <li>Save your phone number, mailing address, and insurance preference in your profile.</li>
      <li>Review the checklist for the protection you need and prepare the records the insurer requests.</li>
      <li>Try uploading fictional files under Application documents. When applying for actual coverage, use your insurer’s secure channel and confirm its deadlines.</li>
    </ol>${button('Open contact &amp; insurance details','details',true)} ${button('Open application documents','documents',true)}</section>${applicationChecklists()}`);
  return layout('Insurance resources','Find coverage information, document checklists, and account support.',`
    <nav class="topics" aria-label="Insurance resources">${button('Prepare for a quote','guidance/quotes',true)}${button('Insurance help','guidance/service',true)}${button('Claims guide','guidance/claims',true)}</nav>
    ${applicationChecklists()}
    <div class="panel"><h3>Frequently asked questions</h3>
      <details ${topic === 'faqs' ? 'open' : ''}><summary>What are premiums, deductibles, and coverage limits?</summary><p>A premium is what you pay for coverage. A deductible is the amount you may owe before the policy starts paying for certain covered losses or services. A coverage limit is the most the policy will pay for a specified benefit.</p></details>
      <details><summary>How do I recover my account?</summary><p><a href="#guidance/recovery">Open sign-in help</a> for steps to find your account email and use a password or passkey.</p></details>
      <details><summary>What do I need to file or track a claim?</summary><p><a href="#guidance/claims">Read the claims guide</a> for document checklists, filing steps and tracking by CLM reference.</p></details>
      <details><summary>How do I get a confirmed rate?</summary><p>After using the calculator, request an official quote from a licensed insurer or the relevant public program.</p></details>
    </div>`);
}
const searchablePages = [
  ['Sign-in help','guidance/recovery','login help login issue cannot sign in forgot email forgot password account recovery password reset passkey'],
  ['Sign in','signin','sign in login log in'],
  ['Create an account','register','register sign up create account'],
  ['Contact & insurance details','details','profile update my mailing address phone number edit contact information preferences'],
  ['Application documents','documents','upload documents upload file attachment my account insurance application paperwork'],
  ['Billing & payments','billing','billing payment invoice receipts next installment amount due'],
  ['Payment plans & calculators','payment-plans','monthly annual yearly pay in full payment plan estimate calculator'],
  ['Your policies','policies','my policy current plan existing plan tier'],
  ['Auto ID cards','policies/id-card','proof of auto insurance id card download find'],
  ['Quote checklists','guidance/quotes','get insurance quote information prepare compare estimates shopping'],
  ...serviceGuidance.map(item => [item.title,'guidance/service/' + item.id,item.terms]),
  ['Track a claim','claims','track a claim claim reference CLM claim status'],
  ['Claims guide','guidance/claims','claims claim guidance file a claim claim documents'],
  ['Insurance application checklists','guidance/documents','application insurance documents apply paperwork eligibility'],
  ['Explore insurance','coverage','insurance types coverage plans'],
  ['Contact PolicyTrellis','contact','email phone number contact address location headquarters'],
  ['About PolicyTrellis','about','company about us'],
  ['PolicyTrellis careers','careers','job openings hiring careers'],
  ['FAQs','guidance/faqs','faq frequently asked questions deductible limit premium'],
  ...catalog.flatMap(product => {
    const alias = {auto:'car vehicle motorcycle',home:'home house dwelling',health:'medical healthcare',renters:'tenant apartment',pet:'dog cat',life:'term life'}[product.id];
    const terms = product.label + ' ' + alias;
    const guide = 'guide/' + product.id;
    return [
      [product.name,guide,terms + ' insurance coverage'],
      [product.label + ' document checklist',guide + '/documents',terms + ' insurance document documents apply application claim paperwork eligibility'],
      [product.label + ' plan calculator',guide + '/estimates',terms + ' insurance calculator cost estimate quote price basic premium plan plans'],
    ];
  }),
];
const searchWords = value => value.toLowerCase().match(/[a-z0-9]+/g)?.filter(word =>
  !['a','an','the','do','i','how','what','can','for','to','is','and','please'].includes(word)) ?? [];
function matchingPages(query) {
  const words = [...new Set(searchWords(query))];
  return searchablePages.map(([title,route,terms]) => {
    const label = searchWords(title);
    const searchable = new Set([...label,...searchWords(terms)]);
    const score = words.every(word => searchable.has(word))
      ? words.reduce((total,word) => total + (label.includes(word) ? 3 : 1), 0)
        + (words.join(' ') === label.join(' ') ? 10 : 0)
      : 0;
    return {title,route,score};
  }).filter(page => page.score).sort((a,b) => b.score - a.score);
}
function searchResults() {
  const query = new URLSearchParams(location.hash.split('?')[1]).get('q') ?? '';
  const matches = matchingPages(query);
  return layout('Search results',query ? 'Results for “' + escape(query) + '”' : 'Search for a page or topic.',
    matches.length ? `<div class="panel"><ul>${matches.map(match => `<li><a href="#${match.route}">${match.title}</a></li>`).join('')}</ul></div>`
      : `<div class="panel"><p>No matching pages. Try billing, claims, sign-in, or a type of insurance.</p></div>`);
}
document.querySelector('#site-search').addEventListener('submit',event => {
  event.preventDefault();
  const query = new FormData(event.currentTarget).get('q').trim();
  if (!query) return;
  const reference = /^CLM/i.test(query) && claimReference(query);
  if (reference) return go('claims/' + reference);
  const [first, second] = matchingPages(query);
  go(first && first.score !== second?.score ? first.route : 'search?' + new URLSearchParams({q:query}));
});
function authField(label,name,type,autocomplete,placeholder='') {
  const length = type === 'password' ? ' minlength="12" maxlength="128"' : type === 'email' ? ' maxlength="254"' : ' maxlength="50"';
  return `<label class="field">${label}<input name="${name}" type="${type}" autocomplete="${autocomplete}" placeholder="${placeholder}"${length} required></label>`;
}
function signInPage(register = false) {
  const fields = register
    ? authField('Display name','name','text','name','Display name') + authField('Email address','email','email','username','Email address')
      + authField('Create a password','password','password','new-password') + authField('Confirm password','confirm','password','new-password')
    : authField('Email address','email','email','username','Email address') + authField('Password','password','password','current-password');
  const alternate = register ? '<a href="#signin">Already have an account? Sign in</a>' : '<a href="#register">New to PolicyTrellis? Create an account</a>';
  return layout(register ? 'Create an account' : 'Sign in to PolicyTrellis',
    'Use a password unique to your workspace.',`
    <div class="duo"><section class="panel"><h3>${register ? 'New member' : 'Returning member'}</h3>
      <form class="auth-form" data-auth="${register ? 'register' : 'login'}">
      <div class="form-row">${fields}</div><p class="auth-error" role="alert"></p>
      <div class="actions"><button class="button" type="submit">${register ? 'Create account' : 'Sign in'}</button>
      ${register ? '' : '<button class="button secondary" type="button" data-passkey-login>Sign in with a passkey</button>'}</div>
      <p class="fine">${register ? 'Use at least 12 characters. You can add a passkey in Profile settings after sign-in.' : 'For passkey sign-in, enter your email and use the passkey already linked to your account.'}</p></form>
      <p>${alternate}</p><p><a href="#guidance/recovery">Forgot your sign-in details?</a></p>
    </section><section class="panel"><h3>Guest access</h3><p>Browse coverage and use the calculator as a guest. Sign in to access your own records.</p>
      <div class="form-row"><button class="button secondary" data-login="empty">Continue as guest</button></div>
    </section></div>`);
}
function detailsView() {
  if (!account) return guestAccountGate('Sign in or create an account to save a phone number, address, and insurance preferences.');
  return `<section class="panel" id="contact-details"><p role="status">Loading your details…</p></section>`;
}
function guestAccountGate(reason) {
  return `<section class="panel"><h3>Use your PolicyTrellis account</h3>
    <p>${reason}</p>
    <div class="actions"><a class="button secondary" href="#signin" data-start-login>Sign in</a><a class="button" href="#register" data-start-register>Create account</a></div>
  </section>`;
}
function applicationDocumentsView() {
  if (!account) return guestAccountGate('Sign in or create an account to upload practice application documents.');
  return `<section class="panel" id="application-files">
    <h3>Upload a practice document</h3>
    <p>${verificationEstimate}</p>
    <p>Use fictional files only. Uploads stay in this browser for your signed-in account. Submit real records through your insurer’s secure portal.</p>
    <form><div class="fields"><label class="field">Choose a document<input type="file" name="document" accept=".pdf,.png,.jpg,.jpeg,.txt" required></label></div>
      <p class="fine">PDF, PNG, JPEG, or TXT · Up to 5 MB per file</p>
      <button class="button" type="submit">Upload document</button>
    </form>
    <p role="status"></p>
    <h3>Saved files</h3><ul aria-label="Saved documents"></ul>
    <p><a href="#guidance/documents">Check which documents you need</a></p>
  </section>`;
}
async function bindApplicationDocuments(panel, accountId) {
  const form = panel.querySelector('form');
  const status = panel.querySelector('[role="status"]');
  const list = panel.querySelector('ul');
  const submit = form.querySelector('button');
  const refresh = async () => {
    const records = await listApplicationDocuments(accountId);
    list.innerHTML = records.map(record => `<li>${escape(record.name)} · ${Math.ceil(record.size / 1024)} KB
      <button type="button" class="button small secondary" data-remove-document="${record.id}" aria-label="Remove ${escape(record.name)}">Remove</button></li>`).join('')
      || '<li>No documents uploaded yet.</li>';
  };
  async function update(work, success) {
    submit.disabled = true;
    try {
      await work();
      await refresh();
      status.textContent = success;
    } catch (error) {
      status.textContent = error.message || 'Browser storage did not respond. Please try again.';
    } finally {
      submit.disabled = false;
    }
  }
  form.addEventListener('submit',event => {
    event.preventDefault();
    if (!form.reportValidity() || submit.disabled) return;
    const file = form.elements.document.files[0];
    update(async () => { await saveApplicationDocument(accountId,file); form.reset(); },'Practice document uploaded.');
  });
  list.addEventListener('click',event => {
    const button = event.target.closest('[data-remove-document]');
    if (button && !submit.disabled) update(() => removeApplicationDocument(accountId,button.dataset.removeDocument),'Practice document removed.');
  });
  await update(() => Promise.resolve(),'');
}
function renderDetails(panel, details, saved = false) {
  const field = key => {
    const config = profileFields[key];
    const value = details[key] ?? '';
    const options = key === 'state' ? Object.fromEntries(stateCodes.map(code => [code,code])) : config.options;
    const autocomplete = config.autocomplete ? ' autocomplete="' + config.autocomplete + '"' : '';
    const select = options && `<select name="${key}"${autocomplete}><option value="">Select an option</option>${Object.entries(options).map(([id,label]) =>
      `<option value="${id}"${id===value ? ' selected' : ''}>${label}</option>`).join('')}</select>`;
    return `<label class="field">${config.label}${select || `<input name="${key}" type="${config.type ?? 'text'}" value="${escape(value)}" maxlength="${config.max}"${autocomplete}${key === 'zip' ? ' inputmode="numeric" pattern="[0-9]{5}(-[0-9]{4})?"' : ''}>`}</label>`;
  };
  const guide = Object.hasOwn(profileFields.insuranceInterest.options, details.insuranceInterest)
    ? 'guide/' + details.insuranceInterest + '/documents' : 'guidance/documents';
  panel.innerHTML = `
    <form class="auth-form" data-auth="details">
      <h3>Contact preferences</h3><div class="fields">${field('phone')}${field('contactMethod')}</div>
      <h3>U.S. mailing address</h3><div class="fields">${['address1','address2','city','state','zip'].map(field).join('')}</div>
      <h3>Insurance planning</h3><div class="fields">${field('insuranceInterest')}</div>
      <p class="fine">All fields are optional. These details help you prepare for an application. To change an address on an issued policy, contact your insurer.</p>
      <p class="auth-error" role="alert"></p>
      ${saved ? '<p class="notice" role="status">Contact &amp; insurance details saved.</p>' : ''}
      <div class="actions"><button class="button" type="submit">Save details</button>${button('Open application checklist',guide,true)}</div>
    </form>`;
}
async function loadDetails(panel) {
  try {
    const result = await authRequest('details',undefined,'GET');
    if (panel.isConnected) renderDetails(panel,result.details);
  } catch (error) {
    if (panel.isConnected) panel.innerHTML = `<p role="alert">${escape(error.message)}</p><p><a href="#details" data-reload-details>Try again</a></p>`;
  }
}
function profileView(person) {
  return `<div class="duo"><section class="panel"><h3>Profile settings</h3>
  ${account ? `<p>Account email: ${escape(account.email)}</p><form class="auth-form" data-auth="profile">
    <div class="form-row"><label class="field">Display name<input name="name" value="${escape(person.name)}" maxlength="50" required></label></div>
    <p class="auth-error" role="alert"></p><button class="button" type="submit">Save profile</button></form>`
    : '<p>You’re using a guest account. Create your own account to edit a profile or use a passkey.</p><p><a href="#register" data-start-register>Create your own account</a></p>'}
  <p><a href="#details">Contact &amp; insurance details</a></p>
  </section><section class="panel"><h3>Sign-in &amp; security</h3>
  <p>${account ? (account.passkeys ? account.passkeys + ' passkey(s) linked.' : 'No passkeys linked yet.') : 'This preset opens without a password.'}</p>
  ${account ? '<p class="auth-error" id="passkey-error" role="alert"></p><p><button class="button secondary" data-passkey-register>Add a passkey</button></p>' : ''}
  <p><a href="#password">Change password</a></p></section></div>
  <div class="actions">${button('Billing access','billing',true)}${button('Claims','claims',true)}${button('Policies','policies',true)}</div>`;
}
function passwordView() {
  return `<section class="panel"><h3>Change your password</h3>
  ${account ? `<form class="auth-form" data-auth="password"><div class="form-row">
    ${authField('Current password','currentPassword','password','current-password')}
    ${authField('New password','newPassword','password','new-password')}
    ${authField('Confirm new password','confirm','password','new-password')}</div>
    <p class="fine">Use at least 12 characters. Changing your password signs you out of other browser sessions.</p>
    <p class="auth-error" role="alert"></p><button class="button" type="submit">Update password</button></form>`
    : '<p>Create your own account to set and manage a password.</p><p><a href="#register" data-start-register>Create your own account</a></p>'}
  </section>`;
}
function portalTabs(route) {
  const tabs = {account:'Overview',profile:'Your profile',policies:'Policies',claims:'Claims',billing:'Billing'};
  return `<nav class="portal-tabs" aria-label="Member center">${Object.entries(tabs).map(([id,label])=>`<a href="#${id}" ${id===route ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
}
function outstandingClaims(person) {
  return person.claims.filter(claim => claim.status !== states[2]);
}
function overview(person) {
  return `<div class="stats"><div><strong>${person.policies.length}</strong>Policies</div><div><strong>${outstandingClaims(person).length}</strong>Open claims</div><div><strong>${person.policies.filter(nextInstallment).length}</strong>Policies with installments remaining</div></div>
   <div class="actions">${button('View your policy','policies')}${button('File or track a claim','claims',true)}${button('Make a payment','billing',true)}</div>`;
}
const emptyState = (heading, prompt, action, route) =>
 `<section class="panel"><h3>${heading}</h3><p>${prompt}</p><p>${button(action,route,true)}</p></section>`;
function policiesView(person) {
  if (!person.policies.length) return emptyState('You don’t have any policies yet.','Would you like to explore coverage and estimate costs?','Explore insurance','coverage');
  return person.policies.map(policy => {
    const product = productFor(policy.product);
    return `<article class="panel"><div class="inline"><h3>${product.name}</h3></div>
      <p>${escape(policy.id)} · ${planName(policy.level)}${policy.planning ? ' · Planning estimate' : ''}</p>
      <p>${policy.planning ? `Selected calculator input: ${product.id === 'health' ? policy.target + ' people' : format(policy.target)} · ${product.name}` : product.plans[policy.level][1]}</p>
      <div class="facts"><div><strong>${format(policy.premium)}</strong>Monthly premium</div>
      <div><strong>${policy.payments.length} of ${policy.months}</strong>Months paid</div>
      <div><strong>${format(policy.payments.reduce((sum,payment)=>sum+payment.amount,0))}</strong>Total paid</div>
      <div><strong>${dateText(policy.start)}</strong>${policy.planning ? 'Planning start date' : 'Effective date'}</div>
      <div><strong>${policy.months} months</strong>Billing schedule</div></div>
      <div class="actions">${button('View billing','billing',true)}${button('View claims','claims',true)}<button type="button" class="button secondary" data-document="${policy.id}">Download summary</button>${policy.product === 'auto' ? `<button type="button" class="button secondary" data-sample-card="${policy.id}">Download sample ID card</button>` : ''}</div></article>`;
  }).join('') + `<p>${button('Explore other coverage','coverage',true)}</p>`;
}
function autoCardsView(person) {
  const autoPolicies = person.policies.filter(policy => policy.product === 'auto');
  return `<section class="panel"><h3>Proof of auto insurance</h3>
    <p>Download your official insurance card from your issuing insurer’s secure account. PolicyTrellis provides sample cards for saved auto planning records.</p>
    ${autoPolicies.length ? `<ul>${autoPolicies.map(policy => `<li>${escape(policy.id)} · ${planName(policy.level)}
      <button type="button" class="button secondary" data-sample-card="${escape(policy.id)}">Download sample ID card</button></li>`).join('')}</ul>`
      : `<p>${button('Open the auto calculator','guide/auto/estimates',true)}</p>`}</section>`;
}
function claimDetails(claim) {
  return `<article class="panel" data-claim-reference="${escape(claim.id)}"><div class="inline"><h3>${escape(claim.kind)}</h3><span class="pill">${escape(claim.status)}</span></div>
  <p>${escape(claim.id)} · Policy ${escape(claim.policy)} · Filed ${dateText(claim.filed)}</p>
  <p>Incident date ${dateText(claim.incident)}</p><p>${escape(claim.description)}</p>
  <p><strong>Next step.</strong> ${claim.status === states[0] ? 'Your report is saved. Check this page with the claim reference.' : claim.status === states[1] ? 'Review is underway for this record. Keep relevant records available.' : 'This claim is closed.'}</p></article>`;
}
function claimsView(person) {
  const form = claimFormOpen && person.policies.length ? `<section class="panel"><h3>File a claim record</h3>
  <p>This form saves a claim record on this browser. Use your insurer’s secure portal to submit a claim.</p><form id="claim-form">
  <div class="fields"><label class="field">Policy<select name="policy" required>${person.policies.map(p=>`<option value="${p.id}">${productFor(p.product).name} · ${p.id}</option>`).join('')}</select></label>
  <label class="field">Incident date<input type="date" name="incident" max="${localDay()}" required></label>
  <label class="field">Incident type<select name="kind" required><option value="">Choose a type</option>${['Vehicle damage','Property damage','Health expense','Veterinary expense','Life benefit','Other'].map(kind=>`<option>${kind}</option>`).join('')}</select></label>
  <label class="field">What happened?<textarea name="description" maxlength="500" required placeholder="Brief claim description"></textarea></label></div>
  <button class="button" type="submit">Save claim record</button> <button type="button" class="button secondary" data-claim-form="hide">Cancel</button></form></section>` : '';
  const top = person.policies.length ? (claimFormOpen ? form : `<p style="margin-bottom:12px"><button class="button" data-claim-form="show">File a claim</button></p>`) :
    emptyState('A saved policy is needed to file.','Explore available coverage first.','Explore insurance','coverage');
  return top + `<div class="panel"><h3>Track a claim</h3>
    <form id="claim-search-form">
      <label class="field">Claim reference<input id="claim-search" type="search" required maxlength="32" placeholder="CLM reference number"></label>
      <p class="fine">Use the reference from your claim confirmation. Claim references begin with CLM.</p>
      <div class="actions"><button class="button" type="submit">Track claim</button><button class="button secondary" type="reset">Show all claims</button></div>
      <p id="claim-search-result" role="status" hidden></p>
    </form></div>`
    + (person.claims.length ? person.claims.map(claimDetails).join('') :
      emptyState('You don’t have any claims yet.','Claim records are saved in the browser where you filed them. Use your insurer’s secure portal to submit a real claim.','Read the claim guide','guidance/claims'));
}
function bindClaimSearch(person, initialReference) {
  const form = document.querySelector('#claim-search-form');
  const search = document.querySelector('#claim-search');
  const cards = [...document.querySelectorAll('[data-claim-reference]')];
  const result = document.querySelector('#claim-search-result');
  function lookup() {
    const claim = findClaim(person.claims, search.value);
    for (const card of cards) card.hidden = card.dataset.claimReference !== claim?.id;
    result.hidden = false;
    if (claim) result.textContent = claim.id + ' is ' + claim.status + '.';
    else if (/^ES[ -]/i.test(search.value.trim())) result.textContent = 'This is a support or policy reference. Enter a claim reference beginning with CLM.';
    else if (!claimReference(search.value)) result.textContent = 'Enter a claim reference such as CLM-1042.';
    else result.textContent = 'No matching claim in this account. Check the reference and use the browser where it was filed.';
  }
  form.addEventListener('submit', event => { event.preventDefault(); lookup(); });
  form.addEventListener('reset', () => {
    for (const card of cards) card.hidden = false;
    result.hidden = true;
  });
  if (initialReference) { search.value = initialReference; lookup(); }
}
function billingView(person) {
  if (!person.policies.length) return emptyState('You don’t have any payments due.','Want to get insurance? Compare plans and estimate your payments.','Get insurance','coverage');
  return person.policies.map(policy => {
    const next = nextInstallment(policy);
    return `<section class="panel"><h3>${productFor(policy.product)?.name ?? 'Insurance'} · ${planName(policy.level)} · ${escape(policy.id)}</h3>
      ${next ? `<p><strong>${format(policy.premium)}</strong> · Installment ${next.number} of ${policy.months} due ${dateText(next.due)}</p>
        <details><summary>Review installment</summary><p>Amount ${format(policy.premium)}. Confirm to record this installment in your payment history. This form requires no payment details.</p>
        <p><button class="button" data-payment="${policy.id}" data-installment="${next.number}">Record installment</button></p></details>` :
        '<p>All installments in this schedule are recorded.</p>'}
      ${policy.payments.length ? `<h4 style="margin-top:13px">Payment history</h4><div class="table-wrap"><table><thead><tr><th scope="col">Date</th><th scope="col">Receipt</th><th scope="col">Installment</th><th scope="col">Amount</th></tr></thead><tbody>
        ${[...policy.payments].reverse().map(p=>`<tr><td>${dateText(p.date)}</td><td>${escape(p.id)}</td><td>${p.installment}</td><td>${format(p.amount)}</td></tr>`).join('')}
        </tbody></table></div>` : '<p>No payments recorded yet.</p>'}</section>`;
  }).join('');
}
function guide(product) {
  page.innerHTML = layout(product.name, product.purpose,`
    <nav class="topics" aria-label="Insurance categories">${catalog.map(item => `<a href="#guide/${item.id}" ${item.id===product.id ? 'aria-current="page"' : ''}>${item.label}</a>`).join('')}</nav><div id="embedded-guide"></div>`);
  renderProduct(product);
}
function validReturn(route) {
  return accountRoutes.includes(route) || route === 'policies/id-card' || route === 'claims/new' || /^claims\/CLM-[A-Z0-9]{4,16}$/.test(route);
}
const currentRoute = () => location.hash.slice(1).split('?')[0] || 'home';
function render() {
  const route = currentRoute();
  const [area, id, section] = route.split('/');
  const person = member();
  const product = productFor(id);
  const retrievingAccount = accountRoutes.includes(area);
  notice.textContent = message;
  message = '';
  identity.innerHTML = account
    ? '<a class="button small secondary" href="#account">Your account</a><details class="profile-menu"><summary>Your profile</summary><nav aria-label="Profile menu"><a href="#profile">Profile settings</a><a href="#details">Contact &amp; insurance details</a><a href="#documents">Application documents</a><a href="#password">Change password</a><a href="#billing">Billing access</a><a href="#claims">Claims</a></nav></details><button class="button small" data-signout>Sign out</button>'
    : '<a class="button small secondary" href="#signin" data-start-login>Sign in</a><a class="button small" href="#register" data-start-register>Create account</a>';
  if ((['signin','register'].includes(area) && !account) || (retrievingAccount && !person)) {
    if (retrievingAccount) pending = route;
    page.innerHTML = signInPage(area === 'register');
  } else if (['signin','register'].includes(area)) {
    go('account');
    return;
  } else if (accountRoutes.includes(area)) {
    const views = {
      account:['Member center','Welcome, ' + escape(person.name) + '.',overview],
      profile:['Your profile','Manage your name, contact details, and sign-in options.',profileView],
      documents:['Application documents','Upload and organize files for a practice application.',applicationDocumentsView],
      details:['Contact &amp; insurance details','Update your phone number, mailing address, and preferences.',detailsView],
      password:['Password settings','Update your password for this PolicyTrellis account.',passwordView],
      policies:['My policies','Review coverage, monthly premium, and months paid.',policiesView],
      claims:['File or track a claim','Record an incident or check the status of a saved claim.',claimsView],
      billing:['Billing & payments','Check the amount and due date for your next installment and review recorded payments.',billingView]
    };
    const [title, description, view] = area === 'policies' && id === 'id-card'
      ? ['Auto ID cards','Find proof-of-insurance guidance and sample cards for saved auto records.',autoCardsView] : views[area];
    page.innerHTML = layout(title,description,portalTabs(area)+view(person));
    if (area === 'documents' && account) bindApplicationDocuments(document.querySelector('#application-files'),account.id);
    if (area === 'details' && account) loadDetails(document.querySelector('#contact-details'));
    if (area === 'claims') {
      bindClaimSearch(person, claimReference(id));
      if (id === 'new' && person.policies.length && !claimFormOpen) {
        claimFormOpen = true;
        history.replaceState(null,'','#claims');
        return render();
      }
    }
  } else if (area === 'guide' && product) {
    guide(product);
  } else if (area === 'coverage') {
    page.innerHTML = coverage();
  } else if (area === 'payment-plans') {
    page.innerHTML = layout('Payment plans &amp; calculators','Choose an insurance type to compare monthly installments and the cost of paying the full term up front.', `
      <section class="panel"><nav class="topics" aria-label="Payment calculators">${catalog.map(product => button(product.label, 'guide/' + product.id + '/estimates', true)).join('')}</nav>
      <p>Estimates show the selected policy term and exclude fees and discounts. Your insurer confirms the payment options for your policy.</p>
      <p><a href="#billing">Open your billing and payments</a></p></section>`);
  } else if (area === 'guidance') {
    page.innerHTML = guideInfo(id, section);
  } else if (area === 'about') {
    page.innerHTML = layout('About PolicyTrellis',company.about,`
      <div class="panel"><h3>What you can do here</h3><p>Explore six insurance categories, compare plan estimates, and use your own numbers in the calculators. The member center shows your saved policies, claims, and billing records.</p><p>Real coverage, underwriting, and claim decisions come from a licensed insurer or an official program.</p></div>
      <div class="actions">${button('Explore insurance','coverage')}${button('Contact PolicyTrellis','contact',true)}${button('Careers','careers',true)}</div>`);
  } else if (area === 'privacy') {
    page.innerHTML = layout('Privacy','Use fictional information in the member center.',`
      <div class="panel"><p>Created accounts and saved contact details are stored by the member service. Contact details are used for this planning profile and are not sent to SmartSupport. Your fictional policies, claims, payment history, and conversations are saved in this browser when storage is available. Sign out ends the account session. Your records stay in this browser so you can resume later.</p><p>Use the official insurer portal for identity documents, financial details, medical records, or real claims.</p></div>`);
  } else if (area === 'contact') {
    page.innerHTML = layout('Contact PolicyTrellis','For questions about the website or access to your account.',`
      <section class="panel"><h3>Contact details</h3><dl class="types">
        <dt>Email</dt><dd><a href="mailto:${company.email}">${company.email}</a></dd>
        <dt>Location</dt><dd>${company.location}</dd>
        <dt>Phone</dt><dd>${company.phone} · Reserved display number</dd>
      </dl></section>
      <section class="panel"><h3>SmartSupport</h3><p>Ask about coverage, billing, sign-in, or tracking a claim.</p>
      <p><button class="button" data-open-support>Open SmartSupport</button></p></section>`);
  } else if (area === 'careers') {
    page.innerHTML = layout('PolicyTrellis careers',company.careers,button('About PolicyTrellis','about',true));
  } else if (area === 'search') {
    page.innerHTML = searchResults();
  } else if (area === 'terms') {
    page.innerHTML = layout('Terms & disclosures','PolicyTrellis is an educational planning portal.',`
      <div class="panel"><p>Rates are planning estimates. PolicyTrellis does not issue coverage or process real payments. Use an authorized insurance provider or official program to obtain a policy, report a real claim, or make a real payment.</p><p>Eligibility, exclusions, benefits, and prices depend on the actual policy and applicable rules.</p></div>`);
  } else if (area === 'home' || area === 'how-it-works') {
    page.innerHTML = landing();
  } else {
    page.innerHTML = layout('Page not found','Choose a destination to continue.',button('Return home','home'));
  }

  const sectionTarget = area === 'guidance' && id === 'service' && section ? document.getElementById('service-' + section)
    : area === 'how-it-works' ? document.querySelector('#how-it-works') : area === 'guide' && ['coverage','documents','estimates'].includes(section)
    ? document.getElementById(section === 'documents' && location.hash.endsWith('?focus=claim') ? 'claim-documents' : section) : null;
  if (sectionTarget) {
    sectionTarget.tabIndex = -1;
    sectionTarget.focus({preventScroll:true});
    sectionTarget.scrollIntoView();
  } else {
    window.scrollTo(0,0);
    page.querySelector('h1')?.focus({preventScroll:true});
  }
}
function login(id, realAccount = null) {
  if (!Object.hasOwn(profiles,id)) return;
  account = realAccount;
  signedIn = id;
  storeSet('sessionStorage', sessionKey, realAccount ? null : id);
  const route = validReturn(pending ?? '') ? pending : 'account';
  pending = null;
  notify(realAccount ? 'You’re signed in.' : 'You’re browsing as a guest.');
  go(route);
}
async function signOut() {
  if (account) {
    try { await authRequest('logout'); }
    catch (error) { notify(error.message); render(); return; }
  }
  account = null;
  signedIn = null;
  pending = null;
  claimFormOpen = false;
  storeSet('sessionStorage',sessionKey,null);
  notify('You’re signed out.');
  go('home');
}
function savePlanEstimate(product,level,target,estimate) {
  const person = member();
  if (!account || !person) return;
  const existing = person.policies.some(policy => policy.product === product.id && policy.level === level && policy.target === target);
  if (!existing) {
    person.policies.unshift({
      id:identifier('ES'),product:product.id,level,target,premium:estimate.monthly,
      months:estimate.months,start:localDay(),payments:[],planning:true,
    });
    notify('Planning estimate saved.');
    saveProfiles();
  } else {
    notify('This estimate is already saved.');
  }
  go('policies');
}
function recordPayment(person,policyId,expectedNumber) {
  const policy = person.policies.find(item=>item.id===policyId);
  const next = policy && nextInstallment(policy);
  if (!next || next.number !== expectedNumber) return;
  const receipt = identifier('PMT');
  policy.payments.push({id:receipt,date:localDay(),installment:next.number,amount:policy.premium});
  notify('Installment recorded. Receipt ' + receipt + '.');
  saveProfiles();
  render();
}
function fileClaim(person,data,form) {
  const policy = person.policies.find(item=>item.id===data.get('policy'));
  const incident = data.get('incident');
  const kind = data.get('kind');
  const description = data.get('description').trim();
  if (!policy || !incident || incident > localDay() || !kind || !description) {
    form.querySelector('textarea').setCustomValidity(!description ? 'Enter a fictional incident description.' : '');
    form.reportValidity();
    return;
  }
  const id = identifier('CLM');
  person.claims.unshift({id,policy:policy.id,incident,filed:localDay(),kind,description,status:states[0]});
  claimFormOpen = false;
  notify('Claim record saved. Reference ' + id + '.');
  saveProfiles();
  go('claims/' + id);
}
function downloadPolicy(person,id,sampleCard = false) {
  const policy = person.policies.find(item=>item.id===id);
  if (!policy || (sampleCard && policy.product !== 'auto')) return;
  const product = productFor(policy.product);
  const card = ['SAMPLE AUTO INSURANCE ID CARD','NOT PROOF OF INSURANCE','PolicyTrellis planning record',
    'Record reference ' + policy.id,planName(policy.level) + ' planning tier','Effective date shown in planner: ' + dateText(policy.start),
    'For a valid insurance ID card, contact the insurer that issued your coverage.'].join('\n');
  const summary = ['EVERSURE INSURANCE — FICTIONAL POLICY SUMMARY',policy.id,
    product.name + ' · ' + planName(policy.level),policy.planning ? 'Saved planning input: ' + policy.target : product.plans[policy.level][1],
    'Monthly premium ' + format(policy.premium),'Months paid ' + policy.payments.length + ' of ' + policy.months,
    'Start date ' + dateText(policy.start),'For planning only. No insurance coverage is issued.'].join('\n');
  const url = URL.createObjectURL(new Blob([sampleCard ? card : summary],{type:'text/plain'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = policy.id + (sampleCard ? '-sample-id-card.txt' : '-summary.txt');
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.addEventListener('click',event=>{
  const control = event.target.closest('button');
  if (!control) return;
  const {login:id,signout,payment,installment,claimForm,sampleCard,document:policyDocument} = control.dataset;
  if (id) { login(id); return; }
  if (control.hasAttribute('data-passkey-login')) { passkeyLogin(control); return; }
  if (control.hasAttribute('data-passkey-register')) { passkeyRegister(control); return; }
  if (signout !== undefined) { signOut(); return; }
  const person = member();
  if (!person) return;
  else if (payment) recordPayment(person,payment,Number(installment));
  else if (policyDocument || sampleCard) downloadPolicy(person,policyDocument || sampleCard,Boolean(sampleCard));
  else if (claimForm) {
    claimFormOpen = claimForm === 'show';
    render();
    if (claimFormOpen) document.querySelector('#claim-form select')?.focus();
  }
});
document.addEventListener('input',event=>{
  if (event.target.matches('#profile-form input,#claim-form textarea')) event.target.setCustomValidity('');
});
document.addEventListener('submit',event=>{
  const form = event.target;
  if (form.dataset.auth) {
    event.preventDefault();
    submitAuth(form);
    return;
  }
  if (form.id !== 'claim-form') return;
  event.preventDefault();
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  if (member()) fileClaim(member(),data,form);
});
window.addEventListener('hashchange', () => {
  const route = currentRoute();
  if (route !== 'claims') claimFormOpen = false;
  if (route !== 'register' && route !== 'signin' && !validReturn(route)) pending = null;
  render();
});

async function authRequest(route, data = {}, method = route === 'session' ? 'GET' : 'POST') {
  let response;
  try {
    response = await fetch('/api/auth/' + route, {
      method, signal:AbortSignal.timeout(12000),
      ...(method === 'GET' ? {} : { headers:{'content-type':'application/json'}, body:JSON.stringify(data) }),
    });
  } catch {
    throw new Error('The account service took too long or could not be reached. Please try again.');
  }
  const outcome = await response.json().catch(() => null);
  if (!outcome || typeof outcome !== 'object' || Array.isArray(outcome)) {
    throw new Error('The account service returned an unexpected response. Open the deployed PolicyTrellis website and try again.');
  }
  if (!response.ok) throw new Error(outcome.error ?? 'The account service did not respond. Please try again.');
  if (['register','login','passkey-login'].includes(route) && typeof outcome.account?.id !== 'string') {
    throw new Error('The account service did not confirm your session. Please try signing in again.');
  }
  return outcome;
}
function syncAccount(person) {
  const profile = profiles[person.id] ?? {policies:[],claims:[]};
  profiles[person.id] = {...profile,name:person.name};
  account = person;
  saveProfiles();
}
async function submitAuth(form) {
  const error = form.querySelector('[role="alert"]');
  const submit = form.querySelector('[type="submit"]');
  if (submit.disabled) return;
  error.textContent = '';
  const values = Object.fromEntries(new FormData(form));
  const route = form.dataset.auth;
  if (values.confirm !== undefined && values.confirm !== (values.password ?? values.newPassword)) {
    error.textContent = 'Passwords do not match.';
    return;
  }
  delete values.confirm;
  submit.disabled = true;
  try {
    const result = await authRequest(route,values);
    if (route === 'details') {
      const panel = form.closest('#contact-details');
      if (panel?.isConnected) {
        renderDetails(panel,result.details,true);
        panel.querySelector('button[type="submit"]').focus();
      }
    } else if (route === 'register' || route === 'login') {
      syncAccount(result.account);
      login(result.account.id,result.account);
    } else {
      if (result.account) syncAccount(result.account);
      notify(route === 'password' ? 'Password updated.' : 'Profile saved.');
      render();
    }
  } catch (problem) {
    error.textContent = problem.message || 'Please try again.';
  } finally { submit.disabled = false; }
}
async function passkeyLogin(control) {
  const form = control.closest('form');
  const email = form.elements.email;
  const error = form.querySelector('[role="alert"]');
  error.textContent = '';
  if (!email.reportValidity()) return;
  control.disabled = true;
  try {
    const {startAuthentication,browserSupportsWebAuthn} = await import('/passkey.js');
    if (!browserSupportsWebAuthn()) throw new Error('Passkeys require a supported browser over HTTPS or localhost.');
    const {options,challengeId} = await authRequest('passkey-options',{email:email.value});
    const response = await startAuthentication({optionsJSON:options});
    const result = await authRequest('passkey-login',{challengeId,response});
    syncAccount(result.account);
    login(result.account.id,result.account);
  } catch (problem) {
    error.textContent = problem.name === 'NotAllowedError' ? 'Passkey sign-in did not complete. Use your password or try again.' : problem.message;
  } finally { control.disabled = false; }
}
async function passkeyRegister(control) {
  const error = document.querySelector('#passkey-error');
  error.textContent = '';
  control.disabled = true;
  try {
    const {startRegistration,browserSupportsWebAuthn} = await import('/passkey.js');
    if (!browserSupportsWebAuthn()) throw new Error('Passkeys require a supported browser over HTTPS or localhost.');
    const {options,challengeId} = await authRequest('passkey-registration-options');
    const response = await startRegistration({optionsJSON:options});
    const result = await authRequest('passkey-register',{challengeId,response});
    syncAccount(result.account);
    notify('Passkey added to your account.');
    render();
  } catch (problem) {
    error.textContent = problem.name === 'NotAllowedError' ? 'Passkey setup did not complete. You can try again.' : problem.message;
  } finally { control.disabled = false; }
}
const dialog = document.querySelector('#support-dialog');
let supportFrame;
function openSupport() {
  if (!supportFrame) {
    supportFrame = document.createElement('iframe');
    supportFrame.src = '/support';
    supportFrame.title = 'SmartSupport conversation';
    supportFrame.allow = 'microphone';
    dialog.append(supportFrame);
  }
  if (!dialog.open) dialog.showModal();
  supportFrame.contentWindow?.postMessage({type:'eversure:open-chat'},location.origin);
}
document.querySelector('#support-launch').addEventListener('click',openSupport);
document.querySelector('#support-close').addEventListener('click',()=>dialog.close());
window.addEventListener('message',event=>{
  if (event.source !== supportFrame?.contentWindow || event.origin !== location.origin) return;
  const {type,href} = event.data ?? {};
  if (type === 'eversure:account-link') {
    dialog.close();
    go(account ? 'profile' : 'signin');
  } else if (type === 'eversure:member-link' && typeof href === 'string'
    && (serviceGuidance.some(item => href === '/#guidance/service/' + item.id)
      || /^\/#(?:signin|profile|details|documents|coverage|contact|careers|about|policies(?:\/id-card)?|payment-plans|billing|guidance\/(?:recovery|claims|documents|faqs|quotes|service)|claims(?:\/CLM-[A-Z0-9]{4,16})?|guide\/(?:health|auto|home|life|pet|renters)(?:\/(?:documents|estimates|coverage)(?:\?(?:focus=claim|target=\d+(?:\.\d+)?&tier=(?:basic|premium)))?)?)$/.test(href))) {
    dialog.close();
    go(href.slice(2));
  }
});
dialog.addEventListener('close',()=>supportFrame?.contentWindow?.postMessage({type:'eversure:close-chat'},location.origin));
document.addEventListener('click',event=>{
  if (event.target.closest('[data-open-support]')) openSupport();
  if (event.target.closest('[data-reload-details]')) {
    event.preventDefault();
    render();
  }
  const guestAuth = event.target.closest('[data-start-register],[data-start-login]');
  if (guestAuth) {
    event.preventDefault();
    const route = currentRoute();
    if (validReturn(route)) pending = route;
    go(guestAuth.hasAttribute('data-start-login') ? 'signin' : 'register');
  }
});
(async () => {
  try {
    const result = await authRequest('session');
    if (result.account) {
      syncAccount(result.account);
      signedIn = result.account.id;
    }
  } catch (error) {
    const route = currentRoute();
    if (route === 'signin' || route === 'register' || validReturn(route)) notify(error.message);
  }
  render();
})();
