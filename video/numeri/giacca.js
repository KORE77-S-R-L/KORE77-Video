// Blazer di fronte, disegno nostro (dal secondo video, 26/12/2026), qui con la trama spigata della lana.
// giacca(c): blazer di fronte. c={b:base, s:scuro, l:chiaro, f:fodera, r:bordo, bo:bottoni}
let n=+(process.env.GJ||0);module.exports=(c,w=560)=>{const i='gj'+(++n);
const man='M44 33 C29 40 23 58 20 88 C17 118 14 146 13 173 Q24 180 37 175 C39 150 45 122 50 96 L50 62 Z';
const pan='M79 19 L44 33 C47 50 49 66 50 82 C53 104 52 128 47 150 C45 164 44 175 43 187 Q66 195 88 190 Q98 187 101 176 L101 122 Z';
const ris='M70 38 C66 45 63 52 62 57 L74 60 L64 67 C70 92 85 113 101 128 C97 98 88 62 79 19 Z';
const col='M79 19 C73 23 68 34 61 55 L74 58 C80 62 84 66 86 58 C84 44 82 30 79 19 Z';
const meta=(d)=>`<g ${d?'transform="translate(200 0) scale(-1 1)"':''}>
<path d="${man}" fill="url(#${i}m)" stroke="${c.r}" stroke-width=".9"/>
<g clip-path="url(#${i}cm)" opacity=".75"><g filter="url(#${i}b)" fill="none" stroke-linecap="round"><path d="M24 96 Q34 101 44 97 M22 108 Q30 116 42 109 M25 60 Q31 78 30 92" stroke="${c.s}" stroke-width="3"/><path d="M23 102 Q32 107 43 102 M34 52 Q28 70 26 86" stroke="${c.l}" stroke-width="2.4"/></g></g>
<path d="M14 163 Q25 169 38 165" fill="none" stroke="${c.s}" stroke-width=".7" opacity=".0"/>${[0,1,2].map(k=>`<circle cx="${33.6-k*.35}" cy="${158+k*5.2}" r="1.7" fill="${c.bo}" stroke="${c.s}" stroke-width=".4"/>`).join('')}
<path d="${pan}" fill="url(#${i}p)" stroke="${c.r}" stroke-width=".9" stroke-linejoin="round"/>
<g clip-path="url(#${i}cp)" opacity=".7"><g filter="url(#${i}b)" fill="none" stroke-linecap="round"><path d="M52 84 Q60 98 63 116 M97 131 Q82 138 66 134 M96 136 Q80 150 60 152 M56 168 Q54 178 55 188 M80 158 Q83 174 81 189" stroke="${c.s}" stroke-width="3.4"/><path d="M57 80 Q66 98 68 114 M95 141 Q84 154 70 160 M66 166 Q66 178 66 190" stroke="${c.l}" stroke-width="2.6"/></g></g>
<path d="M44 33 C48 48 50 66 50 84" fill="none" stroke="${c.s}" stroke-width="1.5"/><path d="M69 100 Q70 118 67 141" fill="none" stroke="${c.s}" stroke-width=".8" opacity=".7"/>
<path d="M53 144 L82 141 L83 150 Q68 154 53 153 Z" fill="${c.b}" stroke="${c.r}" stroke-width=".9"/><path d="M53 154.5 Q68 156 83 151.5" fill="none" stroke="${c.s}" stroke-width="2" opacity=".6"/><path d="M53 144 L82 141" stroke="${c.s}" stroke-width="1.6"/>
${d?`<path d="M52 82 L69 78 L69.6 83 L52.6 87 Z" fill="${c.b}" stroke="${c.r}" stroke-width=".8"/>`:''}
<path d="${ris}" transform="translate(-1.6 2.4)" fill="${c.s}" opacity=".55" filter="url(#${i}b)"/>
<path d="${ris}" fill="url(#${i}r)" stroke="${c.r}" stroke-width="1" stroke-linejoin="round"/>
<path d="M67 69 C73 92 86 110 97 122.5" fill="none" stroke="${c.l}" stroke-width=".6" stroke-dasharray="1.6 1.2" opacity=".8"/>
<path d="${col}" fill="${c.b}" stroke="${c.r}" stroke-width="1" stroke-linejoin="round"/></g>`;
const bot=y=>`<ellipse cx="101.2" cy="${y+1.2}" rx="4" ry="3.8" fill="${c.s}" opacity=".6"/><circle cx="100" cy="${y}" r="3.7" fill="${c.bo}" stroke="${c.s}" stroke-width=".6"/><circle cx="100" cy="${y}" r="2.5" fill="none" stroke="${c.s}" stroke-width=".4" opacity=".6"/>${[[-.9,-.9],[.9,-.9],[-.9,.9],[.9,.9]].map(([x,z])=>`<circle cx="${100+x}" cy="${y+z}" r=".5" fill="${c.s}"/>`).join('')}`;
return `<svg width="${w}" height="${w}" viewBox="0 0 200 200"><defs><clipPath id="${i}cm"><path d="${man}"/></clipPath><clipPath id="${i}cp"><path d="${pan}"/></clipPath><filter id="${i}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.7"/></filter>
<linearGradient id="${i}m" x1="0" x2="1"><stop offset="0" stop-color="${c.s}"/><stop offset=".35" stop-color="${c.l}"/><stop offset=".65" stop-color="${c.b}"/><stop offset="1" stop-color="${c.s}"/></linearGradient>
<linearGradient id="${i}p" x1="0" x2="1"><stop offset="0" stop-color="${c.s}"/><stop offset=".3" stop-color="${c.b}"/><stop offset=".55" stop-color="${c.l}"/><stop offset="1" stop-color="${c.b}"/></linearGradient>
<pattern id="${i}t" width="5" height="2.2" patternUnits="userSpaceOnUse"><path d="M0 2.2 L2.5 0 M2.5 0 L5 2.2 M0 0 L0 0 M-1 .88 L1 -.88 M4 -.88 L6 .88" stroke="${c.l}" stroke-width=".5" fill="none" opacity=".75"/><path d="M0 1.1 L1.25 0 M1.25 2.2 L2.5 1.1 L3.75 2.2 M3.75 0 L5 1.1" stroke="${c.s}" stroke-width=".45" fill="none" opacity=".7"/></pattern><filter id="${i}g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.6 0 0 0 -.72"/><feComposite in2="SourceGraphic" operator="in"/></filter><linearGradient id="${i}r" x1="0" y1="0" x2="1" y2=".6"><stop offset="0" stop-color="${c.l}"/><stop offset="1" stop-color="${c.b}"/></linearGradient></defs>
<path d="M79 19 Q100 13 121 19 L103 126 H97 Z" fill="${c.f}"/><path d="M79 19 Q100 28 121 19 Q100 12 79 19 Z" fill="${c.b}" stroke="${c.r}" stroke-width=".8"/><rect x="93" y="28" width="14" height="6" rx="1" fill="#F2E3BC"/>
${meta(0)}${meta(1)}<g opacity=".85">${[0,1].map(d=>`<g ${d?`transform="translate(200 0) scale(-1 1)"`:``}>${[man,pan].map(p=>`<path d="${p}" fill="url(#${i}t)"/><path d="${p}" filter="url(#${i}g)" opacity=".34"/>`).join(``)}</g>`).join(``)}</g><path d="M101 176 L101 122" stroke="${c.s}" stroke-width="1"/>${bot(130)}${bot(151)}</svg>`};
module.exports.blu={b:'#2B4272',s:'#1B2B52',l:'#4A66A0',f:'#101A33',r:'#122042',bo:'#C9A962'};
