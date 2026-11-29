# EcoCiclo REP | Centro de operaciones

**Evaluación Parcial 3, Forma A — BDY1101.** Prototipo de trazabilidad y valorización de residuos basado en el caso EcoCiclo Gestión REP SpA. Una solución de demostración local, no un sistema acreditado de cumplimiento de Ley REP.

## Inicio rápido: demostración sin instalar paquetes

Requiere Node.js 20.18 o superior y PowerShell o una terminal. Descomprimir el ZIP y abrir la carpeta `EcoCiclo_REP`.

```powershell
cd C:\Repos\EcoCiclo_REP
npm run demo
```

Abrir **http://127.0.0.1:5175/**. El mismo servidor entrega el frontend y la API. Este modo funciona sin `npm install`. Si 5175 está ocupado, ejecutar `$env:PORT=5176; npm run demo`. El indicador de conexión identifica el origen de datos. La demo carga las 65 filas del script académico. Los cambios duran hasta que se detiene el proceso.

## Instalación real con Oracle (19c/21c o Free compatible)

1. En Oracle SQL Developer crear una conexión administrativa a la **PDB**, por ejemplo `localhost:1521/XEPDB1` o `localhost:1521/FREEPDB1`. Confirmar nombre del servicio, usuario, contraseña y permisos del administrador. No ejecutar en `CDB$ROOT`, ni usar `_ORACLE_SCRIPT`.
2. Ejecutar `database/academico/01_creacion_usuario.sql` con F5, como administrador. Introducir una contraseña local fuerte. Si el ejecutor no admite `ACCEPT`, crear el usuario mediante el asistente o adaptar localmente el comando `CREATE USER`; no guardar ni enviar la contraseña. Si el usuario ya existe, usar un esquema nuevo o verificar que esté vacío; **no eliminar un esquema con datos**.
3. Crear conexión como `PRY_ECOCICLO` en la misma PDB. Ejecutar `database/academico/02_creacion_poblado_consultas.sql` con F5. Usar un esquema vacío; Oracle DDL hace commits implícitos y una instalación parcial debe revisarse antes de reintentar. No hay `DROP TABLE` ni `DROP USER` en la instalación.
4. En ese mismo usuario, ejecutar `database/extension/04_auditoria_oracle.sql` para comprobar el poblado inicial. Opcionalmente ejecutar `03_dashboard_consultas.sql` para contrastar los indicadores.
5. En la carpeta del proyecto:

```powershell
npm ci
Copy-Item .env.example .env
notepad .env
```

Completar la contraseña y el servicio de la PDB. `.env` está excluido de Git. `npm ci` instala la versión de `oracledb` fijada en `package-lock.json`. La conexión usa el modo Thin.

```powershell
npm start
```

Abrir http://127.0.0.1:5175/ y comprobar que la cabecera indique **Oracle conectado**, no Demo. En una segunda terminal:

```powershell
Invoke-RestMethod http://127.0.0.1:5175/api/health
npm test
npm run check
```

El modo Oracle no cae a datos falsos si falla la conexión. El proceso escucha únicamente en loopback. Para publicación real se requieren autenticación, autorización, TLS, usuario de aplicación con permisos mínimos, logs de auditoría, migraciones, respaldo, índices y pruebas de carga.

## Recorrido de demostración (5–8 minutos)

- Dashboard 2026: 17.900,5 kg brutos, 15.505 kg valorizados, 8 lotes y 6 certificados. Explicar la tasa ponderada y el avance de la meta.
- Abrir lote 5007 desde el ranking. Ver recepción, materialidad, certificado y dos transformaciones, sin inflar el total por la relación N:M.
- Abrir productor 103: meta PET 1.920 kg, valorizado 1.910 kg, 99,48% de avance. Mostrar su POM y certificado.
- Abrir Consultas SQL: demostrar las dos consultas exigidas y descargar CSV; el script SQL sigue siendo la evidencia académica principal.
- Control de calidad: revisar lote 5008. El dato oficial combina valorización energética y subproductos registrados. Se conserva; no se corrige sin autorización.
- Crear un lote PET de 1.000 kg, 2% contaminación, fecha 29-03-2026, punto 10, transportista 1. Clasificar. Emitir certificado CV-2026-007 a productor 103 y planta 1: 950 kg valorizados, 50 kg merma, subproducto 1 con 950 kg. Probar antes un balance incorrecto y comprobar el rechazo. Volver al dashboard: 16.455 kg valorizados. En modo Oracle esto escribe registros reales; usar una copia de demostración del esquema. En modo demo, reiniciar restaura el poblado.

## Estructura

| Ruta | Propósito |
| --- | --- |
| `database/academico` | Los dos scripts de entrega obligatoria. |
| `database/extension` | Consultas del dashboard y auditoría de Oracle. |
| `server` | HTTP API, pool Oracle, adaptador demo, validaciones, transacciones y analítica. |
| `client` | SPA de módulos ES, diseño responsive, tema claro/oscuro, formularios y tablas. |
| `tests` | Pruebas Node sin dependencias externas (adaptador demo). |
| `tools` | Reproducción del QA de navegador y Oracle y chequeo de sintaxis. |
| `docs` | Informe, diagramas, trazabilidad a pauta, registros y capturas de QA. |

## Entrega

La pauta pide un ZIP con los scripts SQL en AVA, con formato `PruebaparcialN3_[sección]_[NombreApellido].zip`. El ZIP en `ENTREGA_ACADEMICA` contiene únicamente los dos scripts. La aplicación, el modelo y el [informe de implementación](docs/Informe_EcoCiclo_REP.pdf) sirven para la demostración técnica.

## Estado de validación y límites

- Node.js 20.18: 11 pruebas pasadas y sintaxis verificada. El comando de pruebas funciona con PowerShell. Las consultas del navegador y CSV conservan el orden calculado por el SQL.
- Oracle Database Free 23.26.4 en `FREEPDB1`: scripts 01, 02, 03 y 04 ejecutados por SQL*Plus. Se verificaron las 65 filas, ambas consultas, la valorización por materialidad y el avance por productor contra la API. [Evidencia SQL*Plus](docs/qa_oracle_sqlplus.txt).
- Integración: en el esquema aislado `PRY_ECOCICLO_QA` se validaron balance, guardado, persistencia al reiniciar el backend y certificación concurrente. [Resultados de integración](docs/qa_oracle_integracion.txt).
- Edge: navegación, operaciones, archivos CSV, cambio de período, teclado, tema y cuatro tamaños de ventana. [Resultados de navegador](docs/qa_browser.txt).
- La comprobación en Oracle se hizo con SQL*Plus. La ejecución con F5 en la instalación de SQL Developer del laboratorio queda pendiente.

La prueba de navegador se ejecuta con `python tools/browser_qa.py` y Playwright instalado. Configura `CHROMIUM_PATH` para usar el ejecutable local de Edge. La prueba `node --env-file=.env tools/oracle_qa.mjs initial` compara la base recién poblada con la API sin escribir en las tablas.

Para regenerar el espejo SQLite con `tools/generate_reference.py` se requiere guardar una copia del SQL de referencia en `referencias/02_script_creacion_y_poblado_FORMA_A_original.sql`. El poblado generado y los scripts necesarios para ejecutar EcoCiclo ya forman parte de la entrega.

Referencias técnicas: [node-oracledb: conexión y pools](https://node-oracledb.readthedocs.io/en/stable/user_guide/connection_handling.html). Fuente de negocio: Evaluación Parcial 3 Forma A, páginas 3–8 y 11, Anexo 1 y Script_base_FORMA_A.txt.
