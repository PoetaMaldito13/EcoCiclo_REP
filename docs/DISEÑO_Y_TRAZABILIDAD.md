# EcoCiclo REP — Diseño y trazabilidad

## 1. Alcance académico y decisiones

La evaluación (págs. 3–8) exige completar el script, restricciones con nombre, normalización, identity de puntos desde 10, secuencias de lote desde 5001 y subproducto desde 1, poblado exacto y dos consultas. El caso de negocio en p. 11 agrega tres gráficos. Se conserva el modelo de diez tablas del anexo y se propone una undécima, T_COMUNA, para administrar un dominio geográfico compartido. La pauta no identifica expresamente la tabla faltante; la mera repetición de texto en dos tablas no demuestra por sí sola una violación formal de 3FN. La decisión se justifica por consistencia de dominio, reutilización y FK. No se alteran los valores oficiales de comuna.

Las columnas VARCHAR2 se especifican en caracteres para evitar truncamiento por tildes en entornos multibyte; RUT, patente y certificado son identificadores de texto, no números. Fechas son DATE. Magnitudes físicas conservan las escalas del anexo. Se mantienen 11 PK, 13 FK y 7 UNIQUE explícitas, incluidas la comuna y el certificado único por lote. Los CHECK adicionales de cantidades y metas son decisiones defensivas compatibles con el dataset. La PK de la identity asegura obligatoriedad aunque Oracle cree su propia restricción interna.

## 2. Modelo por dominios

**Territorio y logística:** T_COMUNA se relaciona con T_PUNTO_ACOPIO y T_PLANTA_RECICLADORA; el lote tiene exactamente un punto, una materialidad y un transportista. Un punto puede registrar muchos lotes. El ID del punto es identity.

**Valorización:** T_CERTIFICADO_VALORIZACION referencia a lote, planta y productor. UNIQUE(FK_NRO_LOTE) impide emitir dos certificados para el mismo lote (0..1 desde lote, no fuerza que un lote recién recibido tenga certificado). T_TRANSFORMACION_LOTE es una relación N:M entre lote y subproducto con PK compuesta y kilos obtenidos. La materialidad del subproducto debe corresponder a la del lote para operaciones nuevas; esta comparación entre tablas se aplica en el backend.

**Cumplimiento:** T_DECLARACION_POM identifica cada declaración por productor, materialidad y año. Esto conserva la granularidad de la meta y evita duplicar la acreditación por número de transformaciones. La meta porcentual está en T_MATERIALIDAD; no se inventa una tabla de metas anuales no solicitada. Si en producción se requieren cambios de metas a través del tiempo, versionarlas por materialidad y año.

## 3. Indicadores, unidades y límites

| Métrica | Fórmula | Grano temporal |
|---|---|---|
| Kilos valorizados | SUM(certificado.kg_valorizados) agrupados por materialidad del lote | Año de fecha_emision |
| Contaminación estimada kg | peso_bruto_kg × porc_contaminacion / 100 | Año de fecha_recoleccion |
| Contaminación ponderada % | SUM(kg contaminación) / SUM(peso bruto) × 100 | Año de recolección |
| Meta kg | toneladas_declaradas × 1000 × meta_valorizacion_pct / 100 | Año POM |
| Avance por materialidad | kg certificados del productor y material / kg meta × 100 | Emisión y POM mismo año |
| Avance por productor | SUM(kg acreditados en declaraciones con meta positiva) / SUM(kg meta positiva) × 100 | Año |

El indicador de avance es una interpretación para el caso, no certificación legal. No se capan porcentajes en 100; se informa por materialidad para que un exceso no oculte un déficit. Los kg sin meta positiva se muestran separados, no se agregan al numerador. Denominador cero devuelve N/D. La merma no es necesariamente igual a la contaminación estimada. No se imputa contaminación a productores por certificados inexistentes. El caso no indica moneda de PRECIO_TONELADA: se presenta como precio por tonelada sin asumir moneda. El lote 5008 contiene valorización energética y transformaciones en el dato oficial, se conserva y se alerta; para nuevas operaciones se adopta la separación de ambos tratamientos. El modelo no lleva historial de cambios de estado, únicamente estado vigente; no se inventa timeline histórico.

