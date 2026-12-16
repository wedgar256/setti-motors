/* Ssetti Motors — personalised greetings for signed-in customers */

const HELLO = {
  morning: 'Good morning',
  afternoon: 'Good afternoon',
  evening: 'Good evening',
  night: 'Hello',
};

const TIME_ICONS = {
  morning: 'sunrise',
  afternoon: 'sun',
  evening: 'sunset',
  night: 'moon',
};

const NEW_HEADLINES = [
  (h, n) => `${h}, ${n}! Good to see you — welcome to Ssetti Motors.`,
  (h, n) => `Welcome to Ssetti Motors, ${n}! ${h} — it's great to see you.`,
  (h, n) => `${h}, ${n}! Good to see you — your Ssetti Motors account is all set.`,
  (h, n) => `So glad you joined us, ${n}! ${h} and welcome to Ssetti Motors.`,
  (h, n) => `A warm welcome to you, ${n}! ${h} — good to see you at Ssetti Motors.`,
  (h, n) => `${h}, ${n}! Welcome to the Ssetti Motors family — it's great to see you here.`,
];

const LOGIN_HEADLINES = [
  (h, n) => `Great to have you back, ${n}!`,
  (h, n) => `${h}, ${n} — good to see you again!`,
  (h, n) => `Welcome back, ${n}! Good to see you again.`,
  (h, n) => `Look who's back — ${h.toLowerCase()}, ${n}! Good to see you again.`,
  (h, n) => `So glad you're here again, ${n}. ${h}!`,
  (h, n) => `Great to see you again, ${n}! ${h}.`,
  (h, n) => `It's great to see you again, ${n}! ${h}.`,
];

const RETURNING_HEADLINES = [
  (h, n) => `${h}, ${n} — great to have you back!`,
  (h, n) => `Good to see you again, ${n}! ${h}.`,
  (h, n) => `Welcome back to the showroom, ${n}. ${h}!`,
  (h, n) => `Great to have you back, ${n}! ${h}.`,
  (h, n) => `${h}, ${n}! Lovely to see you again.`,
  (h, n) => `Hey ${n}, good to see you again! ${h}.`,
  (h, n) => `${h}, ${n}! Great to see you back at Ssetti Motors.`,
];

const NEW_SUBLINES = [
  `Your account is ready — save the cars you love, build a cart and we'll hold them for you.`,
  `Welcome aboard! Tap ♥ on any car to save it, or add it to your cart to request a reservation.`,
  `You're all set. Browse the showroom, save your favourites and send us a reservation request in seconds.`,
  `Have a look around — your saved cars, cart and requests will stay here whenever you come back.`,
];

const RETURNING_SUBLINES = [
  `Your saved cars, cart and reservation requests are right where you left them.`,
  `Pick up where you left off — your wishlist and cart are waiting for you.`,
  `Good to see you again — take a look at what's new in the showroom.`,
  `Your next car is closer than you think — browse the latest arrivals.`,
];

const DAYPART_SUBLINES = {
  morning: `Fresh arrivals are in — start your morning with a look at the showroom.`,
  afternoon: `Ready for a test drive? Your next car is waiting in the showroom.`,
  evening: `Wind down with a look at our latest arrivals and price drops.`,
  night: `Browsing late? Your saved cars and cart are right here whenever you're ready.`,
};

/** First word of a customer's name, safe to put in a greeting. */
export function firstName(name) {
  const first = String(name || '').trim().split(/\s+/)[0];
  return first || 'there';
}

/** Bucket an hour (0-23) into morning / afternoon / evening / night. */
export function timeOfDay(hour) {
  const h = Number.isFinite(Number(hour)) ? Number(hour) : new Date().getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 22) return 'evening';
  return 'night';
}

/** 'new' = just created an account, 'login' = just signed in, 'returning' = already signed in. */
export function resolveGreetingKind(user, kind) {
  if (kind === 'new' || kind === 'login' || kind === 'returning') return kind;
  return Number(user?.loginCount) > 1 ? 'returning' : 'new';
}

function hashString(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Build a friendly, name-personalised greeting.
 * Picks a stable variant for the customer, greeting type, day and time of day
 * so re-renders stay consistent while the wording rotates over time.
 */
export function greetingFor(user, { kind, date = new Date(), favoritesCount = 0, cartCount = 0 } = {}) {
  const now = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const hour = now.getHours();
  const time = timeOfDay(hour);
  const hello = HELLO[time];
  const name = firstName(user?.name);
  const resolvedKind = resolveGreetingKind(user, kind);

  const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const seed = `${user?.id ?? 'guest'}:${resolvedKind}:${dayKey}:${time}`;

  const headlines =
    resolvedKind === 'new' ? NEW_HEADLINES : resolvedKind === 'login' ? LOGIN_HEADLINES : RETURNING_HEADLINES;
  const sublines =
    resolvedKind === 'new' ? NEW_SUBLINES : [...RETURNING_SUBLINES, DAYPART_SUBLINES[time]];

  const headline = headlines[hashString(seed) % headlines.length](hello, name);
  const subline = sublines[hashString(`${seed}:sub`) % sublines.length];

  const toast =
    resolvedKind === 'new'
      ? `${hello}, ${name}! Welcome to Ssetti Motors — good to see you.`
      : resolvedKind === 'login'
        ? headline
        : `${hello}, ${name}! Great to have you back.`;

  return {
    kind: resolvedKind,
    timeOfDay: time,
    hour,
    name,
    icon: TIME_ICONS[time],
    headline,
    subline,
    toast,
    favoritesCount: Number(favoritesCount) || 0,
    cartCount: Number(cartCount) || 0,
  };
}
