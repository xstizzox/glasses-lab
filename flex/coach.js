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

// The mirror transform lives on a separate group from the moving arrow.
// Motion is decorative: the static frame has the same meaning.
const arrow = `
  <g class="glide">
    <g class="trails" stroke-width="15">
      <path d="M259 82h76"/><path d="M347 132h30"/><path d="M259 182h76"/>
    </g>
    <path d="M151 40 56 132l95 92M64 132h226" stroke-width="45"/>
  </g>`;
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
  const guide=root.querySelector('#guide'), title=root.querySelector('#cue');
  const status=root.querySelector('#signal'), hint=root.querySelector('#hint');
  root.classList.add('coaching');
  status.innerHTML='<strong></strong><span id="matches"></span>';
  const label=status.firstElementChild, matches=status.lastElementChild;
  let lastSymbol;
  return (cue,result,count)=>{
    const [symbol,action,message] = result ? instruction(kind,cue,result)
      : ['settle',head?'Face forward':'Thumb up','Finding centre'];
    const colour = result?.level || 'waiting';
    if (root.dataset.feedback !== colour) root.dataset.feedback = colour;
    if (lastSymbol !== symbol) {
      guide.dataset.symbol = symbol;
      guide.innerHTML = '<svg aria-hidden="true" viewBox="0 0 420 264" fill="none" stroke="white" stroke-linecap="round" stroke-linejoin="round">'+graphics[symbol]+'</svg>';
      lastSymbol=symbol;
    }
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
      if (matches.textContent && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        matches.animate?.([{transform:'scale(1)'},{transform:'scale(1.18)'},{transform:'scale(1)'}],340);
      }
      matches.textContent=count+'/2';
    }
  };
}
