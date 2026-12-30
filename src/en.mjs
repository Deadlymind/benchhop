const metres = n => Math.ceil(n-1e-6).toLocaleString('en')+' m';
const point = p => p.lat.toFixed(5)+', '+p.lon.toFixed(5);
export const en = {
  title:'BenchHop · Round walks with rest stops',
  tagline:'Round walks with rest stops',
  skip:'Skip to walk settings',
  print:'Print walk', printPlan:'Print proposal', printMap:'Print map',
  parks:'Example parks', saved:'Saved places', local:'Local map',
  monceau:'Parc Monceau, Paris', stadtpark:'Stadtpark, Vienna', oosterpark:'Oosterpark, Amsterdam',
  place:'Choose a map', location:'Use my location', shortLocation:'Near me', other:'Enter coordinates',
  coordinates:'Choose another place', lat:'Latitude', lon:'Longitude', go:'Load map',
  cancel:'Cancel', dismiss:'Dismiss', privacy:'Privacy & map data', forget:'Clear saved places', cleared:'Saved places cleared.',
  undo:'Undo clear', resetFailed:'Could not clear saved places. Try again.',
  restored:'Your places and settings are back.', restoreFailed:'Could not restore saved places. Try Undo again.',
  settingFailed:'This browser could not save your settings. You can still plan a walk here.',
  clearedHint:'Undo is available on this page until you leave or reload.',
  still:'An example loop through Parc Monceau in Paris. Turn on JavaScript to plan your walk.',
  noStorage:'This browser could not save the map. You can still use it now.',
  privacyText:'Your walks are planned here in your browser. Using your location or loading coordinates sends a map box around a rounded point and your IP address to ovp.dresel.systems. If needed, overpass.private.coffee receives the same request. No location goes to either service when you open an example or tap a loaded map.',
  privacyLocal:'Your last start and settings and up to four nearby maps stay on this device until cleared. Clearing removes saved places and returns you to Paris. Undo keeps a temporary copy in this tab until you reload or leave.',
  privacyBrief:'Loads nearby paths and benches from Overpass. Only a rounded area is requested.',
  how:'How to use BenchHop',
  howText:'Pick a map or use your location. Tap a path to start there. Choose your longest stretch and your ideal walk length. The map updates as you go. Only loops within 20% of that length are shown. At most a quarter of the walk covers the same ground twice.',
  caution:'Benches may be missing or unusable. Check paths and access before setting off.',
  keys:'Drag to pan. On a keyboard, use the arrow keys to move the crosshair and Enter to set the start. Use + and − to zoom.',
  map:'Walk map. Tap to set your start.',
  tap:'Tap a path to move the start',
  fit:'Show the whole walk', zoomIn:'Zoom in', zoomOut:'Zoom out', north:'N',
  start:'Start', finish:'Back at start', newSeat:'New bench',
  mapCredit:'© OpenStreetMap contributors', license:'ODbL',
  settings:'Plan a walk', limit:'Rest after at most', wish:'Walk length',
  results:'Your walk', alternative:'Another walk', stops:'Rest stops',
  distance:'Distance', count:'Benches', peak:'Longest stretch',
  path:'Walk', seats:'Rest stop', allSeats:'Mapped bench',
  routeList:'Your route', mapData:'Map data', github:'GitHub', tools:'More free tools',
  search:'Finding a walk…', loading:'Opening the map…', locating:'Finding your location…',
  busy:'The map services are busy or unavailable. Try again or choose an example park.',
  empty:'No paths came back for this area. Try another place.',
  offline:'You’re offline. Choose an example or a saved place.',
  denied:'Location is off. Tap a path on the map or enter coordinates instead.',
  invalid:'Enter latitude from −85 to 85 and longitude from −179.9 to 179.9.',
  failed:'Couldn’t plan this walk. Try another start or example.',
  noPaths:'No connected walking paths found in this map. Try somewhere else.',
  loadFailed:'This map couldn’t open. Try another example.',
  none:'No matching walk found',
  noMatch:'Try a different start, a shorter walk or a longer stretch. A single extra bench didn’t solve it in this search.',
  proposal:'One more bench could help',
  reason:'There’s no bench on the map here. The dashed walk needs a new one at the +. Don’t rely on this route yet.',
  letter:'Request for the town hall', copy:'Copy request', copied:'Copied', copyFail:'Select the text to copy it.',
  noStops:'This whole walk fits within your rest limit.',
  snapshot:'Saved map', missing:'Page not found', back:'Open BenchHop',
  near:p=>'Near '+point(p), bench:n=>'Bench '+n,
  fromPath:d=>'The walk starts on a path '+metres(d)+' from your point. Getting there is extra.',
  startAt:p=>'Start and finish at '+point(p),
  letterText:(p,limit,total)=>'Dear parks team,\n\nCould you check whether a bench is needed near '+point(p)+'? There’s no bench on the map here. A seat at this spot could make a '+metres(Math.round(total))+' round walk possible for someone who needs to rest every '+metres(limit)+' or less. Please check access and the actual spacing on site.\n\nThank you.',
  point,metres
};

export function translate() {
  document.title=en.title;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent=en[el.dataset.t];
  for (const el of document.querySelectorAll('[data-label]')) {
    el.setAttribute('aria-label',en[el.dataset.label]);
    if (el.tagName==='BUTTON') el.title=en[el.dataset.label];
  }
}
