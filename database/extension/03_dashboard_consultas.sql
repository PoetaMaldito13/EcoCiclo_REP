-- EcoCiclo | Consultas de inteligencia REP (anexo, no reemplazan las consultas de la pauta).
-- Periodo de referencia: 2026. Cambiar las fechas y ANIO juntos para otro periodo.
-- La valorizacion se atribuye por fecha de emision; la contaminacion, por recoleccion.
-- 1. Kilos certificados por materialidad, incluyendo materiales sin valorizacion.
SELECT m.id_materialidad, m.nombre_materialidad,
       NVL(SUM(v.kg_valorizados), 0) AS kg_valorizados
FROM t_materialidad m
LEFT JOIN t_lote_recoleccion l ON l.fk_id_materialidad = m.id_materialidad
LEFT JOIN t_certificado_valorizacion v ON v.fk_nro_lote = l.nro_lote
    AND v.fecha_emision >= DATE '2026-01-01' AND v.fecha_emision < DATE '2027-01-01'
GROUP BY m.id_materialidad, m.nombre_materialidad
ORDER BY kg_valorizados DESC, m.id_materialidad;

-- 2. Ranking por porcentaje. Para ranking por kilos cambiar ORDER BY.
SELECT l.nro_lote, m.nombre_materialidad, l.peso_bruto_kg, l.porc_contaminacion,
       l.peso_bruto_kg * l.porc_contaminacion / 100 AS kg_contaminacion
FROM t_lote_recoleccion l
JOIN t_materialidad m ON m.id_materialidad = l.fk_id_materialidad
WHERE l.fecha_recoleccion >= DATE '2026-01-01' AND l.fecha_recoleccion < DATE '2027-01-01'
ORDER BY l.porc_contaminacion DESC, l.nro_lote ASC;

-- 3. Cumplimiento por productor: ratio de sumas de metas positivas.
-- No se une a transformaciones: cada certificado se acredita una sola vez.
WITH acreditado AS (
    SELECT v.fk_id_productor, l.fk_id_materialidad, SUM(v.kg_valorizados) AS kg
    FROM t_certificado_valorizacion v JOIN t_lote_recoleccion l ON l.nro_lote = v.fk_nro_lote
    WHERE v.fecha_emision >= DATE '2026-01-01' AND v.fecha_emision < DATE '2027-01-01'
    GROUP BY v.fk_id_productor, l.fk_id_materialidad
), metas AS (
    SELECT d.fk_id_productor, d.fk_id_materialidad,
           d.toneladas_declaradas * 1000 * m.meta_valorizacion_pct / 100 AS kg_meta,
           NVL(a.kg, 0) AS kg_acreditados
    FROM t_declaracion_pom d JOIN t_materialidad m ON m.id_materialidad = d.fk_id_materialidad
    LEFT JOIN acreditado a ON a.fk_id_productor = d.fk_id_productor AND a.fk_id_materialidad = d.fk_id_materialidad
    WHERE d.anio = 2026
)
SELECT p.id_productor, p.razon_social,
       NVL(SUM(CASE WHEN m.kg_meta > 0 THEN m.kg_meta ELSE 0 END), 0) AS kg_meta,
       NVL(SUM(CASE WHEN m.kg_meta > 0 THEN m.kg_acreditados ELSE 0 END), 0) AS kg_acreditados,
       ROUND(100 * SUM(CASE WHEN m.kg_meta > 0 THEN m.kg_acreditados ELSE 0 END) /
           NULLIF(SUM(CASE WHEN m.kg_meta > 0 THEN m.kg_meta ELSE 0 END), 0), 2) AS cumplimiento_pct
FROM t_productor p LEFT JOIN metas m ON p.id_productor = m.fk_id_productor
GROUP BY p.id_productor, p.razon_social
ORDER BY p.id_productor;

-- 4. Conciliacion de pesos por certificado, preagregando transformaciones.
WITH t AS (SELECT fk_nro_lote, SUM(kg_obtenidos) kg_subproductos
           FROM t_transformacion_lote GROUP BY fk_nro_lote)
SELECT v.nro_certificado, l.nro_lote, l.peso_bruto_kg, v.kg_valorizados, v.kg_merma,
       NVL(t.kg_subproductos, 0) AS kg_subproductos,
       l.peso_bruto_kg - v.kg_valorizados - v.kg_merma AS diferencia_balance,
       v.tratamiento
FROM t_certificado_valorizacion v JOIN t_lote_recoleccion l ON l.nro_lote = v.fk_nro_lote
LEFT JOIN t ON t.fk_nro_lote = l.nro_lote ORDER BY l.nro_lote;
