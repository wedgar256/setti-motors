import test from 'node:test';
import assert from 'node:assert/strict';
import { firstName, greetingFor, resolveGreetingKind, timeOfDay } from '../public/js/greeting.js';

const at = (hour, day = 16) => new Date(2026, 11, day, hour, 15, 0);
const USER_NEW = { id: 7, name: 'Setti Nakato', loginCount: 1 };
const USER_RETURNING = { id: 7, name: 'Setti Nakato', loginCount: 3 };

test('firstName and timeOfDay helpers', () => {
  assert.equal(firstName('  Setti Nakato '), 'Setti');
  assert.equal(firstName('Setti'), 'Setti');
  assert.equal(firstName('   '), 'there');
  assert.equal(firstName(null), 'there');

  assert.equal(timeOfDay(5), 'morning');
  assert.equal(timeOfDay(11), 'morning');
  assert.equal(timeOfDay(12), 'afternoon');
  assert.equal(timeOfDay(16), 'afternoon');
  assert.equal(timeOfDay(17), 'evening');
  assert.equal(timeOfDay(21), 'evening');
  assert.equal(timeOfDay(22), 'night');
  assert.equal(timeOfDay(3), 'night');
});

test('new accounts get a warm, name-personalised welcome', () => {
  const seen = new Set();
  for (let day = 1; day <= 20; day += 1) {
    const greeting = greetingFor(USER_NEW, { kind: 'new', date: at(15, day) });
    assert.equal(greeting.kind, 'new');
    assert.equal(greeting.timeOfDay, 'afternoon');
    assert.match(greeting.headline, /Setti/);
    assert.match(greeting.headline, /Good afternoon|Welcome|welcome/);
    assert.match(greeting.headline, /see you|joined us|welcome/i);
    assert.doesNotMatch(greeting.headline, /again|back/i);
    assert.ok(greeting.subline.length > 10);
    assert.equal(greeting.icon, 'sun');
    assert.match(greeting.toast, /Setti/);
    seen.add(greeting.headline);
  }
  assert.ok(seen.size >= 3, `expected several welcome variants, got ${seen.size}`);
});

test('fresh logins say welcome back / good to see you again with the name', () => {
  const hours = [8, 14, 19, 23];
  const all = [];
  for (const hour of hours) {
    for (let day = 1; day <= 12; day += 1) {
      const greeting = greetingFor(USER_RETURNING, { kind: 'login', date: at(hour, day) });
      assert.equal(greeting.kind, 'login');
      assert.match(greeting.headline, /Setti/);
      assert.match(greeting.headline, /back|again|Good to see you|glad you're here|Great to see you/i);
      assert.ok(greeting.subline.length > 10);
      all.push(greeting);
    }
  }
  const headlines = new Set(all.map((g) => g.headline));
  assert.ok(headlines.size >= 4, `expected several login variants, got ${headlines.size}`);
  assert.ok(all.some((g) => /Good morning/.test(g.headline)), 'expected a morning greeting');
  assert.ok(all.some((g) => /Good afternoon/.test(g.headline)), 'expected an afternoon greeting');
  assert.ok(all.some((g) => /Good evening/.test(g.headline)), 'expected an evening greeting');
  assert.ok(all.some((g) => /Great to have you back, Setti!/.test(g.headline)));
  assert.ok(all.some((g) => /good to see you again/i.test(g.headline)));
});

test('already signed-in returning customers are welcomed back by time of day', () => {
  const seen = new Set();
  for (const hour of [7, 13, 20, 1]) {
    for (let day = 1; day <= 12; day += 1) {
      const greeting = greetingFor(USER_RETURNING, { date: at(hour, day) });
      assert.equal(greeting.kind, 'returning');
      assert.match(greeting.headline, /Setti/);
      assert.match(greeting.headline, /back|again|Great to see you/i);
      seen.add(greeting.headline);
    }
  }
  assert.ok(seen.size >= 4, `expected several returning variants, got ${seen.size}`);
  const morning = greetingFor(USER_RETURNING, { date: at(8) });
  assert.match(morning.headline, /Good morning|back|again/i);
  assert.equal(morning.icon, 'sunrise');
  const night = greetingFor(USER_RETURNING, { date: at(23) });
  assert.equal(night.timeOfDay, 'night');
  assert.equal(night.icon, 'moon');
  assert.match(night.headline, /Setti/);
});

test('greeting kind falls back to the account login history and carries counts', () => {
  assert.equal(resolveGreetingKind(USER_NEW), 'new');
  assert.equal(resolveGreetingKind(USER_RETURNING), 'returning');
  assert.equal(resolveGreetingKind(USER_RETURNING, 'login'), 'login');

  const greeting = greetingFor(USER_RETURNING, { kind: 'login', date: at(14), favoritesCount: 2, cartCount: 1 });
  assert.equal(greeting.favoritesCount, 2);
  assert.equal(greeting.cartCount, 1);

  // stable within the same day/hour, rotates across days
  const first = greetingFor(USER_RETURNING, { kind: 'login', date: at(14, 1) });
  const again = greetingFor(USER_RETURNING, { kind: 'login', date: at(14, 1) });
  assert.equal(first.headline, again.headline);
});
