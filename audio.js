// audio.js — Web Speech API TTS (free, no library needed)

const StoryAudio = (() => {
  const synth   = window.speechSynthesis;
  let voices    = [];
  let muted     = false;
  let speaking  = false;

  // ── Load voices (async in some browsers) ──────────────────────────────
  function loadVoices() {
    voices = synth.getVoices();
    if (voices.length === 0) {
      // Chrome loads voices async
      synth.addEventListener('voiceschanged', () => {
        voices = synth.getVoices();
      }, { once: true });
    }
  }
  loadVoices();

  // ── Pick best voice for gender ─────────────────────────────────────────
  function getVoice(gender) {
    if (voices.length === 0) voices = synth.getVoices();

    const lang = 'en';

    // Keywords that hint at gender in voice names
    const maleHints   = ['male','david','james','mark','daniel','alex','fred','ralph','thomas','george','evan'];
    const femaleHints = ['female','samantha','victoria','karen','moira','fiona','tessa','veena','zira','susan','lisa'];

    const hints = gender === 'female' ? femaleHints : maleHints;

    // Try to find a matching English voice
    let match = voices.find(v =>
      v.lang.startsWith(lang) &&
      hints.some(h => v.name.toLowerCase().includes(h))
    );

    // Fallback: any English voice
    if (!match) match = voices.find(v => v.lang.startsWith(lang));

    // Last resort: first available
    return match || voices[0] || null;
  }

  // ── Speak a single utterance ───────────────────────────────────────────
  function speak(text, gender = 'neutral', pitch = 1, rate = 0.95) {
    if (muted || !text) return;
    const utt  = new SpeechSynthesisUtterance(text);
    const voice = getVoice(gender);
    if (voice) utt.voice = voice;

    utt.pitch  = gender === 'female' ? pitch + 0.2 : pitch - 0.1;
    utt.rate   = rate;
    utt.volume = 1;

    utt.onstart = () => { speaking = true; };
    utt.onend   = () => { speaking = false; };

    synth.speak(utt);
  }

  // ── Narrate full scene ─────────────────────────────────────────────────
  // Breaks scene into sentences, detects dialogue and speaker gender
  function narrateScene(sceneText, characters) {
    if (muted) return;
    synth.cancel(); // stop any previous speech

    // Build a name→gender map from characters
    // We guess gender from common name lists — can be overridden
    const genderMap = buildGenderMap(characters);

    // Split into sentences
    const sentences = sceneText.match(/[^.!?]+[.!?]*/g) || [sceneText];

    // Queue each sentence with a small pause between
    let delay = 0;
    sentences.forEach((sentence, i) => {
      setTimeout(() => {
        if (muted) return;
        const { gender, isDialogue } = detectSpeaker(sentence, genderMap);
        const rate  = isDialogue ? 0.92 : 0.88;
        speak(sentence.trim(), gender, 1, rate);
      }, delay);
      delay += 100; // small gap so utterances queue properly
    });
  }

  // ── Read out choices ───────────────────────────────────────────────────
  function narrateChoices(choices) {
    if (muted || !choices?.length) return;

    // Wait for scene narration to finish before reading choices
    const checkAndSpeak = () => {
      if (synth.speaking) {
        setTimeout(checkAndSpeak, 500);
        return;
      }
      // Slight pause after scene ends
      setTimeout(() => {
        speak('Your choices are:', 'neutral', 1, 0.9);
        choices.forEach((choice, i) => {
          setTimeout(() => {
            speak(`Option ${i + 1}. ${choice}`, 'neutral', 1, 0.88);
          }, (i + 1) * 200);
        });
      }, 600);
    };
    checkAndSpeak();
  }

  // ── Detect speaker gender from sentence ───────────────────────────────
  function detectSpeaker(sentence, genderMap) {
    // Check if sentence contains a known character's name
    for (const [name, gender] of Object.entries(genderMap)) {
      const firstName = name.split(' ')[0];
      if (sentence.includes(firstName)) {
        return { gender, isDialogue: sentence.includes('"') || sentence.includes(''') };
      }
    }
    // Pronoun hints
    if (/\bshe\b|\bher\b|\bhers\b/i.test(sentence)) return { gender:'female', isDialogue:false };
    if (/\bhe\b|\bhim\b|\bhis\b/i.test(sentence))   return { gender:'male',   isDialogue:false };
    return { gender:'neutral', isDialogue:false };
  }

  // ── Guess gender from character name ──────────────────────────────────
  function buildGenderMap(characters) {
    const map = {};
    if (!characters) return map;

    const femaleNames = ['emma','sophia','olivia','ava','isabella','mia','luna','aria','zoe',
      'lily','sarah','emily','ella','chloe','grace','maya','natasha','scarlett','selena',
      'aurora','diana','violet','rose','claire','alice','elena','nina','lena','anna','kate',
      'mary','eve','stella','ruby','ivy','nora','camille','jade','vera','iris'];
    const maleNames   = ['james','john','robert','michael','william','david','richard','joseph',
      'thomas','charles','liam','noah','ethan','mason','logan','lucas','oliver','elijah',
      'aiden','jackson','victor','marcus','leo','max','alex','ryan','sam','jake','adam',
      'luke','nathan','evan','henry','owen','sebastian','xavier','roman','ivan','kai'];

    characters.forEach(c => {
      const first = (c.name || '').split(' ')[0].toLowerCase();
      if (first === 'you') { map[c.name] = 'neutral'; return; }
      if (femaleNames.includes(first)) { map[c.name] = 'female'; return; }
      if (maleNames.includes(first))   { map[c.name] = 'male';   return; }
      // Guess from description if available
      if (c.description) {
        const d = c.description.toLowerCase();
        if (/woman|girl|female|lady|she|her/.test(d)) { map[c.name] = 'female'; return; }
        if (/man|boy|male|guy|he|him/.test(d))         { map[c.name] = 'male';   return; }
      }
      map[c.name] = 'neutral';
    });
    return map;
  }

  // ── Stop all speech ────────────────────────────────────────────────────
  function stop() { synth.cancel(); speaking = false; }

  // ── Toggle mute ────────────────────────────────────────────────────────
  function toggleMute() {
    muted = !muted;
    if (muted) stop();
    return muted;
  }

  function isMuted() { return muted; }

  return { narrateScene, narrateChoices, speak, stop, toggleMute, isMuted };
})();