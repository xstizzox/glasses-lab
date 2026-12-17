// The arc shows the requested range. Only the marker moves with the wearer.
// Draw the scale once per cue. Update existing elements on sensor frames.
const clamp = (x,limit) => Math.max(-1,Math.min(x/limit,1));
const ANGLE = 58;
const angle = fraction => ANGLE * fraction * Math.PI / 180;
const x = fraction => 270 + 285 * Math.sin(angle(fraction));
const y = fraction => 320 - 285 * Math.cos(angle(fraction));

export function mountGauge(host,kind,target) {
  const {bands, span, level, warn, tiltSpan} = target;
  const head = kind === 'head';
  const ticks = head ? 18 : 16;
  const marks = Array.from({length:ticks+1},(_,i)=>{
    const offset = (2*i/ticks-1)*ANGLE;
    const major = i % (head ? 3 : 2) === 0;
    return '<path transform="rotate('+offset+' 270 320)" d="M270 19v-'+(major?12:6)+'" stroke-width="'+(major?3.5:2)+'"/>';
  }).join('');
  const arcs = bands.map(b=>{
    const a = b.min/span + .009, z = b.max/span - .009;
    return '<path class="'+b.level+'" stroke-width="'+(b.level==='green'?23:14)+'" d="M'+x(a)+' '+y(a)+'A285 285 0 0 1 '+x(z)+' '+y(z)+'"/>';
  }).join('');
  host.innerHTML = `
    <svg class="dial" viewBox="0 0 540 212" role="img">
      <g fill="none" stroke="#a9b5ce" stroke-linecap="round">${marks}</g>
      <g fill="none" stroke="currentColor">${arcs}</g>
      <g id="needle">
        <path d="M270 12V59" stroke="black" stroke-width="14" stroke-linecap="round"/>
        <path d="M270 12V59" stroke="white" stroke-width="7" stroke-linecap="round"/>
        <circle cx="270" cy="35" r="15" stroke="#000" stroke-width="4" fill="white"/>
        <circle cx="270" cy="35" r="7" fill="#121726"/>
      </g>
      <g fill="#c1cada" font-size="26" text-anchor="middle" font-weight="700">
        <text x="35" y="207">${head?'L':'−'}</text><text x="505" y="207">${head?'R':'+'}</text>
      </g>
      <text id="angle" x="270" y="145" fill="white" font-size="89" text-anchor="middle" font-weight="750" letter-spacing="-3"></text>
      <text id="direction" x="270" y="190" font-size="29" text-anchor="middle" fill="currentColor" font-weight="750" letter-spacing="2"></text>
    </svg>
    <div class="incline">
      <span>${head?'Tilt':'Swing'}</span><strong id="incline-value"></strong>
      <div class="scale" aria-hidden="true">
        <i class="green" style="flex:${level}"></i><i class="yellow" style="flex:${warn-level}"></i><i class="red" style="flex:${tiltSpan-warn}"></i>
        <b id="incline-pin"></b>
      </div>
      <span class="limit">≤ ${level}°</span>
    </div>`;
  const needle=host.querySelector('#needle'), number=host.querySelector('#angle');
  const direction=host.querySelector('#direction'), incline=host.querySelector('#incline-value');
  const pin=host.querySelector('#incline-pin');
  let lastAngle,lastTilt;
  return result=>{
    const {degrees,turn,tilt,lean} = result;
    if (degrees !== lastAngle) {
      needle.setAttribute('transform','rotate(' + ANGLE*clamp(degrees,span) + ' 270 320)');
      number.textContent = Math.abs(degrees)+'°';
      direction.textContent = !degrees ? 'CENTRE' : head ? (degrees < 0 ? 'LEFT' : 'RIGHT')
        : (degrees < 0 ? '− ROLL' : '+ ROLL');
      number.ownerSVGElement.setAttribute('aria-label',number.textContent+' '+direction.textContent);
      direction.setAttribute('class',turn);
      lastAngle = degrees;
    }
    if (tilt !== lastTilt) {
      incline.textContent = tilt+'°';
      incline.className = lean;
      pin.style.left = 100*clamp(tilt,tiltSpan)+'%';
      lastTilt = tilt;
    }
  };
}
