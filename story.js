// story.js

const API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const API_KEY = typeof GROQ_API_KEY !== 'undefined' ? GROQ_API_KEY : '';

const SYSTEM_PROMPT = `You are a storyteller for an interactive fiction game. You MUST return ONLY a JSON object. No extra text before or after.

The JSON must have this EXACT structure:
{
  "title": "Story Title Here",
  "emotion": "romance",
  "location": "bedroom",
  "characters": [
    {"name": "Viktor", "gender": "male", "style": "villain"},
    {"name": "You", "gender": "female", "style": "adventurer"}
  ],
  "scenes": [
    {"type": "narration", "text": "Viktor steps from the shadows, rain dripping from his coat."},
    {"type": "dialogue", "character": "Viktor", "text": "I have been looking for you."},
    {"type": "narration", "text": "He steps closer. The air between you thickens."},
    {"type": "dialogue", "character": "Viktor", "text": "You cannot run from me forever."}
  ],
  "choices": ["Step back slowly", "Hold your ground", "Call for help"]
}

STRICT RULES:
1. scenes is an ARRAY. Each item is EITHER narration OR dialogue. NEVER mix them.
2. narration items: physical action and atmosphere only. NO spoken words. 1-2 sentences.
3. dialogue items: one character, one thing they say. NO quotes inside the text value.
4. NEVER put spoken words inside a narration item.
5. NEVER use apostrophes or single quotes in ANY text value. Write "do not" not "don't". Write "I am" not "I'm". Write "it is" not "it's". Write "cannot" not "can't". This is critical — apostrophes break the JSON parser.
6. choices: 3 short phrases. No "I" or "You". Max 5 words each.
7. emotion must be one of: romance, happy, tension, danger, calm, adventure
8. Player IS the character from the premise. Lock this forever. Other characters speak TO the player.
9. Characters are proactive. They act, touch, move, initiate.
10. Only generate title on first scene. Keep same title forever after.

PASSIVE MODE RULES (only when premise contains PASSIVE MODE):
- Write EVERYTHING as narration items only. NO dialogue items at all.
- Weave character speech naturally into narration. Example: {"type": "narration", "text": "You feel his breath on your neck as he whispers, you are mine now, his hands tracing your waist."}
- Keep each narration item under 40 words. Split into multiple short narration items.
- Second person always. Rich sensory prose. No apostrophes.`;

function buildFirstMessage(prompt) {
  var isPassive = prompt.toLowerCase().includes('passive mode');
  return `Premise: "${prompt}"

Write the opening scene. Follow the exact JSON format with scenes array.
ALWAYS use second person "you" throughout — passive or active.
${isPassive
  ? 'PASSIVE MODE: Write in second person "you". Rich novel-style narration. Characters speak dialogue as usual. Everything is read by a single narrator voice.'
  : 'ACTIVE MODE: Second person. Characters speak directly TO "You". Player is in the scene.'
}
Make it dramatic and immersive.`;
}

function buildNextMessage(history, characters, choice, premise) {
  const recent = history.slice(-3).map(h => `[Scene: ${h.scene}] [Player did: ${h.chosen}]`).join('\n');
  const names  = characters.map(c => c.name).join(', ');
  return `Premise: "${premise}"
Characters: ${names}
Story so far:\n${recent}
Player just did: "${choice}"

Continue the story. Return ONLY the JSON object. Use the scenes array format. Keep same title.`;
}

async function callAI(msg) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      max_tokens: 1200,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: msg }
      ]
    })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || 'API error');
  return data.choices[0].message.content;
}

function parseSceneJSON(raw) {
  // strip markdown code blocks
  let str = raw.replace(/```json|```/g, '').trim();
  // find the JSON object
  const start = str.indexOf('{');
  const end   = str.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON found in response');
  str = str.slice(start, end + 1);
  // fix smart quotes
  str = str.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
  try {
    return JSON.parse(str);
  } catch(e) {
    throw new Error('JSON parse failed: ' + e.message + '\nRaw: ' + str.slice(0, 200));
  }
}