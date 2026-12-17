// The arrow always means "move this way". Never mirror it to show where
// the wearer is facing. An unsigned tilt cannot tell us which ear is lower.
export function instruction(kind,cue,state) {
  const {degrees,turn,lean,level,wrongSide,tooFar} = state;
  const head = kind === 'head';
  if (level === 'green') {
    if (cue.target) return ['check','Hold here','On target'];
    if (cue.i) return ['check','Centred',head?'Head turns':'Wrist rolls'];
    return ['check',head?'Face forward':'Thumb up','Ready'];
  }
  if (turn !== 'red' && lean !== 'green') {
    return ['level',head?'Level your head':'Steady your arm',head?'Head tilted':'Arm moving'];
  }
  if (!head) {
    return tooFar
      ? ['unroll','Roll back',cue.target?'Too far':'Back to centre']
      : ['roll','Roll either way','Wrist rolls'];
  }
  const returning = !cue.target || (tooFar && !wrongSide);
  const direction = returning ? -Math.sign(degrees) : cue.target;
  const side = direction < 0 ? 'left' : 'right';
  const status = wrongSide ? (cue.target?'Wrong way':'Past centre')
    : !cue.target ? 'Back to centre' : tooFar ? 'Too far' : 'Head turns';
  return [side,(returning?'Ease ':'Turn ')+side,status];
}

// Thirty pre-rendered Blender poses around the shaft. Play them forwards
// and backwards on the existing 40 ms coach clock. Mirroring is independent
// of rotation so the point stays facing the requested direction throughout.
let sheet;
function preloadArrow() {
  // File previews already have the full sheet embedded in their stylesheet.
  if (sheet || location.protocol === 'file:') return;
  sheet = new Image();
  sheet.src = 'arrow.webp';
}
function poseAt(ms) {
  const phase = (Math.floor(ms/40) + 7) % 58;
  const frame = phase <= 29 ? phase : 58-phase;
  return (frame%5)*25+'% '+Math.floor(frame/5)*20+'%';
}

// Use a simple pointed silhouette if the image is still loading or offline.
const arrow = '<path d="M151 40 56 132l95 92M64 132h256" stroke-width="45"/>';
const graphics = {
  left: arrow,
  right: '<g transform="translate(420 0) scale(-1 1)">'+arrow+'</g>',
  check: `<g class="confirm">
    <circle class="wave" cx="210" cy="132" r="95" opacity=".22" stroke-width="9"/>
    <circle cx="210" cy="132" r="96" fill="white" fill-opacity=".09" stroke-width="12"/>
    <path class="tick" pathLength="1" d="M164 131l32 32 63-66" stroke-width="26"/>
  </g>`,
  level: `<path opacity=".6" stroke-width="13" d="M32 132h40m276 0h40"/>
    <g class="balance">
      <rect x="102" y="92" width="216" height="80" rx="40" stroke-width="15"/>
      <circle cx="210" cy="132" r="20" fill="white" stroke="none"/>
    </g>`,
  roll: `<g class="roll">
    <path d="M101 164a109 109 0 0 1 218 0M53 119l48 48 48-48m122 0 48 48 48-48" stroke-width="25"/>
    <path d="M210 164v53" stroke-width="32"/>
  </g>`,
  unroll: `<g class="roll">
    <path d="M98 169a112 112 0 0 1 81-108m143 108a112 112 0 0 0-81-108" stroke-width="22"/>
    <path d="M129 37l52 24-24 51m134-75-52 24 24 51" stroke-width="22"/>
    <path d="M210 164v53" stroke-width="32"/>
  </g>`,
  settle: `<circle class="wave" cx="210" cy="132" r="98" stroke-width="6" opacity=".35"/>
    <circle cx="210" cy="132" r="69" stroke-width="10"/>
    <circle class="breathe" cx="210" cy="132" r="24" fill="white" stroke="none"/>`,
};

export function mountCoach(root,kind) {
  const head = kind === 'head';
  if (head) preloadArrow();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const guide=root.querySelector('#guide'), title=root.querySelector('#cue');
  const status=root.querySelector('#signal'), hint=root.querySelector('#hint');
  root.classList.add('coaching');
  status.innerHTML='<strong></strong><span id="matches"></span>';
  const label=status.firstElementChild, matches=status.lastElementChild;
  let lastSymbol, sprite, started;
  return (cue,result,count,now)=>{
    const [symbol,action,message] = result ? instruction(kind,cue,result)
      : ['settle',head?'Face forward':'Thumb up','Finding centre'];
    const colour = result?.level || 'waiting';
    if (root.dataset.feedback !== colour) root.dataset.feedback = colour;
    const showArrow = (symbol==='left' || symbol==='right') && (!sheet || sheet.naturalWidth>0);
    if (lastSymbol !== symbol || showArrow !== Boolean(sprite)) {
      guide.dataset.symbol = symbol;
      if (showArrow) {
        guide.innerHTML = '<div class="turn-arrow" aria-hidden="true"></div>';
        sprite=guide.firstElementChild;
        started=now;
      } else {
        sprite=null;
        guide.innerHTML = '<svg aria-hidden="true" viewBox="0 0 420 264" fill="none" stroke="white" stroke-linecap="round" stroke-linejoin="round">'+graphics[symbol]+'</svg>';
      }
      lastSymbol=symbol;
    }
    if (sprite) sprite.style.backgroundPosition=poseAt(reduced.matches ? 0 : now-started);
    let detail = head ? 'Hold still for a moment' : 'Hold your forearm level';
    if (result) {
      const {degrees,tilt}=result;
      const side = head ? (!degrees?' turn':' '+(degrees<0?'left':'right')) : ' roll';
      detail = Math.abs(degrees)+'°'+side+'  ·  '+tilt+'° '+(head?'tilt':'swing');
    }
    if (title.textContent!==action) title.textContent=action;
    if (label.textContent!==message) label.textContent=message;
    if (hint.textContent!==detail) hint.textContent=detail;
    if (matches.textContent!==count+'/2') {
      if (matches.textContent && !reduced.matches) {
        matches.animate?.([{transform:'scale(1)'},{transform:'scale(1.18)'},{transform:'scale(1)'}],340);
      }
      matches.textContent=count+'/2';
    }
  };
}
