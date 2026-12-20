#!/bin/bash
# Installs the natural voices for «Listen» (free, about 700 MB, outside the project). Needs uv: https://docs.astral.sh/uv/
# Engine: kokoro-onnx (MIT). Voices: Kokoro-82M (Apache 2.0). After this everything works without internet.
set -e
d="${VOICE_HOME:-$HOME/.cache/interview-companion-voice}"; mkdir -p "$d"; cd "$d"
[ -x venv/bin/python ] || uv venv -q --python 3.12 venv
uv pip install -q --python venv/bin/python kokoro-onnx==0.6.1
get() { # name, checksum
  if ! echo "$2  $1" | shasum -a 256 -c - >/dev/null 2>&1; then
    curl -fL --progress-bar -o "$1" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$1"
    echo "$2  $1" | shasum -a 256 -c -
  fi
}
get kokoro-v1.0.onnx 7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5
get voices-v1.0.bin bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d
echo "Done. Reload the app: «Listen» uses the natural voices."
