const $ = (id) => document.getElementById(id);
const node = (tag, text, cls) => {
  const x = document.createElement(tag);
  if (text) x.textContent = text;
  if (cls) x.className = cls;
  return x;
};
function link(label, target, cls = 'button') {
  const x = node('a', label, cls);
  x.href = '#' + target;
  return x;
}
function button(label, fn) {
  const x = node('button', label, 'button');
  x.type = 'button'; x.addEventListener('click', fn);
  return x;
}
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg'), use = document.createElementNS(ns,'use');
  svg.setAttribute('aria-hidden','true'); use.setAttribute('href','#i-' + name); svg.append(use);
  return svg;
}
let state, busy = false, previousRoute = '';
let feedbackTimer;
function feedback(message, error = false) {
  clearTimeout(feedbackTimer);
  const el = $('feedback');
  el.textContent = message;
  el.dataset.error = String(error);
  el.hidden = !message;
  if (message) feedbackTimer = setTimeout(() => {el.hidden = true;}, error ? 8500 : 4000);
}
async function request(path, body) {
  const res = await fetch(path, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const val = await res.json();
  if (!res.ok) throw new Error(val.error || 'That action could not be completed.');
  return val;
}
function activate(target) {
  if (location.hash === '#' + target) showRoute();
  else location.hash = target;
}
async function action(path, body, message, target) {
  if (busy) return;
  busy = true;
  try {
    state = await request(path, body);
    render();
    if (target) activate(target);
    feedback(message);
  } catch (e) {
    feedback(e.message, true);
    if (path === '/api/session') $('persona').value = state?.actor?.id || '';
  } finally { busy = false; }
}
const format = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const date = (x) => format.format(new Date(x + 'T00:00:00Z'));
const windows = (x) => date(x.start) + ' – ' + date(x.end);
const getRoom = (id) => state.rooms.find((room) => room.id === id);
const getMember = (id) => state.members.find((member) => member.id === id);
function roomRules(room) {
  const frag = document.createDocumentFragment(), ul = node('ul', '', 'rule-list');
  for (const r of room?.rules || []) ul.append(node('li', r));
  frag.append(node('h2','House rules'),ul);
  return frag;
}
function roomArt(room, big = false) {
  const img = node('img','','room-art' + (big ? ' big' : ''));
  // An original illustration, not a photograph of a Cohabs property.
  img.src = '/art/brussels-room.svg';
  img.alt = room?.city === 'Brussels' ? 'Illustration of a fictional Brussels bedroom' : 'Illustration of a fictional shared-home bedroom';
  img.width = 800; img.height = 450; return img;
}
function row(label, to) {
  const a = link('', to, 'row-link');
  a.append(node('span', label), icon('right'));
  return a;
}
function path() {
  const raw = location.hash.slice(1) || 'community';
  const [route, id] = raw.split('/');
  return {route,id};
}
const directories = {clubs:'Clubs',events:'Events',people:'People',houses:'Houses'};
const core = new Set(['community','travel','room','trips','offer','credits','feed','house','messages','you']);
function showRoute() {
  const {route,id} = path();
  const view = Object.hasOwn(directories,route) ? 'directory' : core.has(route) ? route : 'community';
  for (const section of document.querySelectorAll('[data-screen]')) section.hidden = section.dataset.screen !== view;
  const tab = ['feed','house','messages','you'].includes(view) ? view : 'community';
  for (const a of document.querySelectorAll('[data-tab]')) {
    if (a.dataset.tab === tab) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  if (state && view === 'room') renderDetail(id);
  if (state && view === 'directory') renderDirectory(route);
  const routeKey = route + '/' + (id || '');
  if (previousRoute && previousRoute !== routeKey) {
    window.scrollTo(0,0);
    const heading = document.querySelector('[data-screen="' + view + '"] h1');
    heading.tabIndex = -1; heading.focus({preventScroll:true});
  }
  previousRoute = routeKey;
}

function renderDetail(id) {
  const container = $('room-detail');
  container.replaceChildren();
  const offer = state.listings.find((l) => l.id === id);
  if (!offer) {container.append(node('p','This room offer is no longer available.','empty'));return;}
  const room = getRoom(offer.roomId), actor = state.actor;
  const box = node('article','','card');
  box.append(roomArt(room,true), node('p',room?.city || '','meta'),
    node('h2',room?.name || 'Room'),node('p',room?.description || '','muted'),
    node('p',windows(offer),'meta'),node('p','Looking to visit ' + offer.destination,'meta'),roomRules(room));
  const requested = state.swaps.some((s) => s.listingId === offer.id);
  if (offer.mode === 'credits') box.append(link('See Travel Credits preview','credits','button subtle'));
  else if (requested) box.append(link('View swap','trips'));
  else if (actor?.id === offer.memberId) box.append(node('p','Your room offer','meta'));
  else if (offer.status === 'booked') box.append(node('p','This offer has been booked.','meta'));
  else if (actor?.city === offer.destination) {
    box.append(button('Request reciprocal swap',() =>
      action('/api/swaps',{listingId:offer.id},'Swap requested. Both members still need to accept.','trips')));
  } else box.append(node('p','This swap needs a room in ' + offer.destination + '.','meta'));
  container.append(box);
}
function renderDirectory(route) {
  $('directory-title').textContent = directories[route];
  const box = $('directory'); box.replaceChildren();
  if (route === 'houses') {
    for (const room of state.rooms) box.append(node('p',room.city + ' · ' + room.name,'panel'));
  } else if (route === 'people') {
    for (const person of state.members) box.append(node('p',person.name + ' · ' + person.city,'panel'));
  } else box.append(node('p','No ' + directories[route].toLowerCase() + ' in the Travel prototype.','empty'));
}

function render() {
  const {actor,members,listings,swaps,credits} = state;
  const persona = $('persona');
  persona.replaceChildren(new Option('Choose a persona',''));
  for (const m of members) persona.add(new Option(m.name + ' · ' + m.city,m.id));
  persona.value = actor?.id || ''; persona.options[0].disabled = true;
  $('who').textContent = actor ? actor.name + ' · ' + actor.city : 'Demo member';
  $('reset').hidden = !state.canReset;
  $('publish').disabled = !actor;
  const myRoom = getRoom(actor?.roomId);
  $('room-owner').textContent = myRoom ? myRoom.name + ' · ' + myRoom.city : 'Choose a demo persona first.';
  const destination = $('offer-form').elements.destination, prior = destination.value;
  destination.replaceChildren(...members.filter((m) => m.city !== actor?.city).map((m) => new Option(m.city)));
  if ([...destination.options].some(o => o.value === prior)) destination.value = prior;
  const home = $('my-house'); home.replaceChildren();
  if (myRoom) {
    const card = node('article','','card');
    card.append(roomArt(myRoom,true),node('h2',myRoom.name),node('p',myRoom.city,'muted'),roomRules(myRoom));
    home.append(card);
  }
  const ls = $('listings'); ls.replaceChildren();
  if (!listings.length) ls.append(node('p','No room offers yet.','empty'));
  for (const offer of [...listings].sort((a,b) => Number(a.status==='booked') - Number(b.status==='booked'))) {
    const room = getRoom(offer.roomId), heading = node('div','','line');
    const card = link('','room/' + offer.id,'room-card card');
    heading.append(node('h3',room?.name || 'Room','room-title'), node('span',offer.status==='booked' ? 'Booked' : offer.mode==='credits' ? 'Credits preview' : 'Available','status-tag ' + (offer.status==='booked'?'booked':'available')));
    card.append(roomArt(room),node('p',room?.city || '','meta'),heading,node('p',windows(offer),'meta'));
    ls.append(card);
  }
  const area = $('swaps'), inbox = $('inbox'); area.replaceChildren(); inbox.replaceChildren();
  if (!swaps.length) {
    area.append(node('p','No swaps for this persona.','empty'));
    inbox.append(node('p','No swap updates.','empty'));
  }
  for (const swap of swaps) {
    const offer = listings.find((l) => l.id === swap.listingId);
    const host = getMember(swap.hostId), guest = getMember(swap.proposerId);
    const other = actor?.id===host?.id ? guest : host;
    const label = (host?.city || '') + ' ⇄ ' + (guest?.city || '');
    const confirmed = swap.status === 'confirmed', card = node('article','','card'), top=node('div','','line');
    top.append(node('h2',label),node('span',confirmed?'Confirmed':'Pending','status-tag ' + (confirmed?'confirmed':'')));
    card.append(top);
    if (offer) card.append(node('p',windows(offer),'meta'));
    card.append(node('p','Accepted: ' + swap.acceptedBy.length + ' / 2','meta'));
    if (!confirmed) {
      card.append(roomRules(getRoom(other?.roomId)));
      if (!swap.acceptedBy.includes(actor?.id)) {
        const labelEl = node('label','','agree'), check=document.createElement('input');
        check.type='checkbox'; labelEl.append(check,document.createTextNode('I agree to the destination house rules.'));
        const accept=button('Accept swap',() => action('/api/swaps/'+swap.id+'/accept',{acknowledgeRules:true},'Acceptance saved.'));
        accept.disabled=true; check.addEventListener('change',() => accept.disabled=!check.checked);
        card.append(labelEl,accept);
      } else card.append(node('p','Waiting for the other member.','muted'));
    }
    if (swap.checkIn) {
      const arrival=node('section','','checkin');
      arrival.append(node('strong',swap.checkIn.label),node('p',swap.checkIn.instructions));
      if (swap.checkedInBy.includes(actor?.id)) arrival.append(node('p','Mock check-in recorded.'));
      else arrival.append(button('Record mock check-in',() => action('/api/swaps/'+swap.id+'/check-in',{},'Mock check-in recorded.')));
      card.append(arrival);
    }
    area.append(card);
    inbox.append(row((confirmed ? 'Swap confirmed: ' : 'Swap pending: ') + label,'trips'));
  }
  $('credits').replaceChildren(...credits.examples.map(({city,delta}) => {
    const line=node('div','','credit-row');
    line.append(node('span',city),node('strong',(delta>0?'+':'−')+Math.abs(delta)+' nights'));
    return line;
  }));
  showRoute();
}
$('persona').addEventListener('change',(e) => {
  if(e.target.value) action('/api/session',{memberId:e.target.value},'Demo persona switched.');
});
$('offer-form').addEventListener('submit',(e) => {
  e.preventDefault();
  action('/api/listings',Object.fromEntries(new FormData(e.target)),'Availability posted.','travel');
});
$('reset').addEventListener('click',() => action('/api/reset',{},'Demo reset.','community'));
document.querySelector('.skip').addEventListener('click',(e) => {
  e.preventDefault(); const main=$('content-start');main.tabIndex=-1;main.focus();
});
window.addEventListener('hashchange',showRoute);
showRoute();
try {
  state=await request('/api/state');
  if(!state.actor) state=await request('/api/session',{memberId:'brussels'});
  render();
} catch (e) {feedback(e.message,true);}
