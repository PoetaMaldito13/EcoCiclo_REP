import {readFile} from 'node:fs/promises';
import {models,uniqueKeys} from './model.mjs';
const names=Object.keys(models);
const sqlTable=(k)=>'T_'+k.toUpperCase();
const cols=(k)=>models[k].fields.map(f=>f.key);
const match=(row,where)=>Object.entries(where).every(([k,v])=>row[k]===v);
export class AppError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new AppError(status,message)};
export async function createDemoStore(){
 let data=JSON.parse(await readFile(new URL('./official-data.json',import.meta.url),'utf8'));
 // Queue writes to reproduce transactional isolation in the in-memory adapter.
 let queue=Promise.resolve();
 return {mode:'demo',async read(fn){await queue;return fn(structuredClone(data));},async write(fn){const work=queue.then(async()=>{const draft=structuredClone(data);const out=await fn(draft,{async insert(k,row){const m=models[k],pk=m.pk[0];if(m.generated){row[pk]=Math.max(k==='lote_recoleccion'?5000:k==='punto_acopio'?9:0,...draft[k].map(x=>x[pk]))+1;}draft[k].push({...row});return {...row};},async update(k,where,changes){const found=draft[k].find(x=>match(x,where));if(!found)fail(404,'Registro no encontrado.');Object.assign(found,changes);return {...found};}});data=draft;return out;});queue=work.catch(()=>{});return work;},async close(){}};
}
export async function createOracleStore(env){
 if(!env.ORACLE_PASSWORD||!env.ORACLE_CONNECT_STRING)fail(503,'Configura ORACLE_PASSWORD y ORACLE_CONNECT_STRING.');
 const {default:db}=await import('oracledb');
 const pool=await db.createPool({user:env.ORACLE_USER||'PRY_ECOCICLO',password:env.ORACLE_PASSWORD,connectString:env.ORACLE_CONNECT_STRING,poolMin:0,poolMax:4,poolIncrement:1,queueTimeout:10000});
 const snapshot=async c=>{const result={};for(const k of names){const select=models[k].fields.map(f=>f.type==='date'?`TO_CHAR(${f.key}, 'YYYY-MM-DD') AS ${f.key}`:f.key).join(', ');const r=await c.execute(`SELECT ${select} FROM ${sqlTable(k)} ORDER BY ${models[k].pk.join(', ')}`,{}, {outFormat:db.OUT_FORMAT_OBJECT,maxRows:10001});if(r.rows.length>10000)fail(503,'Límite de demostración de 10.000 filas por tabla excedido.');result[k]=r.rows.map(x=>Object.fromEntries(Object.entries(x).map(([key,v])=>[key.toLowerCase(),v])));}return result;};
 const execute=async (c,fn,write)=>{try{c.callTimeout=15000;await c.execute(write?'SET TRANSACTION READ WRITE':'SET TRANSACTION READ ONLY');if(write){ // Serializes app writes; keeps cross-table checks atomic in the academic dataset.
 await c.execute('LOCK TABLE '+names.map(sqlTable).join(', ')+' IN SHARE ROW EXCLUSIVE MODE WAIT 5');}
 const s=await snapshot(c);const tx={async insert(k,row){const model=models[k],key=model.pk[0];const fields=cols(k).filter(f=>f!==key||!model.generated);let dbFields=[...fields],values=fields.map(f=>model.fields.find(x=>x.key===f).type==='date'?`TO_DATE(:${f},'YYYY-MM-DD')`:`:${f}`);const binds=Object.fromEntries(fields.map(f=>[f,row[f]??null]));if(model.generated==='sequence'){dbFields.unshift(key);values.unshift(k==='lote_recoleccion'?'SEQ_LOTE_RECOLECCION.NEXTVAL':'SEQ_SUBPRODUCTO.NEXTVAL');}let sql=`INSERT INTO ${sqlTable(k)} (${dbFields.join(',')}) VALUES (${values.join(',')})`;if(model.generated){sql+=` RETURNING ${key} INTO :generated_id`;binds.generated_id={dir:db.BIND_OUT,type:db.NUMBER};}const r=await c.execute(sql,binds);if(model.generated)row[key]=r.outBinds.generated_id[0];s[k].push({...row});return {...row};},async update(k,where,changes){const set=Object.keys(changes),keys=Object.keys(where);const binds={};const sets=set.map(f=>{binds['v_'+f]=changes[f];return `${f}=${models[k].fields.find(x=>x.key===f).type==='date'?`TO_DATE(:v_${f},'YYYY-MM-DD')`:':v_'+f}`});const conditions=keys.map(f=>{binds['k_'+f]=where[f];return `${f}=:k_${f}`;});const r=await c.execute(`UPDATE ${sqlTable(k)} SET ${sets.join(', ')} WHERE ${conditions.join(' AND ')}`,binds);if(r.rowsAffected!==1)fail(404,'Registro no encontrado.');const row=s[k].find(x=>match(x,where));Object.assign(row,changes);return {...row};}};const out=await fn(s,tx);if(write)await c.commit();else await c.rollback();return out;}catch(e){await c.rollback().catch(()=>{});if(e.errorNum===1)fail(409,'Ya existe un registro con esa clave o valor único.');if([2290,2291,1400,12899,1438].includes(e.errorNum))fail(422,'Los datos incumplen una restricción Oracle.');if([54,30006].includes(e.errorNum))fail(409,'La base está ocupada; inténtalo nuevamente.');throw e;}finally{await c.close();}};
 return {mode:'oracle',read:async fn=>execute(await pool.getConnection(),fn,false),write:async fn=>execute(await pool.getConnection(),fn,true),close:()=>pool.close(5)};
}
export function validateRow(k,input,s,{generated=false,existing=null}={}){
 const model=models[k],out={};if(!input||typeof input!=='object'||Array.isArray(input))fail(422,'Se esperaba un objeto de datos.');
 const allowed=new Set(model.fields.map(f=>f.key));for(const key of Object.keys(input))if(!allowed.has(key))fail(422,'Campo no permitido: '+key);
 for(const f of model.fields){if(generated&&f.key===model.pk[0])continue;let v=input[f.key];if(v==null||v===''){if(f.optional){out[f.key]=null;continue;}fail(422,`${f.label}: obligatorio.`);}
 if(f.type==='text'){if(typeof v!=='string')fail(422,`${f.label}: texto requerido.`);v=v.trim();if(!v||[...v].length>f.max)fail(422,`${f.label}: longitud inválida.`);if(f.key==='email_contacto'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))fail(422,'Correo inválido.');}
 if(['number','integer','ref'].includes(f.type)){if(typeof v!=='number'||!Number.isFinite(v))fail(422,`${f.label}: número requerido.`);if((f.type!=='number'&&!Number.isSafeInteger(v))||v<(f.min??1)||v>(f.max??999999999))fail(422,`${f.label}: fuera de rango.`);if(f.type==='number'&&Math.abs(v*10**(f.scale??2)-Math.round(v*10**(f.scale??2)))>1e-5)fail(422,`${f.label}: demasiados decimales.`);}
 if(f.type==='ref'&&!s[f.table].some(x=>x[models[f.table].pk[0]]===v))fail(422,`${f.label}: referencia inexistente.`);
 if(f.type==='enum'&&!f.options.includes(v))fail(422,`${f.label}: valor no permitido.`);
 if(f.type==='date'&&(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v))fail(422,`${f.label}: fecha inválida.`);
 out[f.key]=v;}
 const others=s[k].filter(x=>x!==existing);if(!generated&&others.some(x=>model.pk.every(key=>x[key]===out[key])))fail(409,'Ya existe esa clave primaria.');for(const key of uniqueKeys[k]||[])if(others.some(x=>x[key]===out[key]))fail(409,`Ya existe el valor de ${key}.`);return out;
}
