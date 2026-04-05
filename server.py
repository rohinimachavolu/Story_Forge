import http.server
import socketserver
import urllib.request
import urllib.error
import json
import re
from pathlib import Path
from datetime import datetime
import hashlib
import base64

PORT = 8000
OPENAI_API_KEY = "MeYvYt4U0mDG92emr50JwCxrHnfYDz9L6DRmPv1q7HuPHRizNhIJcXNMpjVW2WJBhD6vW5ICmST3BlbkFJbp2C6gWvSYfXx8QEU08MG6gStjPzqpIm8Wccp90Rax4aJEl8WhW6Lu71W7PCgnbhlrZDY3KWEA"  # replace with your key
OPENAI_URL     = "https://api.openai.com/v1/images/generations"
GENERATED_DIR  = Path(__file__).resolve().parent / "generated_images"
GENERATED_DIR.mkdir(exist_ok=True)

def build_asset_prefix(prompt):
    digest = hashlib.sha1(prompt.encode()).hexdigest()[:10]
    stamp  = datetime.now().strftime("%Y%m%d-%H%M%S")
    return GENERATED_DIR / f"{stamp}-{digest}"

def sanitize_prompt(prompt):
    prompt = re.sub(
        r"\b(Iron Man|Spider-Man|Batman|Superman|Wolverine|Captain America|Thor|Hulk|Avengers|Marvel|DC)\b",
        "original comic hero", prompt, flags=re.IGNORECASE)
    prompt = re.sub(
        r"\b(kill|killing|murder|blood|gore|weapon|gun|knife|stab|shoot|dead|corpse|fight|punch|attack|battle)\b",
        "dramatic", prompt, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", prompt).strip()

def build_payload(prompt, incoming):
    return {
        "model":              "gpt-image-1",
        "prompt":             prompt,
        "size":               incoming.get("size", "1024x1024"),
        "quality":            incoming.get("quality", "low"),
        "output_format":      incoming.get("output_format", "jpeg"),
        "output_compression": incoming.get("output_compression", 70),
        "n": 1
    }

def call_openai(payload):
    req = urllib.request.Request(
        OPENAI_URL,
        data=json.dumps(payload).encode(),
        headers={"Authorization": f"Bearer {OPENAI_API_KEY}", "Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read().decode())

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def log_message(self, format, *args):
        pass  # suppress noisy logs

    def do_POST(self):
        if self.path != "/api/generate-image":
            super().do_POST()
            return

        length   = int(self.headers["Content-Length"])
        incoming = json.loads(self.rfile.read(length).decode() or "{}")
        prompt   = incoming.get("prompt", "")
        prefix   = build_asset_prefix(prompt or "scene")
        payload  = build_payload(prompt, incoming)

        prefix.with_suffix(".prompt.txt").write_text(prompt, encoding="utf-8")
        prefix.with_suffix(".request.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")

        try:
            result = call_openai(payload)
        except urllib.error.HTTPError as e:
            err_body = e.read()
            # if moderation blocked, retry with sanitized prompt
            if e.code == 400 and b"moderation_blocked" in err_body:
                safe    = sanitize_prompt(prompt)
                fallback = (
                    "cartoony head-and-shoulders portrait of an original fictional character, "
                    "friendly animated style, expressive face, soft dramatic lighting, "
                    f"simple abstract background, colorful illustration. {safe}"
                )
                payload2 = build_payload(fallback, incoming)
                prefix.with_suffix(".fallback.prompt.txt").write_text(fallback, encoding="utf-8")
                result = call_openai(payload2)
            else:
                prefix.with_suffix("-error.json").write_bytes(err_body)
                self.send_response(e.code)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(err_body)
                return
        except Exception as e:
            prefix.with_suffix("-error.txt").write_text(str(e), encoding="utf-8")
            self.send_response(500)
            self.send_header("Content-Type", "text/plain")
            self.end_headers()
            self.wfile.write(str(e).encode())
            return

        b64  = (result.get("data") or [{}])[0].get("b64_json")
        if not b64:
            self.send_response(500)
            self.end_headers()
            self.wfile.write(b"No image data returned")
            return

        body = base64.b64decode(b64)
        prefix.with_suffix(".jpg").write_bytes(body)

        self.send_response(200)
        self.send_header("Content-Type", "image/jpeg")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

with socketserver.TCPServer(("", PORT), Handler) as httpd:
    httpd.allow_reuse_address = True
    print(f"✦ Storyforge running at http://localhost:{PORT}")
    httpd.serve_forever()