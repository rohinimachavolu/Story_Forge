import http.server
import socketserver
import json
import asyncio
import edge_tts
import io

PORT = 8001

# (voice_id, rate, pitch, volume)
VOICE_MAP = {
    "male_hero":      ("en-GB-RyanNeural",    "-8%",  "-2Hz"),
    "male_villain":   ("en-US-GuyNeural",     "-25%", "-10Hz"),
    "male_intense":   ("en-IE-ConnorNeural",  "+5%",  "-4Hz"),
    "male_soft":      ("en-GB-RyanNeural",    "-22%", "-8Hz"),
    "female_warm":    ("en-GB-SoniaNeural",   "-15%", "+3Hz"),
    "female_fierce":  ("en-US-AriaNeural",    "+8%",  "+2Hz"),
    "female_soft":    ("en-GB-LibbyNeural",   "-25%", "+6Hz"),
    "female_intense": ("en-US-AriaNeural",    "+3%",  "+4Hz"),
    "narrator":       ("en-GB-SoniaNeural",   "-5%",  "-8Hz"),
    "player_female":  ("en-GB-LibbyNeural",   "-10%", "+4Hz"),
    "player_male":    ("en-GB-RyanNeural",    "-12%", "-4Hz"),
}

# emotion → prosody modifier on top of voice base
EMOTION_MODIFIERS = {
    "romance":   {"rate_delta": -5,  "pitch_delta": +2},
    "danger":    {"rate_delta": +12, "pitch_delta": +5},
    "tension":   {"rate_delta": +5,  "pitch_delta": +3},
    "happy":     {"rate_delta": +8,  "pitch_delta": +4},
    "calm":      {"rate_delta": -8,  "pitch_delta": -2},
    "adventure": {"rate_delta": +6,  "pitch_delta": +3},
}

def parse_rate(rate_str):
    # "+5%" -> 5, "-10%" -> -10
    return int(rate_str.replace('%',''))

def parse_pitch(pitch_str):
    # "-8Hz" -> -8, "+3Hz" -> 3
    return int(pitch_str.replace('Hz',''))

def apply_modifiers(rate_str, pitch_str, emotion):
    mod   = EMOTION_MODIFIERS.get(emotion, {"rate_delta":0,"pitch_delta":0})
    rate  = parse_rate(rate_str)  + mod["rate_delta"]
    pitch = parse_pitch(pitch_str) + mod["pitch_delta"]
    rate_out  = f"+{rate}%" if rate >= 0 else f"{rate}%"
    pitch_out = f"+{pitch}Hz" if pitch >= 0 else f"{pitch}Hz"
    return rate_out, pitch_out

def pick_voice(gender, emotion, style):
    g = (gender or 'neutral').lower()
    e = (emotion or 'calm').lower()
    s = (style or '').lower()

    # passive narrator — deep male Guy
    if s == 'narrator_passive' or g == 'narrator_passive':
        return VOICE_MAP['narrator_passive']

    # active narrator — female Sonia
    if g == 'narrator' or s == 'narrator' or s == 'narrator_active':
        return VOICE_MAP['narrator_active']

    # all male characters use Ryan (male_hero base)
    if g == 'male':
        if s in ('villain',) or e == 'danger':    return VOICE_MAP['male_villain']
        if s in ('lovelorn',) or e == 'romance':  return VOICE_MAP['male_soft']
        if e in ('tension', 'adventure'):          return VOICE_MAP['male_intense']
        return VOICE_MAP['male_hero']

    if g == 'female':
        if s in ('villain',) or e == 'danger':    return VOICE_MAP['female_fierce']
        if s in ('lovelorn',) or e == 'romance':  return VOICE_MAP['female_soft']
        if e in ('tension', 'adventure'):          return VOICE_MAP['female_intense']
        return VOICE_MAP['female_warm']

    return VOICE_MAP['narrator_active']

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
            self.send_response(404)
            self.end_headers()
            return

        length  = int(self.headers.get("Content-Length", 0))
        body    = json.loads(self.rfile.read(length).decode())
        text    = body.get("text", "").strip()
        gender  = body.get("gender", "neutral")
        emotion = body.get("emotion", "calm")
        style   = body.get("style", "")

        if not text:
            self.send_response(400)
            self.end_headers()
            return

        voice_id, base_rate, base_pitch = pick_voice(gender, emotion, style)
        rate, pitch = apply_modifiers(base_rate, base_pitch, emotion)

        print(f"  [{gender}/{style}/{emotion}] {voice_id} rate={rate} pitch={pitch} | {text[:60]}")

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
        pass  # silence default logs, we have custom ones

print(f"🎙  Voice server → http://localhost:{PORT}/speak")
with socketserver.TCPServer(("", PORT), VoiceHandler) as httpd:
    httpd.allow_reuse_address = True
    httpd.serve_forever()