/**
 * planetDetails.js — Rich per-planet facts and voice topic matching
 */

import { hasWord, normalizeText } from './text.js';

export const PLANET_TOPICS = {
  Sol: [
    {
      id: 'size',
      icon: '📏',
      label: 'Tamaño',
      phrases: ['tamano', 'grande', 'diametro', 'masa'],
      speech:
        'El Sol tiene un diámetro de casi un millón cuatrocientos mil kilómetros. ' +
        'Cabrían más de cien Tierras en fila a lo largo de su disco.',
    },
    {
      id: 'composition',
      icon: '⚗️',
      label: 'Composición',
      phrases: ['composicion', 'elementos', 'de que esta', 'gases', 'hidrogeno'],
      speech:
        'Es una bola de plasma al setenta y tres por ciento hidrógeno y veinticinco por ciento helio. ' +
        'En su núcleo la fusión nuclear convierte hidrógeno en helio cada segundo.',
    },
    {
      id: 'temperature',
      icon: '🌡️',
      label: 'Temperatura',
      phrases: ['temperatura', 'calor', 'frio', 'nucleo', 'corona'],
      speech:
        'La superficie visible ronda los cinco mil quinientos grados Celsius, pero la corona exterior ' +
        'supera el millón de grados, un misterio que aún estudiamos.',
    },
    {
      id: 'curiosity',
      icon: '✨',
      label: 'Curiosidad',
      phrases: ['curiosidad', 'curioso', 'dato', 'sabias', 'interesante'],
      speech:
        'La luz del Sol tarda unos ocho minutos en llegar a la Tierra. Sin su energía constante, ' +
        'el sistema solar sería un espacio oscuro y helado.',
    },
  ],
  Mercurio: [
    {
      id: 'size',
      icon: '📏',
      label: 'Tamaño',
      phrases: ['tamano', 'grande', 'pequeno', 'diametro'],
      speech:
        'Mercurio es apenas un poco más grande que la Luna: unos cuatro mil novecientos ' +
        'kilómetros de diámetro. Dentro de la Tierra cabrían casi dieciocho Mercurios.',
    },
    {
      id: 'composition',
      icon: '⚗️',
      label: 'Composición',
      phrases: ['composicion', 'elementos', 'de que esta', 'materiales', 'nucleo'],
      speech:
        'Su núcleo metálico, sobre todo de hierro, llega hasta el ochenta y cinco por ciento del ' +
        'radio del planeta. Encima solo hay una capa delgada de roca, rica en silicatos.',
    },
    {
      id: 'surface',
      icon: '🌡️',
      label: 'Superficie',
      phrases: ['superficie', 'temperatura', 'calor', 'frio', 'clima'],
      speech:
        'De día alcanza cuatrocientos treinta grados y de noche baja a menos ciento ' +
        'ochenta. Es el contraste térmico más extremo del sistema solar.',
    },
    {
      id: 'curiosity',
      icon: '✨',
      label: 'Curiosidad',
      phrases: ['curiosidad', 'curioso', 'dato', 'sabias', 'interesante'],
      speech:
        'Un día en Mercurio dura ciento setenta y seis días terrestres, pero su año ' +
        'completo son solo ochenta y ocho. ¡Un año más corto que un día!',
    },
  ],
  Venus: [
    {
      id: 'atmosphere',
      icon: '☁️',
      label: 'Atmósfera',
      phrases: ['atmosfera', 'aire', 'nubes', 'gases', 'presion'],
      speech:
        'La atmósfera es noventa y seis por ciento dióxido de carbono y presión noventa ' +
        'veces mayor que la terrestre. El efecto invernadero la convierte en un horno.',
    },
    {
      id: 'size',
      icon: '📏',
      label: 'Tamaño',
      phrases: ['tamano', 'grande', 'diametro', 'volumen'],
      speech:
        'Venus tiene un diámetro de doce mil ciento cuatro kilómetros, casi idéntico al de ' +
        'la Tierra. Se le llama el planeta gemelo por su tamaño.',
    },
    {
      id: 'composition',
      icon: '⚗️',
      label: 'Composición',
      phrases: ['composicion', 'elementos', 'de que esta', 'materiales'],
      speech:
        'Bajo las nubes de ácido sulfúrico hay una corteza de basalto volcánico. Se cree que su ' +
        'interior es parecido al de la Tierra, con un manto rocoso y un núcleo de hierro.',
    },
    {
      id: 'curiosity',
      icon: '✨',
      label: 'Curiosidad',
      phrases: ['curiosidad', 'curioso', 'dato', 'sabias', 'interesante'],
      speech:
        'En Venus el Sol sale por el oeste y se pone por el este: rota al revés que la ' +
        'mayoría de planetas. Un día venusiano dura más que su año.',
    },
  ],
  Tierra: [
    {
      id: 'life',
      icon: '🌱',
      label: 'Vida',
      phrases: ['vida', 'biosfera', 'organismos', 'habitabilidad', 'agua'],
      speech:
        'Es el único planeta conocido con vida. El setenta y uno por ciento de su superficie ' +
        'está cubierto por océanos líquidos, clave para la biosfera.',
    },
    {
      id: 'composition',
      icon: '⚗️',
      label: 'Composición',
      phrases: ['composicion', 'elementos', 'de que esta', 'materiales', 'nucleo'],
      speech:
        'Tiene un núcleo de hierro-níquel, un manto de silicatos y una corteza rica en ' +
        'oxígeno, silicio y aluminio. El campo magnético protege la atmósfera del viento solar.',
    },
    {
      id: 'moon',
      icon: '🌙',
      label: 'La Luna',
      phrases: ['luna', 'satelite', 'mareas'],
      speech:
        'La Luna es el quinto satélite más grande del sistema solar. Estabiliza el eje de ' +
        'rotación terrestre y provoca las mareas oceánicas.',
    },
    {
      id: 'curiosity',
      icon: '✨',
      label: 'Curiosidad',
      phrases: ['curiosidad', 'curioso', 'dato', 'sabias', 'interesante'],
      speech:
        'La Tierra no es una esfera perfecta: está achatada en los polos. Su diámetro en el ' +
        'ecuador es unos cuarenta y tres kilómetros mayor que de polo a polo.',
    },
  ],
  Marte: [
    {
      id: 'exploration',
      icon: '🚀',
      label: 'Exploración',
      phrases: ['exploracion', 'misiones', 'rovers', 'nasa', 'viajes'],
      speech:
        'Cuenta con docenas de misiones: desde los Mariner hasta Perseverance. El rover ' +
        'Curiosity lleva más de una década analizando rocas en el cráter Gale.',
    },
    {
      id: 'composition',
      icon: '⚗️',
      label: 'Composición',
      phrases: ['composicion', 'elementos', 'de que esta', 'materiales', 'roca'],
      speech:
        'Su superficie es óxido de hierro que le da el color rojo. Bajo ella hay basalto, ' +
        'sílice y hielo de agua y dióxido de carbono en los polos.',
    },
    {
      id: 'size',
      icon: '📏',
      label: 'Tamaño',
      phrases: ['tamano', 'grande', 'diametro', 'volumen'],
      speech:
        'Marte tiene un diámetro de seis mil setecientos setenta y nueve kilómetros, ' +
        'aproximadamente la mitad de la Tierra. Su gravedad es algo más de un tercio de la nuestra.',
    },
    {
      id: 'curiosity',
      icon: '✨',
      label: 'Curiosidad',
      phrases: ['curiosidad', 'curioso', 'dato', 'sabias', 'interesante'],
      speech:
        'Marte alberga el volcán más grande del sistema solar: Olympus Mons, de veintiún ' +
        'kilómetros de altura, casi dos veces y media el Everest.',
    },
  ],
  Júpiter: [
    {
      id: 'size',
      icon: '📏',
      label: 'Tamaño',
      phrases: ['tamano', 'grande', 'diametro', 'masa'],
      speech:
        'Júpiter tiene un diámetro de ciento cuarenta mil kilómetros. Cabrían más de mil ' +
        'Tierras dentro y su masa supera la de todos los demás planetas juntos.',
    },
    {
      id: 'composition',
      icon: '⚗️',
      label: 'Composición',
      phrases: ['composicion', 'elementos', 'de que esta', 'gases', 'hidrogeno'],
      speech:
        'Es un gigante gaseoso: principalmente hidrógeno y helio, como el Sol. No tiene ' +
        'superficie sólida; la presión convierte el hidrógeno en metal en el interior.',
    },
    {
      id: 'moons',
      icon: '🛰️',
      label: 'Lunas',
      phrases: ['lunas', 'satelites', 'europa', 'io', 'ganimedes'],
      speech:
        'Tiene unas cien lunas conocidas. Galileo descubrió las cuatro mayores: Ío, Europa, ' +
        'Ganímedes y Calisto. Ganímedes es más grande que el planeta Mercurio.',
    },
    {
      id: 'curiosity',
      icon: '✨',
      label: 'Curiosidad',
      phrases: ['curiosidad', 'curioso', 'dato', 'sabias', 'interesante'],
      speech:
        'La Gran Mancha Roja es una tormenta que dura al menos ciento noventa años. ' +
        'Se está encogiendo, pero todavía es más ancha que la Tierra.',
    },
  ],
  Saturno: [
    {
      id: 'rings',
      icon: '💫',
      label: 'Anillos',
      phrases: ['anillos', 'anillo', 'discos', 'particulas'],
      speech:
        'Los anillos son miles de millones de partículas de hielo y roca, desde polvo ' +
        'hasta bloques del tamaño de una casa. Miden unos doscientos ochenta mil kilómetros de lado a lado.',
    },
    {
      id: 'composition',
      icon: '⚗️',
      label: 'Composición',
      phrases: ['composicion', 'elementos', 'de que esta', 'gases', 'helio'],
      speech:
        'Como Júpiter, está hecho sobre todo de hidrógeno y helio. Su densidad media es ' +
        'menor que la del agua: teóricamente flotaría en una piscina gigante.',
    },
    {
      id: 'moons',
      icon: '🛰️',
      label: 'Lunas',
      phrases: ['lunas', 'satelites', 'titan', 'encelado'],
      speech:
        'Saturno tiene más de doscientas setenta lunas. Titán posee atmósfera densa y lagos ' +
        'de metano líquido; Encélado expulsa géiseres de agua desde su polo sur.',
    },
    {
      id: 'curiosity',
      icon: '✨',
      label: 'Curiosidad',
      phrases: ['curiosidad', 'curioso', 'dato', 'sabias', 'interesante'],
      speech:
        'Los anillos son tan delgados que de lado casi desaparecen. Galileo los vio con ' +
        'su telescopio pero pensó que eran dos lunas a los lados del planeta.',
    },
  ],
  Urano: [
    {
      id: 'rotation',
      icon: '🔄',
      label: 'Rotación',
      phrases: ['rotacion', 'gira', 'inclinacion', 'eje', 'de lado'],
      speech:
        'Urano gira de lado: su eje está inclinado noventa y ocho grados. Cada ' +
        'polo pasa unos cuarenta y dos años seguidos de luz y otros tantos de oscuridad.',
    },
    {
      id: 'composition',
      icon: '⚗️',
      label: 'Composición',
      phrases: ['composicion', 'elementos', 'de que esta', 'hielo', 'metano'],
      speech:
        'Es un gigante de hielo: agua, amoníaco y metano comprimidos sobre un núcleo ' +
        'rocoso. El metano absorbe el rojo y le da su tono verde azulado.',
    },
    {
      id: 'size',
      icon: '📏',
      label: 'Tamaño',
      phrases: ['tamano', 'grande', 'diametro', 'volumen'],
      speech:
        'Con cincuenta mil setecientos veinticuatro kilómetros de diámetro, Urano es cuatro ' +
        'veces más ancho que la Tierra y catorce veces más masivo.',
    },
    {
      id: 'curiosity',
      icon: '✨',
      label: 'Curiosidad',
      phrases: ['curiosidad', 'curioso', 'dato', 'sabias', 'interesante'],
      speech:
        'Fue el primer planeta descubierto con telescopio, en mil setecientos ochenta y uno. ' +
        'También tiene anillos oscuros, aunque mucho menos visibles que los de Saturno.',
    },
  ],
  Neptuno: [
    {
      id: 'winds',
      icon: '💨',
      label: 'Vientos',
      phrases: ['vientos', 'viento', 'tormentas', 'clima', 'atmosfera'],
      speech:
        'Neptuno alberga los vientos más violentos del sistema solar: más de dos mil ' +
        'kilómetros por hora, más rápido que el sonido en el aire de la Tierra.',
    },
    {
      id: 'composition',
      icon: '⚗️',
      label: 'Composición',
      phrases: ['composicion', 'elementos', 'de que esta', 'hielo', 'gases'],
      speech:
        'Gigante de hielo con hidrógeno, helio y mucho agua, amoníaco y metano. La presión ' +
        'interior genera calor interno pese a estar tan lejos del Sol.',
    },
    {
      id: 'moons',
      icon: '🛰️',
      label: 'Lunas',
      phrases: ['lunas', 'satelites', 'triton'],
      speech:
        'Tritón, su luna más grande, orbita en sentido contrario al giro del planeta. ' +
        'Probablemente es un objeto capturado del cinturón de Kuiper con géiseres de nitrógeno.',
    },
    {
      id: 'curiosity',
      icon: '✨',
      label: 'Curiosidad',
      phrases: ['curiosidad', 'curioso', 'dato', 'sabias', 'interesante'],
      speech:
        'Neptuno fue predicho matemáticamente antes de ser observado: Urbain Le Verrier ' +
        'calculó su posición por las perturbaciones en la órbita de Urano.',
    },
  ],
};

