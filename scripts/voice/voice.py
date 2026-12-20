# Natural voice for «Listen» (20/12/2026): Kokoro-82M, on this computer. One JSON request per line in, one JSON answer per line out.
import base64, json, os, sys, threading
import numpy as np
home = sys.argv[1]
out = os.fdopen(os.dup(1), 'w'); os.dup2(2, 1)  # nothing else may write on the answer channel
from kokoro_onnx import Kokoro
k = Kokoro(os.path.join(home, 'kokoro-v1.0.onnx'), os.path.join(home, 'voices-v1.0.bin'))
idle = None
def sleep_later():  # frees the memory after 10 minutes without requests
    global idle
    if idle: idle.cancel()
    idle = threading.Timer(600, lambda: os._exit(0)); idle.daemon = True; idle.start()
sleep_later()
for line in sys.stdin:
    r = json.loads(line); sleep_later()
    try:
        a, rate = k.create(r['text'], voice=r['voice'], lang=r['lang'], speed=1.0)
        pcm = (np.clip(a, -1, 1) * 32767).astype('<i2').tobytes()
        m = {'id': r['id'], 'rate': rate, 'pcm': base64.b64encode(pcm).decode()}
    except Exception as e:
        m = {'id': r['id'], 'error': str(e)[:200]}
    out.write(json.dumps(m) + '\n'); out.flush()
