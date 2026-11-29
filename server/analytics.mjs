const sum=(rows,key)=>rows.reduce((s,r)=>s+Number(r[key]??0),0);
const kg=(x)=>Math.round((x+Number.EPSILON)*100)/100;
const ratio=(n,d)=>d>0?n/d*100:null;
export function analytics(s,year) {
 const m=new Map(s.materialidad.map(r=>[r.id_materialidad,r]));
 const l=new Map(s.lote_recoleccion.map(r=>[r.nro_lote,r]));
 const lots=s.lote_recoleccion.filter(r=>r.fecha_recoleccion.slice(0,4)===String(year));
 const certs=s.certificado_valorizacion.filter(r=>r.fecha_emision.slice(0,4)===String(year));
 const poms=s.declaracion_pom.filter(r=>r.anio===year);
 const material=s.materialidad.map(r=>({id:r.id_materialidad,name:r.nombre_materialidad,kg:kg(sum(certs.filter(c=>l.get(c.fk_nro_lote)?.fk_id_materialidad===r.id_materialidad),'kg_valorizados'))}));
 const contamination=lots.map(r=>({...r,material:m.get(r.fk_id_materialidad)?.nombre_materialidad,kg_contaminacion:r.peso_bruto_kg*r.porc_contaminacion/100,peso_neto:r.peso_bruto_kg*(1-r.porc_contaminacion/100)})).sort((a,b)=>b.porc_contaminacion-a.porc_contaminacion||a.nro_lote-b.nro_lote);
 const detail=poms.map(p=>{const mat=m.get(p.fk_id_materialidad);const target=p.toneladas_declaradas*1000*mat.meta_valorizacion_pct/100;const credited=sum(certs.filter(c=>c.fk_id_productor===p.fk_id_productor&&l.get(c.fk_nro_lote)?.fk_id_materialidad===p.fk_id_materialidad),'kg_valorizados');return {producer:p.fk_id_productor,material:p.fk_id_materialidad,name:mat.nombre_materialidad,declared:p.toneladas_declaradas,target,credited:kg(credited),pct:ratio(credited,target)};});
 const producers=s.productor.map(p=>{const d=detail.filter(x=>x.producer===p.id_productor);const valid=d.filter(x=>x.target>0);const target=sum(valid,'target'),credited=sum(valid,'credited');return {id:p.id_productor,name:p.razon_social,target,credited:kg(credited),pct:ratio(credited,target),detail:d,materialsMet:valid.filter(x=>x.pct>=100).length,materialsTotal:valid.length};});
 const eligible=new Set(detail.filter(x=>x.target>0).map(x=>`${x.producer}:${x.material}`));
 const unmatched=certs.filter(c=>!eligible.has(`${c.fk_id_productor}:${l.get(c.fk_nro_lote)?.fk_id_materialidad}`));
 const gross=sum(lots,'peso_bruto_kg');const contam=lots.reduce((n,r)=>n+r.peso_bruto_kg*r.porc_contaminacion/100,0);
 const alerts=[];
 for(const c of certs){const lot=l.get(c.fk_nro_lote);if(!lot)continue;const trs=s.transformacion_lote.filter(x=>x.fk_nro_lote===lot.nro_lote);if((c.tratamiento==='Reciclaje'||trs.length)&&Math.abs(sum(trs,'kg_obtenidos')-c.kg_valorizados)>0.005)alerts.push({lot:lot.nro_lote,kind:'Transformación',text:'Kg de subproductos no coinciden con el certificado.'});if(Math.abs(c.kg_valorizados+c.kg_merma-lot.peso_bruto_kg)>0.005)alerts.push({lot:lot.nro_lote,kind:'Balance',text:'Valorización + merma no coincide con el peso bruto.'});if(c.tratamiento==='Valorizacion energetica'&&trs.length)alerts.push({lot:lot.nro_lote,kind:'Revisión',text:'El dato oficial combina valorización energética con subproductos registrados; verificar criterio.'});}
 for(const c of unmatched)alerts.push({lot:c.fk_nro_lote,kind:'POM',text:'Certificado sin declaración con meta positiva en ese año; no se computa en cumplimiento.'});
 const years=[...new Set([...s.declaracion_pom.map(x=>x.anio),...s.lote_recoleccion.map(x=>+x.fecha_recoleccion.slice(0,4)),...s.certificado_valorizacion.map(x=>+x.fecha_emision.slice(0,4))])].sort((a,b)=>b-a);
 return {year,years,totals:{gross:kg(gross),valued:kg(sum(certs,'kg_valorizados')),contamination:kg(contam),contaminationPct:ratio(contam,gross),lots:lots.length,certificates:certs.length,merma:kg(sum(certs,'kg_merma')),target:sum(producers,'target'),credited:kg(sum(producers,'credited')),unmatched:kg(sum(unmatched,'kg_valorizados'))},material,contamination,producers,states:['Recibido','Clasificado','Rechazado'].map(name=>({name,count:lots.filter(x=>x.estado_lote===name).length})),alerts};
}
export function academicQueries(s){
 const lots=s.lote_recoleccion.filter(x=>x.estado_lote==='Clasificado').map(x=>{
  // Las dos columnas Oracle tienen escala 2. El porcentaje produce millonésimas de kg.
  const grossHundredths=Math.round(x.peso_bruto_kg*100);
  const contaminationMillionths=grossHundredths*Math.round(x.porc_contaminacion*100);
  return {
   nro_lote:x.nro_lote,
   peso_bruto_kg:x.peso_bruto_kg,
   kg_contaminacion:contaminationMillionths/1_000_000,
   peso_neto:(grossHundredths*10_000-contaminationMillionths)/1_000_000,
  };
 }).sort((a,b)=>b.peso_neto-a.peso_neto);
 return {lots,points:s.punto_acopio.filter(x=>['Punto Limpio','Centro de Acopio'].includes(x.tipo_punto)&&x.capacidad_m3>=30&&x.capacidad_m3<=400).map(x=>({punto:`${x.nombre_punto} - ${s.comuna.find(c=>c.id_comuna===x.fk_id_comuna)?.nombre_comuna}`,tipo_punto:x.tipo_punto,capacidad_m3:x.capacidad_m3})).sort((a,b)=>a.capacidad_m3-b.capacidad_m3)};
}
