const $ = (id) => document.getElementById(id);
const node = (tag, text, cls) => {
  const x = document.createElement(tag);
  if (text) x.textContent = text;
  if (cls) x.className = cls;
  return x;
};
const button = (label, action) => {
  const x = node('button', label);
  x.type = 'button';
  x.addEventListener('click', action);
  return x;
};
let state;
let busy = false;

function feedback(message, error = false) {
  $('feedback').textContent = message;
  $('feedback').dataset.error = String(error);
}
async function request(path, body) {
  const res = await fetch(path, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const val = await res.json();
  if (!res.ok) throw new Error(val.error || 'The demo could not complete that step.');
  return val;
}
async function action(path, body, message, focusTarget) {
  if (busy) return;
  busy = true;
  try {
    state = await request(path, body);
    render();
    feedback(message);
    if (focusTarget) {
      const target = $(focusTarget);
      target.tabIndex = -1;
      target.focus();
    }
  } catch (e) {
    feedback(e.message, true);
    if (path === '/api/session') $('persona').value = state?.actor?.id || '';
  } finally { busy = false; }
}
const dateFmt = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const formatDate = (s) => dateFmt.format(new Date(s + 'T00:00:00Z'));

function roomRules(room) {
  const fragment = document.createDocumentFragment();
  fragment.append(node('p', 'House rules', 'mini'));
  const ul = node('ul', '', 'rule-list');
  for (const rule of room?.rules || []) ul.append(node('li', rule));
  fragment.append(ul);
  return fragment;
}
function render() {
  const { actor, members, rooms, listings, swaps, credits } = state;
  const persona = $('persona');
  persona.replaceChildren(new Option('Choose a persona', ''));
  for (const member of members) {
    persona.add(new Option(member.name + ' · ' + member.city, member.id));
  }
  persona.value = actor?.id || '';
  persona.options[0].disabled = true;
  $('who').textContent = actor ? 'Viewing as ' + actor.name + ' · ' + actor.city : 'Choose a persona to begin';
  $('reset').hidden = !state.canReset;
  $('publish').disabled = !actor;
  const form = $('offer-form');
  const currentRoom = rooms.find((r) => r.id === actor?.roomId);
  $('room-owner').textContent = currentRoom ? 'Offering: ' + currentRoom.name : 'Choose a demo persona to list your room.';
  const destination = form.elements.destination;
  const prior = destination.value;
  destination.replaceChildren(...members.filter((m) => m.city !== actor?.city).map((m) => new Option(m.city)));
  if ([...destination.options].some((o) => o.value === prior)) destination.value = prior;

  const offerContainer = $('listings');
  offerContainer.replaceChildren();
  if (!listings.length) offerContainer.append(node('p', 'No open rooms in the demo yet.', 'empty'));
  for (const offer of [...listings].sort((a, b) => Number(a.status === 'booked') - Number(b.status === 'booked'))) {
    const room = rooms.find((r) => r.id === offer.roomId);
    const card = node('article', '', 'card');
    const top = node('div', '', 'cardtop');
    top.append(node('h3', room?.name || 'Demo room'), node('span', offer.status === 'open' ? 'Available' : 'Booked', 'pill'));
    if (room?.id === 'room-brussels') {
      const art = node('img', '', 'room-art');
      art.src = '/art/brussels-room.svg';
      art.alt = 'Generated illustration of a fictional Brussels bedroom';
      art.width = 800; art.height = 450;
      card.append(art);
    }
    card.append(top, node('p', room?.description || '', 'muted'),
      node('p', formatDate(offer.start) + ' to ' + formatDate(offer.end), 'mini'),
      node('p', 'Destination: ' + offer.destination, 'mini'), roomRules(room));
    const requested = swaps.some((swap) => swap.listingId === offer.id);
    if (offer.mode === 'credits') card.append(node('p', 'Travel Credits preview only.', 'mini'));
    else if (requested) card.append(node('a', 'View this in Your swaps', 'text-link'));
    else if (actor?.id === offer.memberId) card.append(node('p', 'Your listing', 'mini'));
    else if (actor?.city === offer.destination && offer.status === 'open') {
      card.append(button('Request reciprocal swap', () =>
        action('/api/swaps', { listingId: offer.id }, 'Swap requested. Each member still needs to accept.', 'trip-title')));
    } else if (actor && offer.status === 'open') {
      card.append(node('p', 'This direct swap needs a room in ' + offer.destination + '.', 'mini'));
    }
    const tripLink = card.querySelector('.text-link');
    if (tripLink) tripLink.href = '#trips';
    offerContainer.append(card);
  }

  const swapContainer = $('swaps');
  swapContainer.replaceChildren();
  if (!swaps.length) {
    swapContainer.append(node('p', actor ? 'No swaps for this persona.' : 'Select a demo persona to view swaps.', 'empty'));
  }
  for (const swap of swaps) {
    const offer = listings.find((l) => l.id === swap.listingId);
    const host = members.find((m) => m.id === swap.hostId);
    const guest = members.find((m) => m.id === swap.proposerId);
    const partner = actor?.id === host?.id ? guest : host;
    const destinationRoom = rooms.find((room) => room.id === partner?.roomId);
    const card = node('article', '', 'card');
    const top = node('div', '', 'cardtop');
    top.append(node('h3', (host?.city || '') + ' ⇄ ' + (guest?.city || '')),
      node('span', swap.status === 'confirmed' ? 'Confirmed' : 'Pending', 'pill'));
    card.append(top);
    if (offer) card.append(node('p', formatDate(offer.start) + ' to ' + formatDate(offer.end), 'mini'));
    card.append(node('p', 'Accepted: ' + swap.acceptedBy.length + ' / 2', 'mini'));
    if (swap.status === 'pending') {
      card.append(roomRules(destinationRoom));
      if (!swap.acceptedBy.includes(actor?.id)) {
        const label = node('label', '', 'form-row');
        const check = document.createElement('input');
        check.type = 'checkbox';
        label.append(check, document.createTextNode('I agree to the destination house rules.'));
        const accept = button('Accept and confirm', () => action('/api/swaps/' + swap.id + '/accept',
          { acknowledgeRules: true }, 'Acceptance saved. Check the current swap status.', 'trip-title'));
        accept.disabled = true;
        check.addEventListener('change', () => { accept.disabled = !check.checked; });
        card.append(label, accept);
      } else {
        card.append(node('p', 'You accepted. Waiting for the other member.', 'muted'));
      }
    }
    if (swap.checkIn) {
      const arrival = node('section', '', 'checkin');
      arrival.append(node('strong', swap.checkIn.label), node('p', swap.checkIn.instructions, 'mini'));
      if (swap.checkedInBy.includes(actor?.id)) arrival.append(node('p', 'Mock check-in recorded.', 'mini'));
      else arrival.append(button('Record mock check-in', () =>
        action('/api/swaps/' + swap.id + '/check-in', {}, 'Mock check-in recorded. No external action.', 'trip-title')));
      card.append(arrival);
    }
    swapContainer.append(card);
  }

  $('credits').replaceChildren(...credits.examples.map(({ city, delta }) => {
    const row = node('div');
    row.append(node('span', city), node('span', (delta > 0 ? '+' : '−') + Math.abs(delta) + ' nights'));
    return row;
  }));
}

$('persona').addEventListener('change', (e) => {
  if (e.target.value) action('/api/session', { memberId: e.target.value }, 'Demo persona switched.');
});
$('offer-form').addEventListener('submit', (e) => {
  e.preventDefault();
  action('/api/listings', Object.fromEntries(new FormData(e.target)), 'Availability posted.', 'offer-title');
});
$('reset').addEventListener('click', () => action('/api/reset', {}, 'Demo reset to the seeded Brussels offer.', 'offer-title'));
try {
  state = await request('/api/state');
  if (!state.actor) state = await request('/api/session', { memberId: 'brussels' });
  render();
} catch (e) { feedback(e.message, true); }
