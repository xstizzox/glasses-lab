// The guide is drawn locally. Pose is a paced illustration, never a camera feed.
const ink = '#090f1a', lime = '#cdff66';
const defs = `<defs>
 <linearGradient id="shell" x2=".28" y2="1"><stop stop-color="#fff"/><stop offset=".68" stop-color="#deedff"/><stop offset="1" stop-color="#94a7dc"/></linearGradient>
 <linearGradient id="vest" x2=".16" y2="1"><stop stop-color="#efffac"/><stop offset=".7" stop-color="#c5fa55"/><stop offset="1" stop-color="#84ca2f"/></linearGradient>
 <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#2a3151"/><stop offset="1" stop-color="#070d1d"/></linearGradient>
 <linearGradient id="band" x2="1" y2=".6"><stop stop-color="#7468ed"/><stop offset=".6" stop-color="#c4bfff"/><stop offset="1" stop-color="#8675fe"/></linearGradient>
 </defs>`;

function star(x,y,r,color=lime) {
  return `<path transform="translate(${x} ${y}) scale(${r/10})" fill="${color}" d="M0 -12Q1 -2 10 0Q1 2 0 12Q-1 2 -10 0Q-1 -2 0 -12Z"/>`;
}
const arrows = `<g stroke="#c3b9ff" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
  <path d="M58 121Q11 105 27 81L37 70m-17 2 17-2 2 17M262 121Q309 105 293 81L283 70m17 2-17-2-2 17"/></g>`;

function coach(pose, wave=false, finish=false) {
  const turn = pose * 23;
  const eyes = finish ? '<path d="M-39 1q8-15 17 0m44 0q8-15 17 0" fill="none" stroke="#cdff66" stroke-width="7"/>'
    : '<g class="blink" fill="#cdff66"><rect x="-36" y="-13" width="13" height="27" rx="6.5"/><rect x="23" y="-13" width="13" height="27" rx="6.5"/></g>';
  return `<g stroke="${ink}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M78 187Q78 157 125 142L160 138 195 142Q242 157 242 187Q166 225 78 187Z" fill="url(#vest)"/>
    <path d="M122 146q38 44 76 0v-22h-76Z" fill="#606992"/>
    <path d="m111 150 14 46m84-46-14 46" stroke="#759e30" stroke-width="4"/>
    <path d="M152 183l7-9h7l-6 7h8l-13 12 3-10Z" fill="${ink}" stroke="none"/>
    <g transform="translate(${160+pose*4} 92) rotate(${pose*3})">
    <rect x="-97" y="-22" width="194" height="52" rx="17" fill="url(#band)"/>
    <rect x="-83" y="-73" width="166" height="137" rx="60" fill="url(#shell)"/>
    <path d="M-61 -38Q-48-62 -15-62H8" stroke="white" fill="none" stroke-width="6"/>
    <g transform="translate(${turn} 0) scale(${1-.19*Math.abs(pose)} 1)">
      <rect x="-74" y="-42" width="148" height="88" rx="39" fill="#8597bc" stroke="none"/>
      <rect x="-73" y="-38" width="146" height="86" rx="38" fill="url(#shade)"/>
      <path d="M-55-15Q-52-23-44-24" stroke="#6776a6" stroke-width="5" fill="none"/>
      ${eyes}
      <path d="M-9 13Q0 22 9 13" fill="none" stroke="#f4ffff" stroke-width="4.3"/>
    </g></g></g>
    ${wave ? `<g transform="translate(255 138) rotate(22) scale(.50) translate(-160 -99)">${glove(1,false)}</g>` : ''}`;
}

// Finger segments spread from their knuckles. The band view turns the glove
// around its long axis, while the paired view opens both relaxed hands.
function glove(open,band) {
  const width = band ? .48+.52*open : 1;
  let fingers='';
  for (const [i,len] of [68,83,74,55].entries()) {
    const x = 119+i*27, y=103+Math.abs(i-1)*4;
    const angle=(i-1.35)*(3+10*open);
    const tip = y - len*(band ? 1 : .53+.47*open);
    fingers += `<g transform="rotate(${angle} ${x} ${y})">
      <rect x="${x-13}" y="${tip}" width="26" height="${y-tip+17}" rx="13" fill="url(#shell)"/>
      <path d="M${x-7} ${tip+25}h14" stroke="#9eb0d5" stroke-width="3"/></g>`;
  }
  return `<g stroke="${ink}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M128 148H196L201 199Q162 212 123 199Z" fill="url(#shell)"/>
    <g transform="translate(${160-160*width} 0) scale(${width} 1)">
     ${fingers}
     <path d="M106 100Q159 92 213 99V124Q213 159 190 172H127Q106 155 106 124Z" fill="url(#shell)"/>
     <path d="M126 166Q106 157 97 139L${77-7*open} ${114-20*open}Q${70-7*open} ${100-20*open} ${84-7*open} ${94-20*open}Q${95-7*open} ${91-20*open} ${104-7*open} ${103-20*open}L124 117Q146 125 140 146" fill="url(#shell)"/>
     <path d="M152 121Q167 114 185 116" stroke="#879fc7" fill="none" stroke-width="4"/>
    </g>
    <rect x="116" y="167" width="91" height="29" rx="12" fill="url(#${band?'vest':'band'})"/>
    <rect x="${134+open*18}" y="174" width="24" height="13" rx="6" fill="${ink}" stroke="none"/>
    </g>`;
}

export function illustration(kind,pose=0) {
  let drawing;
  switch (kind) {
    case 'head':
      drawing = arrows + coach(pose); break;
    case 'hands':
      drawing = `<g transform="translate(-36 25) scale(.76)">${glove(pose,false)}</g>
       <g transform="translate(356 25) scale(-.76 .76)">${glove(pose,false)}</g>` + star(160,88,10); break;
    case 'wrist':
      drawing = glove(pose,true) + `<path d="M245 54Q301 100 238 146L240 121M238 146L264 147" fill="none" stroke="#beb5ff" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>` + star(67,50,12); break;
    default:
      drawing = `<ellipse cx="157" cy="111" rx="116" ry="99" transform="rotate(-25 157 111)" fill="#191834"/>
      <path d="M35 165C-29 135 261 -14 295 52C329 119 35 218 29 159" stroke="#8378f1" stroke-width="3" fill="none"/>
      ${star(48,64,15)}${star(264,36,13,'#b3aaff')}${star(23,110,7,'#fff')}${star(303,95,9)}${star(67,178,7,'#b3aaff')}
      <g transform="translate(-12 0)">${coach(.21,true,kind==='done')}</g>`;
  }
  return `<svg viewBox="0 0 320 214" aria-hidden="true">${defs}${drawing}</svg>`;
}
