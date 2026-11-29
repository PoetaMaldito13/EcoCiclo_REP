import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import oracledb from 'oracledb';
import {models} from '../server/model.mjs';
import {buildServer} from '../server/index.mjs';
import {createOracleStore} from '../server/store.mjs';

const phase=process.argv[2];
assert.ok(['initial','persistence'].includes(phase),'Usa la fase initial o persistence.');
const {ORACLE_USER:user,ORACLE_PASSWORD:password,ORACLE_CONNECT_STRING:connectString}=process.env;
if(phase==='persistence') assert.equal(user,'PRY_ECOCICLO_QA','La prueba escribe en el esquema aislado de QA.');

const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const parseStatements=source=>source.replace(/^\s*--.*$/gm,'').split(';').map(x=>x.trim()).filter(Boolean);
const close=server=>new Promise(resolve=>server.close(resolve));

async function withHttp(callback){
 const store=await createOracleStore(process.env);
 const server=buildServer(store);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}`;
 try{
  return await callback(async(path,body)=>{
   const response=await fetch(base+path,body===undefined?{}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
   });
   return {status:response.status,...await response.json()};
  });
 }finally{
  await close(server);
  await store.close();
 }
}

const conn=await oracledb.getConnection({user,password,connectString});
try{
 const sql=async(statement,binds={})=>{
  const rows=(await conn.execute(statement,binds,{outFormat:oracledb.OUT_FORMAT_OBJECT})).rows;
  return rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key.toLowerCase(),value])));
 };
 const [{version_full:version}]=await sql("SELECT version_full FROM product_component_version WHERE product LIKE 'Oracle%Database%'");
 const academicScript=await read('../database/academico/02_creacion_poblado_consultas.sql');
 const academic=academicScript.slice(academicScript.indexOf('-- 6. CONSULTAS'));
 const [q1,q2]=parseStatements(academic);
 const [materialQuery,,producerQuery]=parseStatements(await read('../database/extension/03_dashboard_consultas.sql'));
 const workspace=await withHttp(api=>api('/api/workspace?year=2026'));
 assert.equal(workspace.status,200);
 const {analytics,queries,data,mode}=workspace.data;
 assert.equal(mode,'oracle');
 assert.deepEqual(queries.lots,await sql(q1));
 assert.deepEqual(queries.points,await sql(q2));
 assert.deepEqual(analytics.material.map(m=>m.kg),(await sql(materialQuery)).sort((a,b)=>a.id_materialidad-b.id_materialidad).map(m=>m.kg_valorizados));
 assert.deepEqual(analytics.producers.map(p=>[p.target,p.credited,Number(p.pct.toFixed(2))]),
  (await sql(producerQuery)).map(p=>[p.kg_meta,p.kg_acreditados,p.cumplimiento_pct]));
 console.log(`PASS Oracle ${version} | consultas académicas y agregados del dashboard coinciden con los SELECT.`);

 if(phase==='initial'){
  const expected=JSON.parse(await read('../server/official-data.json'));
  for(const [name,model] of Object.entries(models)){
   const sorted=[...expected[name]].sort((a,b)=>{
    for(const key of model.pk) if(a[key]!==b[key]) return a[key]<b[key]?-1:1;
    return 0;
   });
   assert.deepEqual(data[name],sorted,name);
  }
  assert.equal(Object.values(data).flat().length,65);
  assert.equal(analytics.totals.valued,15505);
  console.log('PASS 65 filas de las 11 tablas iguales al poblado de la demo; 15.505 kg valorizados.');
 }else{
  const cert=data.certificado_valorizacion.find(x=>x.nro_certificado==='CV-2026-007');
  assert.equal(cert.kg_valorizados,950);
  assert.equal(data.lote_recoleccion.find(x=>x.nro_lote===cert.fk_nro_lote).estado_lote,'Clasificado');
  assert.deepEqual(data.transformacion_lote.filter(x=>x.fk_nro_lote===cert.fk_nro_lote),[
   {fk_nro_lote:cert.fk_nro_lote,fk_id_subproducto:1,kg_obtenidos:950},
  ]);
  assert.equal(analytics.totals.valued,16455);
  console.log('PASS Tras reiniciar el backend persisten lote clasificado, certificado y transformación; 16.455 kg.');

  await withHttp(async api=>{
   const lot=await api('/api/lotes',{fk_id_punto:10,fk_id_materialidad:2,fk_id_transportista:1,
    fecha_recoleccion:'2026-03-29',peso_bruto_kg:1000,porc_contaminacion:2});
   assert.equal(lot.status,201);
   const route=`/api/lotes/${lot.data.nro_lote}`;
   const certificate={fk_id_planta:1,fk_id_productor:103,fecha_emision:'2026-03-29',
    kg_valorizados:950,kg_merma:50,tratamiento:'Reciclaje',
    transformaciones:[{fk_id_subproducto:1,kg_obtenidos:950}]};
   assert.equal((await api(`${route}/clasificar`,{estado_lote:'Clasificado',porc_contaminacion:2})).status,200);
   const incomplete=await api(`${route}/certificar`,{...certificate,nro_certificado:'CV-QA-MAL',kg_merma:49});
   assert.equal(incomplete.status,422);
   const query='SELECT COUNT(*) AS total FROM t_certificado_valorizacion WHERE fk_nro_lote=:id';
   const binds={id:lot.data.nro_lote};
   assert.equal((await sql(query,binds))[0].total,0);
   const simultaneous=await Promise.all(['CV-QA-A','CV-QA-B'].map(nro_certificado=>
    api(`${route}/certificar`,{...certificate,nro_certificado})));
   assert.deepEqual(simultaneous.map(x=>x.status).sort(),[201,409]);
   assert.equal((await sql(query,binds))[0].total,1);
  });
  console.log('PASS Oracle rechaza balance inválido sin guardar certificado y admite un único certificado concurrente.');
 }
}finally{
 await conn.close();
}
