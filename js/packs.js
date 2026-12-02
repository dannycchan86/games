// ── Starter packs: one-tap sample content so the first game is 10 seconds away ──
export const PACKS = [
  {
    id: 'spanish-animals', emoji: '🐶', label: 'Spanish Animals',
    title: 'Spanish Animals 🐶',
    content: `Dog = Perro
Cat = Gato
Horse = Caballo
Bird = Pájaro
Fish = Pez
Rabbit = Conejo
Cow = Vaca
Lion = León`,
    pool: `Elephant = Elefante
Bear = Oso
Duck = Pato
Pig = Cerdo
Sheep = Oveja
Monkey = Mono
Wolf = Lobo
Turtle = Tortuga
Mouse = Ratón
Frog = Rana`,
  },
  {
    id: 'planets', emoji: '🪐', label: 'The Planets',
    title: 'Our Solar System 🪐',
    content: `Mercury = Closest planet to the Sun
Venus = Hottest planet
Earth = Our home planet
Mars = The red planet
Jupiter = Largest planet
Saturn = Planet with big rings
Uranus = Planet that spins sideways
Neptune = Windiest planet`,
  },
  {
    id: 'times-7', emoji: '✖️', label: '7 Times Table',
    title: '7 Times Table ✖️',
    content: `7 × 2 = 14
7 × 3 = 21
7 × 4 = 28
7 × 5 = 35
7 × 6 = 42
7 × 7 = 49
7 × 8 = 56
7 × 9 = 63`,
  },
  {
    id: 'sight-words', emoji: '📖', label: 'Sight Words',
    title: 'Sight Words 📖',
    content: `because
friend
thought
through
enough
people
again
always`,
    pool: `different
important
together
children
question
sentence
mountain
beautiful
remember
tomorrow`,
  },
  {
    id: 'states-matter', emoji: '🧊', label: 'States of Matter',
    title: 'States of Matter 🧊',
    content: `Solid = Keeps its shape, like ice
Liquid = Takes the shape of its container, like water
Gas = Spreads out to fill space, like steam
Melting = Solid turning into liquid
Freezing = Liquid turning into solid
Evaporation = Liquid turning into gas
Condensation = Gas turning into liquid`,
    pool: `Sublimation = Solid turning straight into gas
Deposition = Gas turning straight into solid
Boiling = Fast evaporation with bubbles
Plasma = Super-hot gas with charged particles
Mixture = Two or more things stirred together
Dissolving = A solid disappearing into a liquid`,
  },
];

// Ready-made prompt teachers can paste into ChatGPT / Claude / Gemini.
export function buildAIPrompt(topicHint) {
  const topic = topicHint?.trim() || '[YOUR TOPIC, e.g. "4th grade fractions"]';
  return `Create a vocabulary/review list for a classroom activity about: ${topic}

Rules:
- Exactly 10 items
- One item per line, in the format: Question = Answer
- Keep each side under 6 words so it fits on game cards
- Age-appropriate for elementary school
- No numbering, no extra text before or after the list`;
}
