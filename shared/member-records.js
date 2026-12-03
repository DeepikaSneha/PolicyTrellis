export const recordKey = 'eversure-site-v2-records';
export const sessionKey = 'eversure-site-v2-session';

export function claimReference(input) {
  const value = String(input ?? '').trim().toUpperCase();
  const match = value.match(/^CLM[\s\-–—]*([A-Z0-9]{4,16})$/);
  return match ? 'CLM-' + match[1] : /^\d{4,16}$/.test(value) ? 'CLM-' + value : '';
}

export function findClaim(claims, reference) {
  const id = claimReference(reference);
  return id ? claims.find(claim => claimReference(claim.id) === id) : undefined;
}

export function asksForCurrentPlan(question) {
  const text = question.toLowerCase().replace(/[’']/g, '');
  if (/\b(?:cover(?:ed|age)?|eligible|deductible|include|change|cancel|upgrade|renew|add|download|retrieve|document|documents|address|card)\b|\b(?:policy|plan) (?:number|id)\b/.test(text)) return false;
  if (/(?:కవరేజ్|మార్చ|రద్దు|ఎంత కవర్)/u.test(text)) return false;
  const teluguAccount = /(?:నా\s|నేను\s|నాకు\s)/u.test(text) && /(?:ప్లాన్|ప్లాను|పాలసీ|పాలసి|బేసిక్|ప్రీమియం|\bplan\b)/u.test(text);
  const teluguQuestion = /(?:ఏంటి|ఏమిటి|ఏది|చెప్ప|ఉన్నాన|ఉంది|ఎందులో)/u.test(text);
  return (teluguAccount && teluguQuestion) || /\bmy\s+(?:(?:current|active|existing|recent|latest|enrolled|insurance|auto|health|home|life|pet|renters)\s+)*(?:plans?|polic(?:y|ies)|(?:plan|policy) tier|tier)\b/.test(text)
    || /\b(?:what|which) (?:plan|tier) (?:am i on|do i have)\b/.test(text)
    || /\bam i (?:on|in) (?:the )?(?:basic|premium|enhanced|advanced)\b/.test(text);
}

export function nextInstallment(policy) {
  const paid = policy.payments?.length ?? 0;
  if (paid >= policy.months || !/^\d{4}-\d{2}-\d{2}$/.test(policy.start ?? '')) return null;
  const [year, month, day] = policy.start.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + paid, 1));
  const end = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0));
  target.setUTCDate(Math.min(day, end.getUTCDate()));
  return {number:paid + 1, due:target.toISOString().slice(0,10)};
}

export function installmentDate(value, language = 'en-US') {
  return new Intl.DateTimeFormat(language, {dateStyle:'medium',timeZone:'UTC'}).format(new Date(value + 'T12:00:00Z'));
}
