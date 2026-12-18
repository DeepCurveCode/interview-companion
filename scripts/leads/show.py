#!/usr/bin/env python3
# Lists the LinkedIn ads read by read-linkedin.py and not evaluated yet, so Claude Code can judge them in batches.
# Usage: python3 show.py FROM TO [CHARS_FROM CHARS_TO]
#   FROM TO        which of the new ads to print (oldest first), e.g. 0 10
#   CHARS_FROM/TO  which slice of each ad's text to print (default 0 1500)
# Ads already judged: one job id per line in ~/Library/Caches/interview-companion/evaluated.txt (add them after each batch).
import json,os,re,sys,glob
D=os.path.expanduser("~/Library/Caches/interview-companion/"); E=D+"evaluated.txt"
ev=set(open(E).read().split()) if os.path.exists(E) else set()
new=sorted((f for f in glob.glob(D+"linkedin-jobs/*.json") if os.path.basename(f)[:-5] not in ev),key=os.path.getmtime)
a,b=map(int,sys.argv[1:3]); x,y=(map(int,sys.argv[3:5]) if len(sys.argv)>4 else (0,1500)); print(len(new),"not evaluated yet")
for f in new[a:b]:
    d=json.load(open(f))
    if d.get("gone"): print("##",d["id"],"GONE"); continue
    t=re.sub(r"\s+"," ",d.get("text") or ""); print("##",d["id"],d["title"],"|",d["company"],"|",d["location"],"|",d["posted"],d["applicants"],"| CLOSED" if d["closed"] else ""); print(len(t),t[x:y]); print()
