export const profileFields = {
  phone: { label:'Phone number', type:'tel', autocomplete:'tel', max:28 },
  address1: { label:'Street address', autocomplete:'address-line1', max:120 },
  address2: { label:'Apartment, unit, or suite', autocomplete:'address-line2', max:60 },
  city: { label:'City', autocomplete:'address-level2', max:80 },
  state: { label:'State or territory', autocomplete:'address-level1' },
  zip: { label:'ZIP code', autocomplete:'postal-code', max:10 },
  contactMethod: { label:'Preferred contact method', options:{email:'Email',phone:'Phone'} },
  insuranceInterest: { label:'Insurance you’re interested in', options:{auto:'Auto',home:'Homeowners',health:'Health',renters:'Renters',pet:'Pet',life:'Life'} },
};

export const stateCodes = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI AA AE AP'.split(' ');

export function cleanProfileDetails(body) {
  const details = {};
  for (const [key, field] of Object.entries(profileFields)) {
    const value = body[key] ?? '';
    if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value) || value.trim().length > (field.max ?? 20)) {
      return {error:'Enter a valid value for ' + field.label.toLowerCase() + '.'};
    }
    details[key] = value.trim();
    if (field.options && details[key] && !Object.hasOwn(field.options,details[key])) {
      return {error:'Choose a listed option for ' + field.label.toLowerCase() + '.'};
    }
  }
  const phone = details.phone.replace(/[() .-]/g, '');
  if (details.phone && !/^\+?\d{7,15}$/.test(phone)) return {error:'Enter a phone number with 7 to 15 digits.'};
  if (details.contactMethod === 'phone' && !phone) return {error:'Enter a phone number to choose phone as your preferred contact method.'};
  if (details.state && !stateCodes.includes(details.state)) return {error:'Select a U.S. state or territory.'};
  if (details.zip && !/^\d{5}(-\d{4})?$/.test(details.zip)) return {error:'Enter a U.S. ZIP code such as 63101 or 63101-1234.'};
  return {details};
}
