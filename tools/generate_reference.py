from pathlib import Path
import re,json,sqlite3,shutil
from collections import Counter
root=Path(__file__).resolve().parent.parent; db=root/'database/academico'
s=(root/'referencias'/'02_script_creacion_y_poblado_FORMA_A_original.sql').read_text(encoding='utf-8-sig')
start=s.index('CREATE TABLE T_COMUNA'); split=s.index('-- ============================================================\n-- 4. INSERCIÓN DE DATOS'); qs=s.index('-- ============================================================\n-- 6. CONSULTAS')
ddl=s[start:split].strip(); seed=s[split:qs].strip(); queries=s[qs:].strip()
# Preserve source data; character-length semantics avoid platform dependent byte-length limits.
ddl=re.sub(r'VARCHAR2\((\d+)\)',r'VARCHAR2(\1 CHAR)',ddl)
# Named required attributes, except identity (its PK enforces non-null).
lines=[];table=''
for line in ddl.splitlines():
 m=re.match(r'CREATE TABLE (T_\w+)',line)
 if m: table=m.group(1)
 m=re.match(r'(\s+)(\w+)(\s+.*?)(\s+NOT NULL)(,?)$',line)
 if m and not m.group(2).startswith('(') and not line.lstrip().startswith('('):
  col=m.group(2); prefix={'T_CERTIFICADO_VALORIZACION':'CERT','T_LOTE_RECOLECCION':'LOTE','T_PLANTA_RECICLADORA':'PLANTA','T_TRANSFORMACION_LOTE':'TRANSF','T_DECLARACION_POM':'POM','T_PUNTO_ACOPIO':'PUNTO','T_TRANSPORTISTA':'TRANSP','T_MATERIALIDAD':'MAT','T_PRODUCTOR':'PROD','T_SUBPRODUCTO':'SUB','T_COMUNA':'COM'}[table]
  line=f'{m[1]}{col}{m[3]} CONSTRAINT NN_{prefix}_{col} NOT NULL{m[5]}'
 lines.append(line)
ddl='\n'.join(lines).replace('(START WITH 10 INCREMENT BY 1) NOT NULL,','(START WITH 10 INCREMENT BY 1),')
# Explicit small constraints; no change to reference rows.
ddl += '''\n\n-- Validaciones adicionales de dominio (no alteran el poblado oficial).\nALTER TABLE T_MATERIALIDAD ADD CONSTRAINT CK_MAT_META CHECK (META_VALORIZACION_PCT BETWEEN 0 AND 100);\nALTER TABLE T_DECLARACION_POM ADD CONSTRAINT CK_POM_TON CHECK (TONELADAS_DECLARADAS >= 0);\nALTER TABLE T_PUNTO_ACOPIO ADD CONSTRAINT CK_PUNTO_CAP CHECK (CAPACIDAD_M3 > 0);\nALTER TABLE T_SUBPRODUCTO ADD CONSTRAINT CK_SUB_PRECIO CHECK (PRECIO_TONELADA >= 0);\nALTER TABLE T_CERTIFICADO_VALORIZACION ADD CONSTRAINT CK_CERT_KG_VAL CHECK (KG_VALORIZADOS >= 0);\nALTER TABLE T_TRANSFORMACION_LOTE ADD CONSTRAINT CK_TRANSF_KG CHECK (KG_OBTENIDOS > 0);\n'''
# Check constraint identifiers <=30 bytes.
names=re.findall(r'CONSTRAINT\s+(\w+)',ddl,re.I); assert len(names)==len(set(names)); assert max(map(len,names))<=30,[(x,len(x)) for x in names if len(x)>30]
header='''-- EcoCiclo | BDY1101 | EP3 Forma A\n-- Ejecutar en un esquema PRY_ECOCICLO NUEVO, conectado a su PDB.\n-- No elimina datos ni objetos. Oracle DDL hace COMMIT implicito.\n-- T_COMUNA: decision de catalogo compartido, no nombre indicado por la pauta.\nSET DEFINE OFF\nWHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK\n'''
# Academic complete script contains DDL, official data and exact requested queries.
(db/'02_creacion_poblado_consultas.sql').write_text(header+'\n'+ddl+'\n\n'+seed+'\n\n'+queries+'\n',encoding='utf-8')
(db/'01_creacion_usuario.sql').write_text('''-- Conectarse como SYSTEM a la PDB (ej.: XEPDB1 o FREEPDB1), NO a CDB$ROOT.\n-- Ejecutar con F5 en SQL Developer; ingresar clave local fuerte sin comillas dobles ni &.\n-- No usar _ORACLE_SCRIPT ni ejecutar DROP USER.\nSET VERIFY OFF\nSET DEFINE ON\nWHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK\nACCEPT clave_ecociclo CHAR PROMPT 'Clave local PRY_ECOCICLO: ' HIDE\nCREATE USER PRY_ECOCICLO IDENTIFIED BY "&clave_ecociclo"\n  DEFAULT TABLESPACE USERS TEMPORARY TABLESPACE TEMP QUOTA 50M ON USERS;\nUNDEFINE clave_ecociclo\nGRANT CREATE SESSION, CREATE TABLE, CREATE SEQUENCE, CREATE VIEW TO PRY_ECOCICLO;\n''',encoding='utf-8')
# Derive demo from exact INSERTs, replacing Oracle-only expressions for independent SQLite mirror.
con=sqlite3.connect(':memory:');con.execute('PRAGMA foreign_keys=ON')
# Extract schema from DDL and inline ALTER constraints into table bodies for SQLite.
tables={m[1]:m[2] for m in re.finditer(r'CREATE TABLE (T_\w+)\s*\((.*?)\);',ddl,re.S)}
for m in re.finditer(r'ALTER TABLE (T_\w+)\s+ADD (CONSTRAINT .*?);',ddl,re.S): tables[m[1]]+=',\n'+m[2]
for t,body in tables.items():
 body=re.sub(r'NUMBER GENERATED ALWAYS AS IDENTITY\s*\(START WITH 10 INCREMENT BY 1\)', 'INTEGER',body)
 body=re.sub(r'VARCHAR2\(\d+ CHAR\)','TEXT',body)
 body=re.sub(r'NUMBER(?:\([\d,]+\))?','NUMERIC',body)
 if t=='T_PUNTO_ACOPIO':
  body=body.replace('ID_PUNTO                   INTEGER','ID_PUNTO                   INTEGER PRIMARY KEY AUTOINCREMENT').replace(',\n    CONSTRAINT PK_PUNTO_ACOPIO PRIMARY KEY (ID_PUNTO)','')
 con.execute(f'CREATE TABLE {t} ({body})')
