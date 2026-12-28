"""Auditoría independiente: relee los CSV con la librería estándar (sin el ETL) y compara con la base."""
import csv, glob, hashlib, re, statistics as st
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path
import duckdb
R=Path(__file__).resolve().parent.parent
fs=sorted(glob.glob(str(R/"datos/crudo/csv/*.csv")))
print("archivos",len(fs),"| idénticos entre sí:",len(fs)-len({hashlib.md5(open(f,'rb').read()).hexdigest() for f in fs}))
val={}; conf=0; tot=0; zonas=Counter(); filas=Counter(); cols=Counter(); raros=[]; cab=Counter(); rangos=[]
for f in fs:
    r=list(csv.reader(open(f,encoding="utf-8-sig"))); filas[len(r)]+=1; cols[len(r[0])]+=1; cab[tuple(r[0][:4])+tuple(r[1][:4])]+=1
    ts=[]
    for h,v in zip(r[0][4:],r[1][4:]):
        m=re.match(r"\w{3} (\w{3} \d\d \d{4} \d\d:\d\d:\d\d) (GMT[+-]\d{4})",h); zonas[m[2]]+=1
        t=datetime.strptime(m[1],"%b %d %Y %H:%M:%S"); tot+=1; ts.append(t)
        if not re.fullmatch(r"\d+",v): raros.append((f,h,v)); continue
        if t in val and val[t]!=int(v): conf+=1
        val[t]=int(v)
    rangos.append((min(ts),max(ts)))
print("filas/archivo",dict(filas),"| columnas (más comunes)",cols.most_common(4),"| encabezados",dict(cab)); print("zonas",dict(zonas),"| no enteros",len(raros),raros[:3])
print("lecturas",tot,"únicas",len(val),"repetidas",tot-len(val),"con conflicto",conf)
con=duckdb.connect(str(R/"datos/publicar/disponibilidad.duckdb"),read_only=True)
db=dict(con.execute("select momento,tiendas_visibles from mediciones").fetchall())
print("base == CSV, valor por valor:",db==val)
T=sorted(val); print("rango",T[0],T[-1]); print("huecos >10 s:")
for a,b in zip(T,T[1:]):
    if (b-a).total_seconds()>10: print("  ",a,"->",b,"|",int((b-a).total_seconds()),"s |",val[a],"->",val[b])
print("pasos <10 s:",sum((b-a).total_seconds()<10 for a,b in zip(T,T[1:])),"| ceros",[str(t) for t in T if val[t]==0])
print("valores congelados (>=6 iguales seguidos):",end=" ")
n=1;c=[]
for a,b in zip(T,T[1:]):
    n=n+1 if val[a]==val[b] and val[a]>0 else 1
    if n==6:c.append(str(b))
print(len(c),c[:5])
print("saltos >8 % en 10 s, 9-23 h:")
for a,b in zip(T,T[1:]):
    if (b-a).total_seconds()==10 and 9<=b.hour<23 and val[a]>5e5 and abs(val[b]/val[a]-1)>.08: print("  ",b,val[a],"->",val[b],f"{val[b]/val[a]-1:+.1%}")
# esperado recalculado y dejando AFUERA el propio día
bk=defaultdict(list)
for t in T:
    if val[t]: bk[t.replace(minute=t.minute//5*5,second=0)].append(val[t])
b5={k:st.mean(v) for k,v in bk.items()}
tipo=lambda t:"dom" if t.weekday()==6 else "sab" if t.weekday()==5 else "sem"
por=defaultdict(dict)
for k,v in b5.items():
    if k.date()!=T[-1].date(): por[(tipo(k),k.time())][k.date()]=v
def eventos(u,propio,mins=2):
    ev=[];pre=None
    for k in sorted(b5):
        x=[v for d,v in por[(tipo(k),k.time())].items() if propio or d!=k.date()]
        if not x or st.median(x)<5e5: continue
        d=b5[k]/st.median(x)-1
        if d<u:
            if pre and k-pre==timedelta(minutes=5): ev[-1][1]=k; ev[-1][2]=min(ev[-1][2],d); ev[-1][3]+=1
            else: ev.append([k,k,d,1])
            pre=k
    return [(str(a),str(b+timedelta(minutes=5))[11:16],round(d*100,1),n*5) for a,b,d,n in ev if n>=mins]
for u in(-.2,-.25,-.3,-.4): print("umbral",u,"| con el propio día:",eventos(u,True))
print("umbral -0.3 SIN el propio día:",eventos(-.3,False))
print("caida 10-feb a 10 s: primer/último <70 % de 5,63 M:",*[str(x) for x in (lambda z:(z[0],z[-1],min(z,key=val.get),val[min(z,key=val.get)]))([t for t in T if t.date().day==10 and 14<=t.hour<18 and val[t]<.7*5634674])])
print("3-5 pm por día",{str(d)[5:]:round(st.mean(v)) for d,v in (lambda g:[g[t.date()].append(val[t]) for t in T if t.hour in(15,16)] and g)(defaultdict(list)).items()})
