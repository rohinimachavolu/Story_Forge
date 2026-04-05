import asyncio
import edge_tts

TEXT = (
    "Welcome... to Storyforge. "
    "A world where you write the rules. "
    "Step into any universe you dare imagine... "
    "anime, Marvel, dark romance, mystery, fantasy... "
    "or something no one has ever written before. "
    "Mix worlds. Break stories. Rewrite endings. "
    "Every choice you make... reshapes what comes next. "
    "Your story.. Your choice."
)

async def generate():
    tts = edge_tts.Communicate(
        text=TEXT,
        voice="en-GB-SoniaNeural",
        rate="+1%",
        pitch="-4Hz"
    )
    await tts.save("intro.mp3")
    print("intro.mp3 saved!")

asyncio.run(generate())