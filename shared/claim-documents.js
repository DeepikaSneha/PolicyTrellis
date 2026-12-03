export const claimDocuments = {
  health:'For reimbursement, first ask your provider whether they already filed the claim. If you need to file it yourself, prepare your insurer’s claim form and an itemized provider bill with dates of service, services, and charges. Include proof of payment if requested, and an Explanation of Benefits from another insurer if the plan requests it. Use your insurer’s secure claims portal to upload records and check its filing deadline.',
  auto:'Gather the policy number, date and location of the incident, photos of damage, and repair estimates or invoices. Add the police report or its number if applicable or requested.',
  home:'Gather the policy number, date and cause of loss, photos or videos of damaged areas, a list of damaged items with receipts when available, and repair estimates or invoices. Provide identification only if the insurer requests it through a secure channel.',
  renters:'Gather your policy number, date and details of loss, photos, a belongings inventory, and available receipts or proof of ownership. Include a police report if requested for theft.',
  pet:'Gather the itemized veterinary invoice, proof of payment if requested, the insurer’s claim form, and relevant vet records if the insurer asks for them.',
  life:'Ask the insurer for its beneficiary claim form and instructions. It may require a certified death certificate, proof of identity, and beneficiary information through a secure channel.',
};
export const claimReferenceHelp = 'A CLM number is PolicyTrellis’s reference number for an individual claim. It starts with CLM, for example CLM-1042. You can find it in the confirmation shown after filing or next to the saved claim under Claims.';
const almReferenceHelp = 'If your paperwork says ALM, check with the organization that sent it for the meaning of that label.';

export function claimReferenceExplanation(question) {
  const text = question.toLowerCase().replace(/[’']/g, '').trim();
  const mentionsClm = /\bclm\b|\bclaim (?:reference(?: number)?|number|id)\b/.test(text);
  const mentionsAlm = /\balm\b/.test(text);
  if (!mentionsClm && !mentionsAlm) return null;

  const definition = /^(?:clm|alm|claim)(?: (?:reference|number|id)){0,2}[?.!]*$/.test(text)
    || /\b(?:what (?:is|are)|whats|define|explain|meaning of) (?:a |an |the |my )?(?:clm|alm|claim (?:reference|number|id))\b/.test(text)
    || /\bwhat (?:does|do) (?:a |an |the )?(?:clm|alm)\b.*\b(?:mean|stand for)\b/.test(text)
    || (mentionsAlm && mentionsClm && /\b(?:difference|compare|versus|vs)\b/.test(text));
  const location = /\bwhere\b.*\b(?:find|locate|see|look up)\b|\bwhere(?: is| are|s)\b/.test(text)
    && !/\b(?:track|status|pending|enter)\b/.test(text);
  if (!definition && !location) return null;

  if (!mentionsAlm) return claimReferenceHelp;
  if (mentionsClm) return claimReferenceHelp + ' ' + almReferenceHelp;
  return 'Did you mean a CLM number? ' + claimReferenceHelp + ' ' + almReferenceHelp;
}
export const verificationEstimate = 'For planning, allow up to 5 business days after all required documents are received. If a document is missing or unreadable, the estimate starts once the checklist is complete.';
export const homeApplicationChecklist = [
  'Government-issued photo ID',
  'Proof of property ownership, such as a deed or closing disclosure',
  'Details of prior coverage if applicable, such as your current declarations page',
  'Exterior or roof photos and any inspection report if requested',
];
export const homeApplication = 'For a homeowners application, prepare the property address, ownership and occupancy information, rebuilding estimate, roof age and construction details. The upload checklist is: ' + homeApplicationChecklist.map((item,index) => (index + 1) + '. ' + item + '.').join(' ') + ' Use sample files here and submit real documents through your insurer’s secure portal.';
