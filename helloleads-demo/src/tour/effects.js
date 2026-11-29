export const effectNames = ['none', 'sparkles', 'stars', 'rings'];
export const effectPaths = {
  sparkles: 'M12 1 15 9 23 12 15 15 12 23 9 15 1 12 9 9Z',
  stars: 'm12 2 3.1 6.3 7 .9-5 4.9 1.2 6.9-6.3-3.3-6.3 3.3 1.2-6.9-5-4.9 7-.9Z',
};
export function renderTargetEffect(effect) {
  if (!effectNames.includes(effect) || effect === 'none') return '';
  const shape = effect === 'rings' ? '<circle cx="12" cy="12" r="8"/>' : `<path d="${effectPaths[effect]}"/>`;
  return `<span class="target-effect" data-effect="${effect}" aria-hidden="true">${[0, 1, 2].map(i => `<svg class="effect-${i}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">${shape}</svg>`).join('')}</span>`;
}
export const effectCss = `
.target-effect{position:absolute;inset:0;color:var(--highlight,#00816c);pointer-events:none}
.target-effect svg{position:absolute;width:16px;height:16px;opacity:.7;animation:tour-accent-drift 3.8s ease-in-out infinite}
.target-effect .effect-0{right:-14px;top:-16px}.target-effect .effect-1{left:-15px;top:55%;width:11px;height:11px;animation-delay:-1.2s}.target-effect .effect-2{right:25%;bottom:-16px;width:12px;height:12px;animation-delay:-2.4s}
@keyframes tour-accent-drift{0%,100%{opacity:.35;transform:translateY(1px) scale(.9) rotate(-4deg)}50%{opacity:.85;transform:translateY(-2px) scale(1) rotate(5deg)}}
@media(prefers-reduced-motion:reduce){.target-effect svg{animation:none!important;transform:none;opacity:.7}}
`;
