import { insuranceFaq, matchInsuranceFaq } from './insurance-faq.mjs';
import { company, signInHelp } from '../shared/company.js';
import { pricing, estimatePremium, planLabel, asUSD } from '../shared/pricing.js';
import { claimDocuments, claimReferenceExplanation, homeApplication, verificationEstimate } from '../shared/claim-documents.js';
import { products } from '../website/products.js';
import { serviceGuidance } from '../shared/service-guidance.js';

const servicePolicies = serviceGuidance.map(guide => ({
  ...guide, id:'ES-SERVICE-' + guide.id.toUpperCase(), tier:'All', topic:'service',
  href:'/#guidance/service/' + guide.id, label:'Open ' + (guide.group === 'claims' ? 'claims and roadside guidance' : 'insurance help'),
}));

export const policies = [
  { id:'ENH-ACCESS', title:'Enhanced · Account access', tier:'Enhanced', topic:'access', terms:'signin sign login password passkey account profile reset troubleshoot access credentials', text:'Sign in with your account email and password. If you already added a passkey, enter your email and select Sign in with a passkey. In Your profile, Enhanced members can open Profile settings to manage account access. Use Change password while signed in to update your password. Never share passwords or verification codes with support.' },
  { id:'BAS-ACCESS', title:'Basic · Account access', tier:'Basic', topic:'access', terms:'signin sign login password passkey account profile reset troubleshoot access credentials', text:'Sign in with your account email and password. A passkey already added in Profile settings can be used from the sign-in page. For account access issues, use a standard support case. Never share passwords or verification codes.' },
  { id:'ENH-CASE', title:'Enhanced · Priority case', tier:'Enhanced', topic:'ticket', terms:'ticket case open create escalation priority support incident', text:'Verified Enhanced members with an active policy can open a simulated priority support case. Describe the issue without personal, medical or payment details. This case is separate from filing an insurance claim.' },
  { id:'BAS-CASE', title:'Basic · Standard case', tier:'Basic', topic:'ticket', terms:'ticket case open create escalation standard support incident', text:'Verified Basic members with an active policy can open a simulated standard support case. Describe the issue without personal, medical or payment details. This case is separate from filing an insurance claim.' },
  { id:'ES-BILLING', title:'Billing · Installments and receipts', tier:'All', topic:'billing', terms:'invoice invoices billing payment payments premium receipt receipts charge balance installment installments pay refund credit money download', href:'/#billing', label:'Open Billing & payments', text:'To download an official invoice, sign in to the issuing insurer’s secure billing portal and open its invoices or statements. In PolicyTrellis, open Your account → Billing & payments for upcoming installments and payment history with receipt references. PolicyTrellis records planning installments without charging a payment method.' },
  { id:'ES-CONTRACT', title:'Policies · Status and terms', tier:'All', topic:'contract', terms:'contract subscription renewal renew expired expiry expires cancellation cancel agreement effective policy term active', text:'Open Your account and then Policies to review the plan, start date, billing schedule, and coverage summary. Contact your insurer to change or renew issued coverage. PolicyTrellis helps organize your records.' },
  { id:'ES-CLAIMS', title:'Claims · File and track', tier:'All', topic:'claims', terms:'claim claims status track tracking file report submit damage claim reference progress received review pending ongoing', text:'Open Claims in your member center and choose the policy tied to the incident. Record the incident date, category, and description and keep your claim reference. Enter the CLM reference and choose Track claim in the Claims center. A Submitted or In review status does not confirm coverage or a payout.' },
  { id:'ES-HEALTH', title:'Health · Medical, dental and vision', tier:'All', topic:'health', terms:'health medical healthcare doctor clinic prescription dental vision in-network copay coinsurance preexisting marketplace eligibility hospital treatment glasses', text:'Health insurance helps share the cost of covered medical care, such as doctor visits, hospital care, and prescriptions, depending on the plan. Dental, vision, and supplemental coverage may be separate. A premium is the amount you pay for the plan. A deductible, copay, or coinsurance may apply when you receive care. Check the exact plan and provider network, prescription formulary, and expected cost sharing. Use the health guide for document preparation and the in-network cost calculator. This guide cannot confirm your eligibility or coverage for a particular visit.' },
  { id:'ES-PET', title:'Pet · Accidents, illness and wellness', tier:'All', topic:'pet', terms:'pet pets dog dogs cat cats veterinary vet animal kitten puppy wellness reimbursement accident illness waiting preexisting eligibility', text:'Pet insurance may offer accident-only or accident-and-illness coverage. A wellness add-on may contribute to specified routine services. Compare waiting periods, pre-existing condition rules, deductible, reimbursement rate and annual limit. Check the actual policy before assuming a vet bill is eligible.' },
  { id:'ES-AUTO', title:'Auto · Coverage and limits', tier:'All', topic:'auto', terms:'auto automobile car vehicle motorcycle liability comprehensive collision accident roadside rideshare rental vehicle deductible eligibility', text:'Auto insurance can include liability, collision, comprehensive, and state-specific coverages. Check the requirements for your state and ask about exclusions for business or rideshare use. The Auto guide includes documents to prepare and a repair calculator. Check requirements and premiums with your insurer.' },
  { id:'ES-RENT', title:'Renters · Belongings and liability', tier:'All', topic:'renters', terms:'renters renter rental apartment tenant roommate belongings theft furniture landlord personal property eligibility', text:'Renters coverage may protect eligible belongings, personal liability, and additional living expenses after a covered loss. Check who is named, replacement cost versus actual cash value, and per-item limits. A belongings inventory can help you compare limits.' },
  { id:'ES-LIFE', title:'Life · Beneficiaries and terms', tier:'All', topic:'life', terms:'life death beneficiary beneficiaries term whole universal family income replacement policy underwriting eligibility', text:'Term life covers a defined period under the contract. Permanent policies such as whole or universal life may continue longer under their funding and contract terms. Review the benefit, term, premium guarantees, and exclusions. The coverage-gap calculator helps you estimate your coverage needs.' },
  { id:'ES-HOME', title:'Homeowners · Home and property', tier:'All', topic:'home', terms:'home homeowners house dwelling property rebuilding roof flood earthquake mortgage condominium condo deductible eligibility', text:'Homeowners coverage can include the dwelling, belongings, personal liability, and extra living expenses for covered losses. Compare a rebuilding estimate with your dwelling limit. Check flood and earthquake separately and ask about roof settlement and wind or hail deductibles.' },
  ...insuranceFaq,
  ...servicePolicies,
];

