#!/bin/bash
# Lead pipeline: waits in silence and ends at the first request made with a button of the app:
#   CV_REQUEST <lead>      «Yes, prepare the CV» / «Prepare the CV» (analysis done, no CV yet)
#   CV_UPDATE <analysis>   «Update the CV with my notes»
#   LETTER_REQUEST <analysis>  «Prepare the cover letter»
#   RECORDING <folder>     a recorded interview has its transcript: read it and write analysis.json (CLAUDE.md, «Recordings»)
#   SENT <application>     only if the app could not complete a sent application by itself (scripts/leads/after-send.mjs)
# It does not poll: after one look at what is waiting, it sleeps on a bell (named pipe) that the app rings when the user clicks.
# Nothing else wakes the chat. Run it in the background; start it again after the request is done.
cd "$(dirname "$0")/../.." || exit 1
bell="$HOME/Library/Caches/interview-companion/wake.fifo"
mkdir -p "$(dirname "$bell")"; [ -p "$bell" ] || { rm -f "$bell"; mkfifo "$bell"; }
exec 3<>"$bell"   # opened first: a click during the look is not lost
look() { # prints the requests and ends the script, or returns
  out=$(curl -s --max-time 10 --retry 10 --retry-connrefused --retry-delay 1 "http://127.0.0.1:${PORT:-5180}/api/leads" 2>/dev/null)
  r=$(printf '%s' "$out" | python3 -c '
import json,sys
try: d=json.load(sys.stdin)
except Exception: sys.exit()
out=[]
for i,x in d["state"]["decisions"].items():
    q=x.get("cvReq") or {}
    if x.get("state")=="picked" and q.get("state")=="requested" and x.get("analysis")=="done" and x.get("appId") and not (d["progress"].get(x["appId"],{}).get("cv") or {}).get("file"): out.append((q.get("at",""),"CV_REQUEST "+i+" | application "+x["appId"]))
for q in d["state"].get("requests") or []:
    if q.get("state")=="requested": out.append((q.get("at",""),("LETTER_REQUEST " if q.get("kind")=="letter" else "CV_UPDATE ")+q["analysisId"]))
import datetime
for i,x in d["state"].get("sent",{}).items():
    at=x.get("at") or ""
    if not x.get("logged") and at and (datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(at.replace("Z","+00:00"))).total_seconds()>15: out.append((at,"SENT "+i))
import glob,os,time
seen={t for _,t in out}
for f in glob.glob("content/_applications/*.json"):
    try: a=json.load(open(f,encoding="utf8"))
    except Exception: continue
    if a.get("status")=="applied" and not any(e.get("type")=="applied" for e in a.get("events") or []) and time.time()-os.path.getmtime(f)>15 and "SENT "+a["id"] not in seen: out.append((str(a.get("date")),"SENT "+a["id"]))
for f in glob.glob("content/_recordings/*/*/meta.json"):
    try: m=json.load(open(f,encoding="utf8"))
    except Exception: continue
    if m.get("state")=="ready" and (m.get("analysis") or {}).get("state")=="requested": out.append((m["analysis"].get("at",""),"RECORDING "+os.path.dirname(f)+" | "+m["kind"]))
for _,t in sorted(out): print(t)
' 2>/dev/null)
  if [ -n "$r" ]; then printf '%s\n' "$r"; exit 0; fi
}
look
sleep 16; look          # a «sent» of a moment before has its 15 s for Undo
while read -r _ <&3; do # asleep here until the user clicks
  look; sleep 16; look
done