## 4. Rúbrica y evidencia

| Indicador | Evidencia en la entrega |
|---|---|
| IE 3.1.1 (20%) | `02_creacion_poblado_consultas.sql`: CREATE TABLE, columnas, tipos y catálogo T_COMUNA. |
| IE 3.2.1 (20%) | PK, FK, UNIQUE, CHECK, NOT NULL; identificadores descriptivos de hasta 30 caracteres. |
| IE 3.3.1 (20%) | INSERT en orden referencial, identity, NEXTVAL, COMMIT; datos oficiales preservados. |
| IE 3.4.1 (20%) | Dos SELECT con WHERE, IN, BETWEEN, ORDER BY; ver resultados esperados. |
| IE 3.5.1 (20%) | Operadores aritméticos de contaminación, comparación, concatenación y AND; consultas de la pauta. |
| Caso p. 11 | Dashboard de valorización, ranking y cumplimiento; módulos conectados al dataset. |

## 5. Arquitectura

Browser (HTML/CSS/JS modular) → API HTTP local de un origen → servicios de dominio → adaptador Oracle con pool Thin / adaptador demo explícito. El servidor comparte definiciones del modelo con la interfaz. La lectura de las once tablas en Oracle se realiza en una transacción de solo lectura para mantener una instantánea coherente. El backend calcula indicadores una vez a partir de esa instantánea y expone datos + analítica + resultados académicos. Las vistas enlazan por PK/FK y cuentan relaciones reales; no almacenan contadores de presentación. En una solución de mayor escala se reemplazaría la instantánea completa por consultas SQL paginadas, vistas y agregaciones optimizadas; límite actual: 10.000 filas por tabla.

### Operaciones y validaciones adicionales

- Alta/edición de catálogos y POM; altas de puntos y subproductos respetan los mecanismos de generación definidos. Las claves no se editan y no se ofrecen eliminaciones destructivas.
- Un nuevo lote entra Recibido y se puede clasificar como Clasificado o Rechazado. Para certificar debe estar Clasificado. No se retroceden estados desde el frontend.
- Certificado y transformaciones se crean atómicamente: se valida existencia de referencias, ausencia de certificado previo, fechas, balance kg valorizados + merma = peso bruto y suma de subproductos para reciclaje. Son reglas adicionales explícitas de la operación, no CHECK exigidos literalmente por la pauta. En Oracle se serializan escrituras mediante bloqueo de las tablas del esquema de demostración (alto costo, adecuado solo para este volumen). Fuera de la API, estas reglas multitabla no están garantizadas por el DDL: exigir procedimientos o triggers en una versión productiva.
- SQL dinámico restringido a nombres definidos en código; todos los valores se pasan como bind variables. Contraseñas fuera del repositorio. La API no acepta SQL del cliente. Manejo de errores sin exponer credenciales.
- La interfaz incluye búsqueda, paginación local, enlaces de detalle, exportación CSV, temas, formularios y estados de error. No se exige login en este prototipo de loopback.

## 6. Validación ejecutada

1. SQL*Plus en Oracle Database Free 23.26.4 ejecutó la creación de usuario, creación/poblado, consultas y auditoría. Se compararon las 65 filas de las once tablas con la demo y se comprobaron ambas consultas académicas y los agregados de la interfaz contra los `SELECT`. [Ejecución SQL*Plus](qa_oracle_sqlplus.txt).
2. El esquema aislado de QA recibió un lote, un certificado y su transformación desde la interfaz. Tras reiniciar el backend, se comprobaron los registros guardados y la actualización del total valorizado. También se verificaron balance inválido y certificación concurrente. [Integración Oracle](qa_oracle_integracion.txt).
3. El recorrido de Edge cubrió los listados, fichas, filtros, archivos CSV, tamaños de pantalla y operaciones. El modo demo permitió probar alta y edición de POM y cambio de año. [Prueba de navegador](qa_browser.txt) · [Capturas](evidencia/).

El [informe de implementación](Informe_EcoCiclo_REP.pdf) reúne las consultas, la correspondencia con la pauta y la evidencia de interfaz. La ejecución local en SQL Developer y el envío a AVA quedan a cargo del estudiante.
