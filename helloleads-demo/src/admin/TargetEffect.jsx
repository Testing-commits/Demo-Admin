import React from 'react';
import { effectNames, effectPaths } from '../tour/effects.js';
export default function TargetEffect({ effect }) {
  if (!effectNames.includes(effect) || effect === 'none') return null;
  return <span className="target-effect" data-effect={effect} aria-hidden="true">{[0, 1, 2].map(i => <svg key={i} className={`effect-${i}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">{effect === 'rings' ? <circle cx="12" cy="12" r="8"/> : <path d={effectPaths[effect]}/>}</svg>)}</span>;
}
