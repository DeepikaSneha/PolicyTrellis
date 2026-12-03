import { pricing, estimatePremium, planLabel } from '/shared/pricing.js';
import { claimDocuments, claimReferenceHelp, homeApplicationChecklist, verificationEstimate } from '/shared/claim-documents.js';
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = value => usd.format(value);

function calculateScenario(id, values) {
  const [first, second, third, fourth] = values;
  switch (id) {
    case 'health': {
      const deductible = Math.min(first, second);
      const member = Math.min(fourth, deductible + (first - deductible) * third / 100);
      return 'Estimated member share: ' + money(member);
    }
    case 'pet': {
      const plan = Math.min(fourth, Math.max(0, first - second) * third / 100);
      return 'Estimated reimbursement: ' + money(plan) + ' · Your share: ' + money(first - plan);
    }
    case 'auto': {
      const member = Math.min(first, second);
      return 'Estimated insurer share: ' + money(first - member) + ' · Your share: ' + money(member);
    }
    case 'renters':
      return 'Estimated belongings value: ' + money(first + second + third);
    case 'life':
      return 'Estimated coverage gap: ' + money(Math.max(0, first + second * third - fourth));
    case 'home':
      return 'Estimated rebuilding cost: ' + money(first * second + third);
  }
}

function numberField(label, value, max = 1000000000, step = '.01', min = 0) {
  return `<label class="field">${label}<input type="number" value="${value}" min="${min}" max="${max}" step="${step}" required></label>`;
}

function bindCalculator(form, calculate) {
  const output = form.querySelector('output');
  const fields = [...form.querySelectorAll('input')];
  const update = () => {
    output.value = fields.every(input => input.validity.valid)
      ? calculate(fields.map(input => input.valueAsNumber))
      : 'Enter a valid number in each field. Percentages must be from 0 to 100.';
  };
  form.addEventListener('input', update);
  form.addEventListener('submit', event => event.preventDefault());
  update();
  return update;
}

function renderProduct(product) {
  const main = document.querySelector('#embedded-guide');
  const config = pricing[product.id];
  main.innerHTML = `

    <div class="jumps"><a href="#guide/${product.id}/coverage">Coverage</a><a href="#guide/${product.id}/documents">Eligibility &amp; documents</a><a href="#guide/${product.id}/estimates">Plans &amp; calculators</a></div>
    <section class="panel" id="coverage">
      <h3>Coverage types</h3>
      <dl class="types">${product.types.map(([type, description]) => `<dt>${type}</dt><dd>${description}</dd>`).join('')}</dl>
    </section>
    <section class="panel">
      <h3>What the policy can cover</h3><p>${product.coverage}</p>
      <p><strong>Options to compare.</strong> ${product.options}</p>
      <p><strong>Limits and exclusions to check.</strong> ${product.limits}</p>
    </section>
    <section class="panel" id="documents">
      <h3>Eligibility &amp; documents</h3><p>${product.eligibility}</p>
      <p><strong>For a quote.</strong> ${product.quote}</p>
      ${product.id === 'home' ? `<h4>Homeowners application checklist</h4>
        <ul>${homeApplicationChecklist.map(item => `<li>${item}</li>`).join('')}</ul>
        <p>${verificationEstimate}</p><p><a href="#documents">Upload practice documents</a></p>` : `<p><strong>For application or verification.</strong> ${product.docs}</p>`}
      <p id="claim-documents"><strong>For a claim.</strong> ${claimDocuments[product.id]}</p>
      <p class="note fine">Use the insurer or official program’s application if it requests sensitive records. Upload sensitive records through your insurer’s secure portal.</p>
    </section>
    <section class="panel estimate" id="estimates">
      <h3>Compare Basic and Premium</h3>
      <div class="duo">${product.plans.map(([price, details], index) => `<div class="plan"><b>${planLabel(index)}</b><strong>${money(price)}<small> / month</small></strong><span>${config.months[index]} monthly payments · ${money(price * config.months[index])} total</span><p>${details}</p></div>`).join('')}</div>
      <p class="fine">Planning rates only. A licensed insurer sets actual premiums, coverage eligibility, and effective dates.</p>
      <p><strong>What affects cost.</strong> ${product.costs}</p>
      <h4 class="separator">Calculate your premium payments</h4>
      <p class="fine">${product.id === 'health' ? 'The estimate multiplies the selected plan rate by the number of people.' : 'The calculator applies a fixed monthly amount plus a charge proportional to the selected limit.'} Use it to plan your budget. Rates exclude fees and discounts.</p>
      <form id="premium-form">
        <div class="fields">
          <label class="field">Plan<select id="starting-point"><option value="0">Basic</option><option value="1">Premium</option></select></label>
          ${numberField(config.label,config.limits[0],product.id === 'health' ? 10 : 10_000_000,1,1)}
        </div>
        <output class="result" aria-live="polite"></output>
        ${account ? '<div class="actions"><button class="button secondary" type="submit">Save estimate to my account</button></div><p class="fine">Save a planning record to try the policy, billing, and claims workflows.</p>' : '<p class="fine"><a href="#signin">Sign in</a> to save an estimate to your account.</p>'}
      </form>
      <h4 class="separator">${product.calc}</h4>
      <p class="fine">${product.calcNote}</p>
      <form id="scenario-form">
        <div class="fields">${product.fields.map(args => numberField(...args)).join('')}</div>
        <output class="result" aria-live="polite"></output>
      </form>
    </section>
    <section class="panel"><details><summary>Official references</summary><div class="sources">${product.sources.map(([name,url]) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`).join('')}</div></details></section>
  `;
  const premium = document.querySelector('#premium-form');
  const picker = premium.querySelector('select');
  const amount = premium.querySelector('input');
  const requested = new URLSearchParams(location.hash.split('?')[1] ?? '');
  if (requested.get('tier') === 'premium') picker.value = '1';
  if (requested.has('target') && estimatePremium(product,Number(picker.value),Number(requested.get('target')))) amount.value = requested.get('target');
  else amount.value = config.limits[Number(picker.value)];
  const updatePremium = bindCalculator(premium, ([target]) => {
    const estimate = estimatePremium(product,Number(picker.value),target);
    if (!estimate) return 'Enter a valid coverage amount.';
    const termLabel = estimate.months === 12 ? 'Annual (paid in full)' : 'Paid in full';
    return `Monthly · ${estimate.months} payments of ${money(estimate.monthly)}. ${termLabel} · One payment of ${money(estimate.total)} for the ${estimate.months}-month term.`;
  });
  picker.addEventListener('change', updatePremium);
  premium.addEventListener('submit',event => {
    event.preventDefault();
    const level = Number(picker.value);
    const target = Number(amount.value);
    const estimate = estimatePremium(product,level,target);
    if (estimate && premium.reportValidity()) savePlanEstimate(product,level,target,estimate);
  });
  bindCalculator(document.querySelector('#scenario-form'), values => calculateScenario(product.id, values));
}
