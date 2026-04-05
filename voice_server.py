import http.server
import socketserver
import json
import asyncio
import edge_tts
import io

PORT = 8001

VOICE_MAP = {
    "male_hero":        ("en-GB-RyanNeural",      "-5%",  "-2Hz"),
    "male_villain":     ("en-US-GuyNeural",       "-30%", "-15Hz"),
    "male_intense":     ("en-IE-ConnorNeural",    "+10%", "-3Hz"),
    "male_soft":        ("en-GB-RyanNeural",      "-28%", "-10Hz"),
    "female_warm":      ("en-GB-SoniaNeural",     "-18%", "+2Hz"),
    "female_fierce":    ("en-US-AriaNeural",      "+12%", "+4Hz"),
    "female_soft":      ("en-GB-LibbyNeural",     "-30%", "+8Hz"),
    "female_intense":   ("en-US-AriaNeural",      "+5%",  "+5Hz"),
    "narrator_active":  ("en-GB-SoniaNeural",     "-10%", "-3Hz"),
    "narrator_passive": ("en-US-GuyNeural",       "-20%", "-14Hz"),
}

# emotion modifiers — much more aggressive
EMOTION_MOD = {
    "romance":   {"rate": -12, "pitch": +4},
    "danger":    {"rate": +18, "pitch": +8},
    "tension":   {"rate": +8,  "pitch": +5},
    "happy":     {"rate": +14, "pitch": +8},
    "calm":      {"rate": -10, "pitch": -3},
    "adventure": {"rate": +10, "pitch": +6},
}

# style overrides — character archetype prosody
STYLE_MOD = {
    "villain":    {"rate": -15, "pitch": -6},   # slow, menacing
    "lovelorn":   {"rate": -18, "pitch": +3},   # longing, tender
    "warrior":    {"rate": +8,  "pitch": -4},   # strong, assertive
    "scholar":    {"rate": -8,  "pitch": 0},    # measured, calm
    "mysterious": {"rate": -20, "pitch": -8},   # very slow, deep
    "adventurer": {"rate": +5,  "pitch": +2},   # energetic
}

def parse_val(s):
    return int(s.replace('%','').replace('Hz',''))

def fmt_rate(v):
    return ('+' if v >= 0 else '') + str(v) + '%'

def fmt_pitch(v):
    return ('+' if v >= 0 else '') + str(v) + 'Hz'

def pick_voice(gender, emotion, style):
    g = (gender or 'neutral').lower()
    e = (emotion or 'calm').lower()
    s = (style or '').lower()

    if g == 'narrator_passive' or s == 'narrator_passive':
        key = 'narrator_passive'
    elif g == 'narrator' or s in ('narrator', 'narrator_active'):
        key = 'narrator_active'
    elif g == 'female':
        if s == 'villain'    or e == 'danger':            key = 'female_fierce'
        elif s == 'lovelorn' or e == 'romance':           key = 'female_soft'
        elif e in ('tension', 'adventure'):                key = 'female_intense'
        else:                                              key = 'female_warm'
    elif g == 'male':
        if s == 'villain'    or e == 'danger':            key = 'male_villain'
        elif s == 'lovelorn' or e == 'romance':           key = 'male_soft'
        elif e in ('tension', 'adventure'):                key = 'male_intense'
        else:                                              key = 'male_hero'
    else:
        key = 'narrator_active'

    voice_id, base_rate, base_pitch = VOICE_MAP[key]

    # apply emotion modifier
    em  = EMOTION_MOD.get(e, {"rate": 0, "pitch": 0})
    # apply style modifier
    sm  = STYLE_MOD.get(s, {"rate": 0, "pitch": 0})

    rate  = parse_val(base_rate)  + em["rate"]  + sm["rate"]
    pitch = parse_val(base_pitch) + em["pitch"] + sm["pitch"]

    # clamp
    rate  = max(-50, min(50, rate))
    pitch = max(-20, min(20, pitch))

    return voice_id, fmt_rate(rate), fmt_pitch(pitch)

async def synthesize(text, voice_id, rate, pitch):
    buf = io.BytesIO()
    communicate = edge_tts.Communicate(text=text, voice=voice_id, rate=rate, pitch=pitch)
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            buf.write(chunk["data"])
    return buf.getvalue()

class VoiceHandler(http.server.BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(200)
        self._cors()
        self.end_headers()

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_POST(self):
        if self.path != "/speak":
            self.send_response(404); self.end_headers(); return

        length  = int(self.headers.get("Content-Length", 0))
        body    = json.loads(self.rfile.read(length).decode())
        text    = body.get("text", "").strip()
        gender  = body.get("gender", "neutral")
        emotion = body.get("emotion", "calm")
        style   = body.get("style", "")

        if not text:
            self.send_response(400); self.end_headers(); return

        voice_id, rate, pitch = pick_voice(gender, emotion, style)
        print(f"  [{gender}/{style}/{emotion}] {voice_id} rate={rate} pitch={pitch} | {text[:50]}")

        try:
            audio = asyncio.run(synthesize(text, voice_id, rate, pitch))
            self.send_response(200)
            self.send_header("Content-Type", "audio/mpeg")
            self.send_header("Content-Length", str(len(audio)))
            self._cors()
            self.end_headers()
            self.wfile.write(audio)
        except Exception as e:
            print(f"  ERROR: {e}")
            self.send_response(500)
            self._cors()
            self.end_headers()
            self.wfile.write(str(e).encode())

    def log_message(self, *args):
        pass

print(f"🎙  Voice server → http://localhost:{PORT}/speak")
with socketserver.TCPServer(("", PORT), VoiceHandler) as httpd:
    httpd.allow_reuse_address = True
    httpd.serve_forever()