con.execute("INSERT INTO sqlite_sequence(name,seq) VALUES ('T_PUNTO_ACOPIO',9)")
clean=re.sub(r'--[^\n]*','',seed); seq={'SEQ_LOTE_RECOLECCION':5001,'SEQ_SUBPRODUCTO':1}
for statement in clean.split(';'):
 statement=statement.strip()
 if not statement or statement.upper()=='COMMIT': continue
 def nxt(m):
  k=m[1];v=seq[k];seq[k]+=1;return str(v)
 statement=re.sub(r'(SEQ_\w+)\.NEXTVAL',nxt,statement)
 statement=re.sub(r"TO_DATE\('([\d-]+)','YYYY-MM-DD'\)",r"'\1'",statement)
 con.execute(statement)
con.commit();con.row_factory=sqlite3.Row
snapshot={t[2:].lower():[dict((k.lower(),r[k]) for k in r.keys()) for r in con.execute('SELECT * FROM '+t)] for t in tables}
(root/'server/official-data.json').write_text(json.dumps(snapshot,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# Test exact academic query result ordering and values, in portable mirror only.
results=[]
for q in re.sub(r'--[^\n]*','',queries).split(';'):
 if q.strip(): results.append([dict(r) for r in con.execute(q)])
assert [r['NRO_LOTE'] for r in results[0]]==[5004,5002,5007,5008,5001,5005]
assert [r['CAPACIDAD_M3'] for r in results[1]]==[38.5,45,320]
assert sum(map(len,snapshot.values()))==65
(root/'docs/resultados_sql_esperados.json').write_text(json.dumps({'conteos':{k:len(v) for k,v in snapshot.items()},'consulta_1':results[0],'consulta_2':results[1]},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(root/'docs/qa_sql.txt').write_text(f'Espejo SQLite: 11 tablas, 65 filas; PK/FK/UN/CHECK verificadas al insertar; consultas 1 y 2 orden y valores correctos.\nNo equivale a ejecutar DDL Oracle ni IDENTITY/SEQUENCE reales.\nRestricciones nombradas en DDL: {len(names)} (incluye NOT NULL).\n',encoding='utf-8')
print('COUNT', {k:len(v) for k,v in snapshot.items()},'named',len(names));print(results)
