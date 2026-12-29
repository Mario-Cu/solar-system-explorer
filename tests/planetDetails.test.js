import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PLANET_TOPICS,
  formatTopicHint,
  getPlanetIntro,
  matchPlanetTopic,
} from '../js/planetDetails.js';

const BODIES = [
  'Sol', 'Mercurio', 'Venus', 'Tierra', 'Marte', 'Júpiter', 'Saturno', 'Urano', 'Neptuno',
];

test('every body has an introduction and four topics', () => {
  assert.deepEqual(Object.keys(PLANET_TOPICS), BODIES);
  for (const name of BODIES) {
    assert.match(getPlanetIntro(name), new RegExp(name));
    assert.equal(PLANET_TOPICS[name].length, 4);
  }
});

test('saying what a card suggests opens that card', () => {
  for (const name of BODIES) {
    for (const topic of PLANET_TOPICS[name]) {
      const phrase = formatTopicHint(topic).replace('Di: Explorador, ', '');
      assert.equal(matchPlanetTopic(phrase, name)?.id, topic.id, `${name}: ${phrase}`);
    }
  }
});

test('general commands are not taken for a topic', () => {
  const commands = [
    'información de este planeta', 'para la simulación', 'reducir tiempo', 'acelerar tiempo',
    'reanudar', 'mostrar órbitas', 'resetear zoom', 'mostrar ayuda',
  ];
  for (const name of BODIES) {
    for (const phrase of commands) {
      assert.equal(matchPlanetTopic(phrase, name), null, `${name}: ${phrase}`);
    }
  }
});

test('an unknown body has no topics', () => {
  assert.equal(matchPlanetTopic('tamaño', 'Plutón'), null);
});
