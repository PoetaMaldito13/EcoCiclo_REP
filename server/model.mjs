// The same field definitions drive the API, local validation and the UI.
const f=(key,label,type='text',extra={})=>({key,label,type,...extra});
const id=(key,label)=>f(key,label,'integer',{min:1,max:999999999});
const text=(key,label,max,extra={})=>f(key,label,'text',{max,...extra});
const num=(key,label,min=0,max=99999999.99,extra={})=>f(key,label,'number',{min,max,...extra});
const ref=(key,label,table)=>f(key,label,'ref',{table});
const en=(key,label,options)=>f(key,label,'enum',{options});
export const STATES=['Recibido','Clasificado','Rechazado'];
export const TREATMENTS=['Reciclaje','Valorizacion energetica'];
export const POINT_TYPES=['Punto Limpio','Centro de Acopio','Contenedor Verde'];
export const models={
 comuna:{title:'Comunas',pk:['id_comuna'],label:'nombre_comuna',fields:[{...id('id_comuna','ID'),max:999},text('nombre_comuna','Comuna',50)]},
 materialidad:{title:'Materialidades',pk:['id_materialidad'],label:'nombre_materialidad',fields:[id('id_materialidad','ID'),text('nombre_materialidad','Materialidad',40),num('meta_valorizacion_pct','Meta de valorización (%)',0,100)]},
 productor:{title:'Productores',pk:['id_productor'],label:'razon_social',fields:[id('id_productor','ID'),text('rut_productor','RUT',12),text('razon_social','Razón social',100),text('email_contacto','Correo',100,{optional:true})]},
 planta_recicladora:{title:'Plantas recicladoras',pk:['id_planta'],label:'nombre_planta',fields:[id('id_planta','ID'),text('rut_planta','RUT',12),text('nombre_planta','Planta',80),ref('fk_id_comuna','Comuna','comuna'),text('resolucion_sanitaria','Resolución sanitaria',20)]},
 transportista:{title:'Transportistas',pk:['id_transportista'],label:'nombre_transportista',fields:[id('id_transportista','ID'),text('rut_transportista','RUT',12),text('nombre_transportista','Transportista',100),text('patente_camion','Patente',8)]},
 punto_acopio:{title:'Puntos de acopio',pk:['id_punto'],label:'nombre_punto',generated:'identity',fields:[id('id_punto','ID'),text('nombre_punto','Punto de acopio',80),en('tipo_punto','Tipo',POINT_TYPES),text('direccion','Dirección',120),ref('fk_id_comuna','Comuna','comuna'),num('capacidad_m3','Capacidad (m³)',0.1,99999.9,{scale:1})]},
 subproducto:{title:'Subproductos',pk:['id_subproducto'],label:'nombre_subproducto',generated:'sequence',fields:[id('id_subproducto','ID'),text('nombre_subproducto','Subproducto',60),ref('fk_id_materialidad','Materialidad','materialidad'),f('precio_tonelada','Precio por tonelada','integer',{min:0,max:9999999999})]},
 declaracion_pom:{title:'Declaraciones POM',pk:['fk_id_productor','fk_id_materialidad','anio'],fields:[ref('fk_id_productor','Productor','productor'),ref('fk_id_materialidad','Materialidad','materialidad'),f('anio','Año','integer',{min:1900,max:9999}),num('toneladas_declaradas','Toneladas declaradas')]},
 lote_recoleccion:{title:'Lotes de recolección',pk:['nro_lote'],label:'nro_lote',generated:'sequence',fields:[id('nro_lote','Nº lote'),ref('fk_id_punto','Punto de acopio','punto_acopio'),ref('fk_id_materialidad','Materialidad','materialidad'),ref('fk_id_transportista','Transportista','transportista'),f('fecha_recoleccion','Fecha de recolección','date'),num('peso_bruto_kg','Peso bruto (kg)',0.01),num('porc_contaminacion','Contaminación (%)',0,100),en('estado_lote','Estado',STATES)]},
 certificado_valorizacion:{title:'Certificados',pk:['nro_certificado'],label:'nro_certificado',fields:[text('nro_certificado','Nº certificado',15),ref('fk_nro_lote','Lote','lote_recoleccion'),ref('fk_id_planta','Planta','planta_recicladora'),ref('fk_id_productor','Productor','productor'),f('fecha_emision','Fecha de emisión','date'),num('kg_valorizados','Kg valorizados',0.01),num('kg_merma','Kg merma'),en('tratamiento','Tratamiento',TREATMENTS)]},
 transformacion_lote:{title:'Transformaciones',pk:['fk_nro_lote','fk_id_subproducto'],fields:[ref('fk_nro_lote','Lote','lote_recoleccion'),ref('fk_id_subproducto','Subproducto','subproducto'),num('kg_obtenidos','Kg obtenidos',0.01)]}
};
export const masterKeys=['comuna','materialidad','productor','planta_recicladora','transportista','punto_acopio','subproducto','declaracion_pom'];
export const uniqueKeys={comuna:['nombre_comuna'],materialidad:['nombre_materialidad'],productor:['rut_productor'],planta_recicladora:['rut_planta'],transportista:['rut_transportista'],subproducto:['nombre_subproducto'],certificado_valorizacion:['fk_nro_lote']};
