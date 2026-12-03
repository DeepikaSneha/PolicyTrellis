import { claimReference, findClaim, recordKey, sessionKey, asksForCurrentPlan, nextInstallment, installmentDate } from '../shared/member-records.js';
import { asUSD, planLabel } from '../shared/pricing.js';
import { claimReferenceExplanation } from '../shared/claim-documents.js';
import { products } from '../website/products.js';

function browserMember(account) {
  try {
    const key = account?.id ?? JSON.parse(sessionStorage.getItem(sessionKey));
    const saved = JSON.parse(localStorage.getItem(recordKey));
    if (key === 'member') return null;
    if (key === 'empty' && !saved?.empty) return { policies:[],claims:[] };
    return key && Object.hasOwn(saved ?? {},key) ? saved[key] : account?.id ? {policies:[],claims:[]} : null;
  } catch { return null; }
}

export function memberHelp(question, account, language) {
  const text = question.trim();
  if (claimReferenceExplanation(text)) return null;
  if (/\bES-[A-Z0-9-]+\b/i.test(text) && /\b(track|status|claim|reference)\b/i.test(text)) {
    return {href:'/#claims',label:'Open claim tracker',text:'That ES reference identifies a support case, a handoff, or a policy. For tracking an insurance claim, use the reference beginning with CLM from your filing confirmation.'};
  }
  const reference = text.match(/\bCLM(?:\s*[-–—]\s*|\s+(?=[A-Z0-9]*\d)|(?=\d))[A-Z0-9]{4,16}\b/i)?.[0]
    ?? text.match(/\b(?:claim (?:number|reference|id)|reference (?:number|id))\s*[:#-]?\s*(\d{4,16})\b/i)?.[1]
    ?? (/^\d{4,16}$/.test(text) ? text : null);
  const member = browserMember(account);
  if (reference) {
    const id = claimReference(reference);
    const claim = findClaim(member?.claims ?? [], id);
    return { href:'/#claims/' + id, label:'Open claim tracker', text:claim
      ? `${claim.id} · ${claim.kind} · Status: ${claim.status}. Open Claims to see the record and next steps.`
      : member
        ? `No match for ${id} in this account. Check the reference and use the browser where the claim was filed.`
        : `Open Claims and sign in to the account where ${id} was filed. Claims are saved in the browser where you filed them.` };
  }
  if (!asksForCurrentPlan(text)) return null;
  const telugu = language === 'te-IN' || /[\u0C00-\u0C7F]/u.test(text);
  if (!member) return {href:'/#signin',label:telugu ? 'సైన్ ఇన్ చేయండి' : 'Sign in',
    text:telugu ? 'మీ ప్రస్తుత ప్లాన్, దాని స్థాయి, తదుపరి చెల్లింపు వివరాలు తెలుసుకోవడానికి సైన్ ఇన్ చేయండి.'
      : 'Sign in so I can check your existing plan, tier, and next payment.'};
  const savedPolicies = member.policies ?? [];
  if (!savedPolicies.length) return {href:'/#coverage',label:telugu ? 'ఇన్సూరెన్స్ ప్లాన్లు చూడండి' : 'Get insurance',
    text:telugu ? 'ఈ ఖాతాలో ఇన్సూరెన్స్ ప్లాన్ ఏదీ నమోదు కాలేదు. చెల్లించాల్సిన వాయిదాలు లేవు. మీకు సరిపోయే ప్లాన్ కోసం అందుబాటులో ఉన్న ప్లాన్లను చూడండి.'
      : 'There is no insurance plan saved for this account. There are no payments due. You can compare plans to see what fits.'};
  return {text:savedPolicies.map(policy => {
    const label = products.find(product => product.id === policy.product)?.name ?? 'Insurance';
    const next = nextInstallment(policy);
    if (telugu) {
      const product = {auto:'వాహన',home:'ఇంటి',health:'ఆరోగ్య',renters:'అద్దెదారుల',pet:'పెంపుడు జంతువుల',life:'జీవిత'}[policy.product];
      const tier = planLabel(policy.level) === 'Basic' ? 'బేసిక్' : 'ప్రీమియం';
      const payment = next
        ? `తదుపరి వాయిదా ${asUSD(policy.premium)}. చెల్లించాల్సిన తేదీ ${installmentDate(next.due, 'te-IN')}. మొత్తం ${policy.months} వాయిదాల్లో ఇది ${next.number}వ వాయిదా.`
        : 'ప్రస్తుతం చెల్లించాల్సిన వాయిదా లేదు.';
      return `మీ ${product ? product + ' ' : ''}ఇన్సూరెన్స్ ప్లాన్ ${tier} (పాలసీ ${policy.id}). ${payment}`;
    }
    const payment = next
      ? `Your next payment is ${asUSD(policy.premium)} due ${installmentDate(next.due)} (installment ${next.number} of ${policy.months}).`
      : 'There is no outstanding installment on this schedule.';
    return `Your ${label} ${policy.planning ? 'saved planning estimate' : 'plan'} is ${planLabel(policy.level)} (${policy.planning ? 'record' : 'policy'} ${policy.id}). ${payment}`;
  }).join(' ')};
}
