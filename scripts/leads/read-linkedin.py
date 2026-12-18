#!/usr/bin/env python3
# Reads the public LinkedIn job pages (no login) of the links in a file, slowly; one JSON per job in the cache.
# Usage: python3 read-linkedin.py <file with linkedin.com/jobs/view/ links>. It can be stopped and started again: pages already read are skipped.
# If Codex writes the title next to the link (- <link> | title | company | place), sales roles are read first (then, without titles, the sales searches before the generic ones) and roles that are clearly not sales are left out.
# Optional second argument: a text file with job ids, best first; those are read before everything else.
# The file is read again after every page, so links and titles added meanwhile are taken in.
import sys,re,json,time,html,os,random,subprocess
C=os.path.expanduser("~/Library/Caches/interview-companion/linkedin-jobs/"); os.makedirs(C,exist_ok=True)
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
def get(u):
    r=subprocess.run(["curl","-s","-L","--max-time","25","-A",UA,"-w","\n%{http_code}",u],capture_output=True); b,_,c=r.stdout.decode("utf8","replace").rpartition("\n"); return int(c or 0),b
def txt(h):
    h=re.sub(r"<br\s*/?>|</p>|</li>|</h\d>|</ul>","\n",h); h=re.sub(r"<li[^>]*>","- ",h); h=html.unescape(re.sub(r"<[^>]+>","",h)); return re.sub(r"\n\s*\n+","\n\n",re.sub(r"[ \t]+"," ",h)).strip()
def one(p,h):
    m=re.search(p,h,re.S); return txt(m.group(1)) if m else None
def parse(i,h):
    crit=dict((txt(a),txt(b)) for a,b in re.findall(r'description__job-criteria-subheader[^>]*>(.*?)</h3>.*?description__job-criteria-text[^>]*>(.*?)</span>',h,re.S))
    return dict(id=i,title=one(r'top-card-layout__title[^>]*>(.*?)</h',h),company=one(r'topcard__org-name-link[^>]*>(.*?)</a',h),location=one(r'topcard__flavor topcard__flavor--bullet[^>]*>(.*?)</span',h),
      posted=one(r'posted-time-ago__text[^>]*>(.*?)</span',h),applicants=one(r'num-applicants__caption[^>]*>(.*?)</',h),closed=bool(re.search(r"No longer accepting applications|closed-job",h)),
      applyUrl=html.unescape((re.search(r'id="applyUrl"[^>]*><!--"(.*?)"-->',h,re.S) or [None,""])[1]),criteria=crit,text=one(r'show-more-less-html__markup[^>]*>(.*?)</div>',h))
def put(i,o):
    t=C+i+".tmp"; json.dump(o,open(t,"w",encoding="utf8"),ensure_ascii=False); os.replace(t,C+i+".json")
SALES=re.compile(r"sales|account (exec|dir|man)|business dev|country manager|go.to.market|\bgtm\b|revenue|commercial|partner|alliance|channel|managing director|general manager|new business|client (dir|exec)|regional (dir|man)|\bvp\b|vice president|head of|district|enterprise|startups?|key account|ventas|comercial|vendite",re.I)
NOT=re.compile(r"product manager|project|program(me)? manager|marketing|human|\bhr\b|people|talent|recruit|payroll|finance|financial control|account(ing|ant)|tax|legal|counsel|engineer|developer|data scien|scientist|supply|logist|warehouse|procure|quality|clinical|medical|regulatory|facilit|office manager|executive assistant|intern\b|internship|trainee|sales (development rep|enablement|operations|ops)|revenue op|customer support|security (analyst|manager)|compliance|audit|construction|maintenance",re.I)
def queue(): # ids still to read, best first; the ones left out because of the title
    title={}; sect={}; h=""
    f=sys.argv[1]
    if not os.path.exists(f): f=f.replace("-parziale","") # a file named ...-parziale.md (partial) may be renamed when the batch is complete
    for l in open(f,encoding="utf8"):
        if l.startswith("## "): h=l
        for i in re.findall(r"linkedin\.com/jobs/view/(?:[^/\s>)]*-)?(\d{9,11})",l): title.setdefault(i,l.split("|",1)[1].strip() if "|" in l else ""); sect.setdefault(i,next((n for n,x in enumerate(["gtm","sales director","account","gen ai","sales","team leader"]) if x in h.lower()),9))
    new=[i for i in title if not os.path.exists(C+i+".json")]
    out=[i for i in new if title[i] and NOT.search(title[i].split("|")[0]) and not re.search(r"sales|account executive",re.sub(r"sales (development rep|enablement|operations|ops)","",title[i].split("|")[0],flags=re.I),re.I)]
    first=re.findall(r"\b\d{9,11}\b",open(sys.argv[2]).read()) if len(sys.argv)>2 and os.path.exists(sys.argv[2]) else []
    keep=[i for i in new if i in first or i not in set(out)]; out=[i for i in out if i not in first]
    return sorted(keep,key=lambda i:(0,first.index(i)) if i in first else (1 if title[i] and SALES.search(title[i].split("|")[0]) else 3 if title[i] else 2,sect[i])),out,title
todo,out,title=queue(); print(len(title),"links,",len(todo),"to read,",len(out),"left out by title,",sum(1 for i in todo if not title[i]),"without title",flush=True)
gap=8; hold=60; fails={}; n=0; t0=time.time() # the pause grows when LinkedIn answers 429
while True:
    todo=[i for i in queue()[0] if fails.get(i,0)<3]
    if not todo: break
    i=todo[0]; c,h=get("https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/"+i)
    if c==200 and "top-card-layout" in h: put(i,parse(i,h)); n+=1; hold=60
    elif c in(404,410): put(i,dict(id=i,gone=True)); n+=1
    elif c==429: # LinkedIn asks to slow down: wait, then go on more slowly
        gap=min(30,gap*1.5); print("429: pause",hold,"s, then one every",round(gap),"s",flush=True); time.sleep(hold); hold=min(600,hold*2); continue
    else:
        fails[i]=fails.get(i,0)+1; print("status",c,i,flush=True)
    time.sleep(gap+random.random()*3)
print("DONE",n,"read in",round(time.time()-t0),"s; failed:",[i for i,k in fails.items() if k>=3]); print("LEFT OUT BY TITLE:"); [print(" ",i,title[i]) for title in [queue()[2]] for i in queue()[1]]