export function getPlanetIntro(name) {
  const topics = PLANET_TOPICS[name];
  if (!topics) return `No hay información disponible para ${name}.`;
  const intros = {
    Sol:
      'El Sol no es un planeta, sino una estrella: el corazón del sistema solar. ' +
      'Aunque no orbita como los demás, puedes explorar sus datos igual que el resto.',
    Mercurio: 'Mercurio es el planeta más cercano al Sol y el más pequeño del sistema solar.',
    Venus: 'Venus es el planeta más caliente, con una atmósfera densa de dióxido de carbono.',
    Tierra: 'La Tierra es el único planeta del sistema solar con vida confirmada.',
    Marte: 'Marte, el planeta rojo, es el principal objetivo de futuras misiones tripuladas.',
    Júpiter: 'Júpiter es el mayor planeta del sistema solar y tiene unas cien lunas conocidas.',
    Saturno: 'Saturno es famoso por su espectacular sistema de anillos de hielo y roca.',
    Urano: 'Urano es un gigante de hielo que rota de lado, con anillos y casi treinta lunas.',
    Neptuno: 'Neptuno es el planeta más lejano, azul intenso y con vientos supersónicos.',
  };
  return intros[name] || `Información sobre ${name}.`;
}

export function getPlanetTopics(name) {
  return PLANET_TOPICS[name] || [];
}

export function formatTopicHint(topic) {
  const phrase = topic.label === 'La Luna' ? 'luna' : topic.label.toLowerCase();
  return `Di: Explorador, ${phrase}`;
}

export function getPlanetTopicSpeech(planetName, topicId) {
  const topics = PLANET_TOPICS[planetName];
  const topic = topics?.find((t) => t.id === topicId);
  return topic?.speech || null;
}

export function matchPlanetTopic(transcript, planetName) {
  const topics = PLANET_TOPICS[planetName];
  if (!topics) return null;

  const normalized = normalizeText(transcript);
  if (!normalized) return null;

  let best = null;
  let bestScore = 0;

  for (const topic of topics) {
    let score = 0;
    for (const phrase of topic.phrases) {
      if (hasWord(normalized, phrase)) {
        score += phrase.length > 4 ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = topic;
    }
  }

  return bestScore >= 2 ? best : null;
}
