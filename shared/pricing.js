export const pricing = {
  auto: { label:'Bodily injury limit per person ($)', limits:[25000,100000], floors:[35,60], months:[4,6] },
  home: { label:'Dwelling limit ($)', limits:[250000,350000], floors:[35,50], months:[12,12] },
  renters: { label:'Belongings limit ($)', limits:[20000,40000], floors:[8,12], months:[12,12] },
  pet: { label:'Annual reimbursement limit ($)', limits:[3000,10000], floors:[12,22], months:[12,12] },
  life: { label:'Death benefit ($)', limits:[250000,500000], floors:[8,12], months:[12,12] },
  health: { label:'People covered', limits:[1,1], floors:[0,0], months:[12,12] },
};
export const planLabel = level => level ? 'Premium' : 'Basic';
export const asUSD = value => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(value);

export function estimatePremium(product, level, target) {
  const config = pricing[product.id];
  const limit = config.limits[level];
  const floor = config.floors[level];
  const months = config.months[level];
  if (!Number.isFinite(target) || target <= 0 || target > (product.id === 'health' ? 10 : 10_000_000)
    || (product.id === 'health' && !Number.isInteger(target))) return null;
  const cents = Math.round((floor + (product.plans[level][0] - floor) * target / limit) * 100);
  return { monthly:cents/100, total:cents*months/100, months };
}