const guideTopics = [
  ['health', 'ES-HEALTH', 'health|health care|healthcare|medical|dental|vision'],
  ['pet', 'ES-PET', 'pet|dog|cat'],
  ['auto', 'ES-AUTO', 'car|auto|automobile|vehicle|motorcycle'],
  ['renters', 'ES-RENT', 'renter(?:s)?|tenant'],
  ['life', 'ES-LIFE', 'life'],
  ['home', 'ES-HOME', 'home|homeowner(?:s)?|house'],
];
const normalized = message => message.toLowerCase().replace(/[.!?,–—-]/g, ' ').replace(/[’']/g, '').replace(/\bu\b/g, 'you').replace(/\s+/g, ' ').trim();
const guideRequest = /^(?:please )?(?:(?:can you |could you )?(?:please )?(?:tell (?:me )?(?:more )?(?:about )?|explain |help(?: me)? with |give me (?:an )?overview of )|(?:what (?:is|are|about)|how does|what does|overview of|guide to) +)(?:the )?/;
const guideEnding = / (?:please|work|cover|basics|guide|guidance|overview|plans?)$/;
const wholeCategory = ([,,pattern], subject) => new RegExp('^(?:' + pattern + ')(?: insurance)?$').test(subject);
const mentionedCategory = text => {
  const topics = guideTopics.filter(([,,pattern]) => new RegExp('\\b(?:' + pattern + ')\\b').test(text));
  return topics.length === 1 ? topics[0] : undefined;
};
const choose = 'Which type of insurance do you mean: health, auto, pet, renters, homeowners, or life?';
const comparesTiers = text => /\bbasic\b/.test(text) && /\b(?:premium|enhanced)\b/.test(text)
  && /\b(?:difference|differ|compare|comparison|versus|vs|better|benefits)\b/.test(text);

function comparePlans(product) {
  const describe = ([price, summary], tier) => {
    const features = summary.split(' · ');
    const months = pricing[product.id].months[tier];
    return `${planLabel(tier)} is ${asUSD(price)} per month for ${months} months (${asUSD(price * months)} total), with ${features.length} listed features: ${features.join(', ')}.`;
  };
  const [[basic], [premium]] = product.plans;
  return `${product.label} example. ${product.plans.map(describe).join(' ')} The Premium monthly payment is ${asUSD(premium - basic)} higher. These are planning estimates.`;
}

export function relatedSiteHelp(question) {
  const text = normalized(question);
  const topic = mentionedCategory(text);
  if (/\b(?:claims?|clm|adjuster)\b/.test(text)) return {
    answer:'The Claims guide explains how to file, which documents to gather, and how to track a saved claim by its CLM reference. Are you filing a new claim or checking one you already filed?',
    href:'/#guidance/claims', label:'Open the Claims guide',
  };
  if (/\b(?:billing|bills?|payments?|receipts?|invoices?|installments?)\b/.test(text)) return {
    answer:'Billing & payments shows upcoming installments and recorded payments. Are you looking for your next payment, a receipt, or payment options?',
    href:'/#billing', label:'Open Billing & payments',
  };
  if (/\b(?:documents?|paperwork|uploads?)\b/.test(text)) return {
    answer:'The application checklists show what to prepare for each type of coverage. Are you applying for coverage or submitting documents for an existing claim?',
    href:'/#guidance/documents', label:'Open application checklists',
  };
  if (topic) {
    const product = products.find(item => item.id === topic[0]);
    return {answer:`The ${product.name.toLowerCase()} guide explains coverage, exclusions, and estimated costs. Which part would you like to check?`,
      href:'/#guide/' + product.id, label:'Open ' + product.label.toLowerCase() + ' guide'};
  }
  return {
    answer:'PolicyTrellis can help with coverage, quotes, policy documents, billing, and claims. Which of those would you like help with?',
    href:'/#guidance/service', label:'Open insurance help',
  };
}

export function publicGuideFor(message, previous = '') {
  const text = normalized(message);
  const subject = text.replace(guideRequest, '').replace(guideEnding, '');
  if (comparesTiers(text) || (comparesTiers(normalized(previous)) && guideTopics.some(topic => wholeCategory(topic, subject)))) {
    const category = mentionedCategory(text);
    const product = products.find(item => item.id === (category?.[0] ?? 'renters'));
    const intro = 'Basic generally has a lower monthly price and covers the essentials. Premium costs more and can add benefits, raise limits, or lower what you pay out of pocket. The number of features and prices depend on the insurance type.';
    return {outcome:category ? 'Grounded' : 'Choose a guide', policy:{
      id:'ES-PLAN-COMPARISON',title:'Basic and Premium plan comparison',
      href:category ? '/#guide/' + product.id + '/estimates' : '/#payment-plans',
      label:category ? 'Open ' + product.label.toLowerCase() + ' calculator' : 'Compare payment plans',
      text:category ? comparePlans(product) : intro + ' ' + comparePlans(product)
        + ' Do you mean auto, homeowners, health, renters, pet, or life insurance?',
    }};
  }
  const referenceExplanation = claimReferenceExplanation(message);
  if (referenceExplanation) {
    return {policy:{id:'ES-CLAIM-REFERENCE',title:'Claim reference numbers',text:referenceExplanation}};
  }
  const accessProblem = /\b(forgot|forget|cant|cannot|unable|lost|reset|recover|trouble)\b/.test(text) && /\b(email|password+|login|log in|sign in|passkey|account)\b/.test(text);
  if (accessProblem || /^(?:account recovery|(?:account )?(?:sign in|log in|login) (?:guidance|help))$/.test(subject)) {
    return {policy:{id:'ES-RECOVERY',title:'Sign-in help',href:'/#guidance/recovery',label:'Open sign-in help',text:signInHelp}};
  }
  if (/\b(?:change|update|edit|replace)\b.*\b(?:e ?mail|username)\b/.test(text) && /\b(?:sign in|log in|login|account)\b/.test(text)) {
    return {policy:{id:'ES-SIGN-IN-EMAIL',title:'Changing your sign-in email',href:'/#profile',label:'Open profile settings',
      text:'Profile settings shows your registered email. To change the email you use to sign in, contact PolicyTrellis support. Keep your password and verification codes private.'}};
  }
  if (/\b(?:find|see|get|look up|where)\b.*\bpolicy (?:number|id)\b/.test(text)) {
    return {policy:{id:'ES-POLICY-NUMBER',title:'Finding a policy number',href:'/#policies',label:'Open policies',
      text:'Sign in and open Policies. The ID is listed below each saved plan or estimate. Find your official policy number on your insurer’s declarations page or in its secure account.'}};
  }
  if (/\b(?:pay|make a payment)\b.*\b(?:bill|here|on eversure)\b/.test(text)
    && !/\b(?:monthly|annually|escrow|autopay|automatic|up front)\b/.test(text)) {
    return {policy:{...policies.find(item => item.id === 'ES-BILLING'),
      text:'Open Billing & payments to record an installment for planning or review your payment history. Pay an actual bill through your issuing insurer’s secure billing portal.'}};
  }
  if (/\bmy invoice\b/.test(text)) return {policy:policies.find(item => item.id === 'ES-BILLING')};
  if (/\b(?:hiring|career[s]?|vacanc(?:y|ies)|job(?:s| openings?)?|opening for job|open positions)\b/.test(text)) {
    return {policy:{id:'ES-CAREERS',title:'Careers',href:'/#careers',label:'Open careers',text:company.careers}};
  }
  const claimDispute = /\b(?:rejected|denied|denial|appeal)\b/.test(text) && /\bclaims?\b/.test(text);
  const service = !claimDispute && servicePolicies.find(guide => guide.match.test(text)
    && (guide.id !== 'ES-SERVICE-PAYOUT' || !/\bdeductible\b/.test(text))
    && (guide.id !== 'ES-SERVICE-POLICY-CHANGES' || !(/\bdeductible\b/.test(text) && /\b(?:premium|price|cost)\b/.test(text)))
    && (guide.id !== 'ES-SERVICE-MISSED-PAYMENT' || !/\b(?:escrow|impound account)\b/.test(text)));
  if (service) return {policy:service};
  const quotePreparation = /\bquotes?\b/.test(text) && (/\b(?:what|which)\b.*\b(?:information|details|documents?|need|prepare)\b/.test(text)
    || /\b(?:how (?:do|can|should) i|where (?:do|can) i)\b.*\b(?:get|obtain|request|prepare|start)\b/.test(text));
  if (quotePreparation) {
    const quoteTopic = mentionedCategory(text) ?? mentionedCategory(normalized(previous));
    const product = products.find(item => item.id === quoteTopic?.[0]);
    return {policy: {
      id:'ES-QUOTE-PREPARATION', title:'Preparing for an insurance quote',
      href:product ? '/#guide/' + product.id + '/documents' : '/#guidance/quotes',
      label:product ? 'Open ' + product.label.toLowerCase() + ' quote checklist' : 'Open quote checklists',
      text:product
        ? 'For ' + product.name.toLowerCase() + ', prepare these details. ' + product.quote + ' Compare estimated costs on PolicyTrellis. Request a confirmed quote from a licensed insurer and submit sensitive information through its secure channel.'
        : 'Choose the coverage you want. The auto checklist starts with vehicle and driver details. The home checklist starts with the property and rebuilding details. The renters checklist starts with the rental address and the value of your belongings. Use the quote checklists to find the details for your coverage.',
    }};
  }
  if (/\bclm (?:number|reference|id)\b/.test(text)
    || (/\b(?:track|tracking|trap|status|pending|still waiting|in review)\b/.test(text) && /\b(?:claims?|clm)\b/.test(text)
      && !/\b(?:how long|processing time|timeline|turnaround|denied|rejected|appeal)\b/.test(text))) {
    return {policy:{id:'ES-CLAIMS',title:'Track a claim',href:'/#claims',label:'Open claim tracker',
      text:'Sign in to the account that filed the claim, then enter your CLM reference number in Claims to check a saved record. If your real claim has been pending, follow up with the issuing insurer or adjuster using their claim reference and ask what is outstanding and when to expect an update.'}};
  }
  if (/\b(?:cheapest|lowest priced|least expensive|lowest premium)\b/.test(text)) {
    const category = mentionedCategory(text) ?? mentionedCategory(normalized(previous));
    const [lowest] = (category ? products.filter(product => product.id === category[0]) : [...products])
      .sort((a,b) => a.plans[0][0] - b.plans[0][0]);
    return {policy:{id:'ES-STARTING-RATES',title:'Displayed starting estimates',href:'/#coverage',label:'Compare insurance types',
      text:`Among ${category ? lowest.name + ' plans' : 'the sample rates shown on PolicyTrellis'}, ${lowest.name} Basic has the lowest listed monthly estimate, ${asUSD(lowest.plans[0][0])}.${category ? '' : ' These products cover different risks. Tell me the type you need and I can compare its prices.'} Your actual quote depends on the insurer.`}};
  }
  const homeDocs = mentionedCategory(text)?.[0] === 'home'
    && /\b(?:documents?|paperwork|checklist)\b/.test(text)
    && /\b(?:buy|take|apply|need|required|upload|checklist)\b/.test(text)
    && !/\b(?:claims?|missing|proof of identity|proof of ownership|ownership documents?|identification|only)\b/.test(text);
  if (homeDocs) return {policy:{id:'ES-HOME-APPLICATION',title:'Homeowners application checklist',href:'/#guide/home/documents',label:'Open homeowners checklist',
    text:homeApplication + ' ' + verificationEstimate}};
  const documentFollowup = /^(?:and )?(?:what|which) (?:documents?|paperwork)(?: do i need| should i prepare| are required)?$/.test(text);
  const previousCategory = documentFollowup && mentionedCategory(normalized(previous));
  const applicationTopic = previousCategory && !/\b(?:claims?|policy documents?|id cards?)\b/.test(normalized(previous))
    ? previousCategory : undefined;
  const faq = matchInsuranceFaq(text, message);
  if (faq?.id === 'ES-FAQ-POLICY-DOC' && /\b(?:insurance id cards?|insurance cards?|id cards?|proof of auto insurance)\b/.test(text)
    && !/\bpolicy (?:documents?|summary)\b/.test(text)) {
    return {policy:{...faq, href:'/#policies/id-card', label:'Open auto ID cards'}};
  }
  if (faq?.id === 'ES-FAQ-INSTALLMENTS') {
    const category = mentionedCategory(text) ?? mentionedCategory(normalized(previous));
    return {
      policy: category ? {...faq, href:'/#guide/' + category[0] + '/estimates'} : faq,
      link: {href:'/#billing', label:'Open billing and payments'},
    };
  }
  if (faq && !(applicationTopic && faq.id === 'ES-FAQ-POLICY-DOC')) return {policy:faq, outcome:faq.id === 'ES-FAQ-FLOOD' ? 'Contact support' : undefined};
  const contact = /\b(?:e ?mail|phone|telephone|contact|customer service (?:number|details)|location|address|headquarters|based in|call (?:you|eversure))\b/.test(text)
    || /\bwhere (?:are you|is eversure|is (?:this|the) (?:insurance )?company)\b/.test(text);
  if (contact && !/\b(?:my|change|update|verify)\s+(?:(?:sign in|account)\s+)?(?:e ?mail|phone|address)\b/.test(text)) {
    return {policy:{id:'ES-CONTACT',title:'Contact PolicyTrellis',href:'/#contact',label:'Open contact details',
      text:`Email PolicyTrellis at ${company.email}. Location: ${company.location}. Listed phone: ${company.phone} (reserved display number). For assistance, use email.`}};
  }
  if (/\b(?:ever ?sure|company)\b/.test(subject) && /\b(?:about|company|overview|who|what)\b/.test(text)) {
    return {policy:{id:'ES-ABOUT',title:'About PolicyTrellis',href:'/#about',label:'About PolicyTrellis',text:company.about}};
  }
  const tierFollowup = /^(?:(?:and|what about|how about) )?(?:basic|premium|enhanced|advanced)(?: (?:plan|tier|option))?$/.test(text);
  const contextual = tierFollowup || /\b(?:this|that|it|the plan)\b/.test(text) || /^(?:what|which) documents|^how (?:much|do i)/.test(text);
  const topic = guideTopics.find(item => wholeCategory(item,subject)) ?? mentionedCategory(text)
    ?? applicationTopic ?? (contextual ? mentionedCategory(normalized(previous)) : undefined);
  const intent = /\b(documents?|paperwork|checklist)\b/.test(text) ? 'documents'
    : /\b(join|enroll(?:ment)?|eligib(?:le|ility)|qualif(?:y|ications)|sign up|requirements)\b/.test(text) ? 'eligibility'
    : /\b(how much|cost|premium|price|pricing|pay+)\b/.test(text) ? 'price'
    : tierFollowup || /\b(plan|plans|basic|enhanced)\b/.test(text) ? 'plans' : '';
  const claimQuestion = /\bclaim(?:s|ing)?\b/.test(text) && /\b(documents?|paperwork|submit|upload|proof|receipts?|what (?:do i|will i) need)\b/.test(text);
  if (claimQuestion) {
    const id = topic?.[0] ?? (/\bpolice report\b/.test(text) ? 'auto' : undefined);
    return {policy:{id:'ES-CLAIMS', title:'Claim documents',label:id ? 'Open claim documents' : 'Read the claim guide',href:id ? '/#guide/' + id + '/documents?focus=claim' : '/#guidance/claims',
      text:id ? claimDocuments[id] + (id === 'auto' && /\bupload\b/.test(text) ? ' Use your insurer’s secure claims portal to submit it.' : '') : 'For an insurance claim, start with your policy number, the incident or service date, and the insurer’s claim form. Keep photos and repair estimates for damage or itemized bills for medical expenses. Which type of insurance is this for?'}};
  }
  if (topic?.[0] === 'health' && /^(?:documents|paperwork|checklist) (?:for )?health$/.test(text)) {
    return {policy:{id:'ES-HEALTH',title:'Health enrollment and claim documents',href:'/#guide/health/documents',label:'Open health document checklists',
      text:'For enrollment, follow the insurer’s or Marketplace’s verification notice. For reimbursement, prepare the insurer’s claim form and an itemized provider bill. The health guide has separate checklists for both.'}};
  }
  if (!topic && /\bclaims?\b/.test(text) && /\b(?:file|report|submit|guidance|guide|work)\b/.test(text)) {
    const policy = policies.find(item => item.id === 'ES-CLAIMS');
    return {policy:{...policy,href:'/#guidance/claims',label:'Read the claim guide'}};
  }
  if (!topic && intent === 'documents' && /\binsurance\b/.test(text)) {
    return {policy:{id:'ES-APPLICATION',title:'Insurance application documents',href:'/#guidance/documents',label:'Open application checklists',
      text:'Start with the checklist for the coverage you want. Auto typically uses your driver and vehicle information. Homeowners uses property and building details. Health enrollment depends on the insurer or program. The website has checklists for each type of coverage.'}};
  }
  if (!topic) {
    if (subject === 'insurance' || /\b(?:types|kinds|categories) of insurance\b/.test(text)) return {menu:true};
    if (intent && /\b(insurance|plan|plans)\b/.test(text)) return {clarify:choose};
    return null;
  }
  const [id,policyId] = topic;
  const product = products.find(item => item.id === id);
  const policy = policies.find(item => item.id === policyId);
  const href = '/#guide/' + id;
  if (intent === 'documents' || intent === 'eligibility') {
    const answer = intent === 'documents' ? (id === 'home' ? homeApplication + ' ' + verificationEstimate : product.quote + ' ' + product.docs) : product.eligibility;
    return {policy:{...policy, href:intent === 'documents' ? href + '/documents' : href, label:intent === 'documents' ? 'Open document checklist' : 'Review eligibility', text:answer + ' Use the ' + product.label + ' guide for details. Keep personal records out of this chat.'}};
  }
  if (intent === 'price' || intent === 'plans') {
    const config = pricing[id];
    const raw = (tierFollowup ? previous : message).match(/(?:\$\s*\d[\d,.]*(?:\s*k\b)?|\b\d[\d,.]*\s*k\b|\b\d[\d,.]*\s*(?:\$|dollars?\b))/i)?.[0];
    const target = raw ? Number(raw.replace(/[^\d.]/g,'')) * (/k/i.test(raw) ? 1000 : 1) : null;
    const level = (tierFollowup && /\b(?:premium|enhanced|advanced)\b/.test(text)) || /\b(?:premium|enhanced|advanced) (?:plan|tier|option)\b|\b(?:on|with|for) premium\b/.test(text) ? 1 : 0;
    const estimated = id !== 'health' && target && estimatePremium(product,level,target);
    if (estimated) {
      const coverage = config.label.replace(' ($)','').toLowerCase();
      const clarification = id === 'home' ? ' I treated your amount as building coverage. What ZIP code and deductible should an insurer use when preparing your quote? If you meant belongings or liability, tell me which one.' : '';
      const evidence = id === 'home' ? homeApplication : product.docs;
      return {policy:{...policy, href:href + '/estimates?target=' + target + '&tier=' + (level ? 'premium' : 'basic'),
        text:`For a ${asUSD(target)} ${coverage}, ${planLabel(level)} estimates ${asUSD(estimated.monthly)} for the first payment and each month for ${estimated.months} months, or ${asUSD(estimated.total)} total.${clarification} This is a planning estimate. A licensed insurer must confirm the rate and approve coverage. ${evidence}`}};
    }
    const evidence = id === 'home' ? homeApplication : product.docs;
    return {policy:{...policy,href:href + '/estimates',text:product.plans.map(([price, details],index) =>
      `${planLabel(index)}: ${asUSD(price)} per month for ${config.months[index]} months (${asUSD(price * config.months[index])} total). ${details}.`
      ).join(' ') + ' These are planning rates. Use the calculator to change your coverage and review the documents for an insurer’s application. ' + evidence}};
  }

  if (wholeCategory(topic,subject)) return {policy:{...policy,href}};
  return null;
}
