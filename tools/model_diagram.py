from pathlib import Path
import re,html,subprocess
root=Path(__file__).resolve().parent.parent
s=(root/'database/academico/02_creacion_poblado_consultas.sql').read_text(encoding='utf-8')
tables={m[1]:m[2] for m in re.finditer(r'CREATE TABLE (T_\w+)\s*\((.*?)\);',s,re.S)}
rels=[(m[1],m[2],m[3]) for m in re.finditer(r'ALTER TABLE (T_\w+)\s+ADD CONSTRAINT \w+\s+FOREIGN KEY \(([^)]+)\) REFERENCES (T_\w+) \([^)]+\);',s,re.S)]
assert len(rels)==13 and len(tables)==11
clusters={'territorio':('Territorio y logística',['T_COMUNA','T_PUNTO_ACOPIO','T_TRANSPORTISTA','T_PLANTA_RECICLADORA'],'#DDECE7'), 'operacion':('Operación y valorización',['T_LOTE_RECOLECCION','T_CERTIFICADO_VALORIZACION','T_TRANSFORMACION_LOTE','T_SUBPRODUCTO'],'#E6F1DB'), 'cumplimiento':('Materialidad y cumplimiento',['T_MATERIALIDAD','T_PRODUCTOR','T_DECLARACION_POM'],'#DCE9F4')}
def q(x): return '"'+x+'"'
lines=['digraph EcoCiclo {','graph [rankdir=LR, bgcolor="white", pad=0.25, nodesep=0.45, ranksep=0.95, splines=polyline, fontname="Arial", labelloc=t, label="EcoCiclo REP | Modelo relacional de la evaluación\\n11 tablas • PK, FK y cardinalidades • Flechas hacia las tablas dependientes", fontsize=20];','node [shape=plain, fontname="Arial"]; edge [fontname="Arial", fontsize=10, color="#63766B", arrowsize=.7];']
for cluster,(label,tbls,color) in clusters.items():
 lines.append(f'subgraph cluster_{cluster} {{ label={q(label)}; color="#B0C4B8"; style="rounded"; fontsize=15; fontcolor="#194C36";')
 for t in tbls:
  b=tables[t];pk=re.search(r'PRIMARY KEY \(([^)]+)\)',b)[1].split(',');pk=[v.strip() for v in pk];fks=[col for child,col,parent in rels if child==t];unique=re.findall(r'CONSTRAINT\s+\w+\s+UNIQUE\s*\(([^)]+)\)',b)+re.findall(r'ALTER TABLE '+t+r'\s+ADD CONSTRAINT\s+\w+\s+UNIQUE\s*\(([^)]+)\)',s)
  rows=[]
  for line in b.splitlines():
   m=re.match(r'\s*(\w+)\s+((?:NUMBER|VARCHAR2|DATE)(?:\([\d, ]+(?:CHAR)?\))?)',line)
   if not m: continue
   name,typ=m.groups();mark='/'.join(x for x,cond in [('PK',name in pk),('FK',name in fks),('UQ',name in unique)] if cond)
   if name=='ID_PUNTO':typ+=' IDENTITY'
   rows.append(f'<TR><TD ALIGN="LEFT"><FONT COLOR="#166B50"><B>{html.escape(mark or "-")}</B></FONT></TD><TD ALIGN="LEFT">{html.escape(name)}</TD><TD ALIGN="LEFT"><FONT COLOR="#5C6B64">{html.escape(typ)}</FONT></TD></TR>')
  lines.append(f'{t} [label=<<TABLE BORDER="1" CELLBORDER="0" CELLSPACING="0" CELLPADDING="5" COLOR="#8EAAA0" BGCOLOR="white"><TR><TD COLSPAN="3" BGCOLOR="{color}"><B>{t}</B></TD></TR>{"".join(rows)}</TABLE>>];')
 lines.append('}')
for child,col,parent in rels:
 label='1 : 0..1' if child=='T_CERTIFICADO_VALORIZACION' and col=='FK_NRO_LOTE' else '1 : 0..N'
 lines.append(f'{parent} -> {child} [label={q(label)}];')
lines.append('}')
dot=root/'docs/modelo_relacional.dot';dot.write_text('\n'.join(lines),encoding='utf-8')
for fmt in ('svg','png'):
 subprocess.run(['dot',f'-T{fmt}','-Gdpi=150',str(dot),'-o',str(root/f'docs/Modelo_relacional_EcoCiclo.{fmt}')],check=True)
