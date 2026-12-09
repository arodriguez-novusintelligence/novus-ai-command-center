# NOVUS Enterprise Intelligence · Energos Tech

Demo pública con datos ficticios. El inicio presenta dos proyectos independientes. Odoo 15 sigue siendo la fuente de verdad prevista para el piloto. La demo simula las operaciones sobre registros de ejemplo en ambos proyectos.

## Ejecutar y probar

Python 3.11 o posterior. El núcleo de demostración funciona sin credenciales.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
DEMO_PUBLIC_ACCESS=true uvicorn app:app --host 127.0.0.1 --port 8894
```

Abre `http://127.0.0.1:8894`. Para ejecutar las pruebas desde otra terminal:

```bash
pip install httpx
python -m unittest discover -s tests -v
npm install --no-save playwright-core
CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/browser.cjs
```

`DEMO_TEST_URL` permite ejecutar las pruebas de navegador sobre otra instancia con acceso público. Las pruebas manipulan datos ficticios en un contexto efímero.

## Arquitectura

- `/a` usa datos semilla de clientes, compras, facturación, cartera y obligaciones. Los flujos de facturas, proveedores, alertas y auditoría se conservan en el almacenamiento local de ese navegador. FastAPI extrae texto de PDFs acotados; el navegador interpreta XML UBL y coteja los campos con datos ficticios. La proyección suma costo causado, compromisos pendientes y estimación restante sin solapamiento.
- `/b` conserva plantillas versionadas, órdenes, decisiones por requisito, conversaciones simuladas y auditoría en otro almacenamiento local. FastAPI genera XLSX con ilustraciones incrustadas y un acta de ejemplo en PDF. Se puede mapear una plantilla XLSX sencilla a su hoja y celda inicial. Word y PDF en el configurador se registran como formatos de referencia.
- `/interoperabilidad` muestra eventos JSON v1 bajo demanda. Cada evento lleva `eventId`, `schemaVersion`, `correlationId`, fecha ISO 8601 e identificadores externos. Los ejemplos `work_order.created` y `document.release_approved` solo se presentan como vista previa. El adaptador se inicia desactivado.
- `/demo-clasica` conserva la experiencia anterior. Es el único flujo que usa el proveedor de IA configurado. Los proyectos nuevos funcionan sin consumir IA externa.
- `energos/odoo.py` define el contrato de consulta, un mock y un adaptador de lectura XML-RPC para Odoo 15. El adaptador exige HTTPS, verifica versión y autentica por `/xmlrpc/2/common`. Consulta por `/xmlrpc/2/object` con modelos y campos permitidos y paginación por ID. La demo no lo instancia. PostgreSQL permanece como persistencia interna de Odoo.

## Variables y Railway

El Dockerfile incluye ambos módulos y arranca FastAPI en `PORT`. En Railway, el dominio publica la experiencia HTTPS y el endpoint de salud es `/health`.

| Variable | Uso |
| --- | --- |
| `DEMO_PUBLIC_ACCESS` | `true` permite abrir la URL sin credenciales. |
| `DEMO_ACCESS_PASSWORD` | Requerida cuando el acceso público está desactivado. |
| `AI_PROVIDER` | `anthropic` u `openai`, solo para el asistente de la demo clásica. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Clave y modelo de Claude. El valor predeterminado es Haiku 4.5. |
| `ANTHROPIC_WORKSPACE_ID` | Requerido por claves Anthropic de alcance organizativo. |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Alternativa para el asistente clásico. |
| `MAX_TOTAL_MODEL_CALLS`, `SESSION_TTL_HOURS` | Límites de llamadas y sesiones de la IA clásica en memoria. Una réplica. |

Mantén las credenciales en variables del servicio. El `.env` local debe quedar fuera de Git y de cualquier archivo de despliegue. Los roles del navegador son controles demostrativos; los datos del piloto requieren autenticación individual, permisos server-side y aislamiento verificado.

## Trazabilidad de requisitos

| ID | Escenario disponible |
| --- | --- |
| A01 | Centro ejecutivo, filtros, métricas calculadas y navegación a registros origen. |
| A02 | XML UBL o PDF con texto, conciliación de IVA, orden y cuenta, control de duplicados y borrador simulado. |
| A03 | Checklist por tipo de persona, extracción de soportes etiquetados, validación de duplicados y aprobación bancaria. |
| A04 | Recorrido de oportunidad, estimación, cotización, orden y cuenta analítica hasta cobros. |
| A05 | Ingresos contratados, ejecutados, facturados y cobrados; resultado ilustrativo. |
| A06 | Costos presupuestados, compromisos pendientes, causados, pagados y proyección; umbral editable. |
| A07 | Antigüedad, motivo, saldo bloqueado frente a saldo elegible y cartera vencida. |
| A08 | Servicios sin factura, obligaciones vigentes y vencidas, conciliación y solicitud de actualización. |
| A09 | Alertas derivadas con ID estable, prioridad, asignación, seguimiento, resolución y vista previa del resumen. |
| A10 | Asistente determinístico con IDs de origen y fecha de corte. |
| A11 | Búsqueda en fichas ficticias de Odoo y Drive. |
| A12 | Roles de demostración, estado de integración, configuración y auditoría local. |
| B01 | Alta de clientes ficticios, incluido Virtu / Fiscalía sin historial. |
| B02 | Asignación de órdenes a técnicos con versión de plantilla fija. |
| B03 | Plantillas versionadas, mapeo hoja/celda y archivo de referencia. |
| B04 | Criterios visibles para ODU y marquilla. |
| B05 | WhatsApp simulado, texto, audio de muestra y lote fuera de orden. |
| B06 | Fixtures de aceptación, rechazo y revisión con observación. |
| B07 | 150 requisitos, estados persistentes, corrección del mismo requisito, duplicados y excepciones. |
| B08 | XLSX con ilustraciones de referencia y acta PDF de ejemplo. |
| B09 | Cierre condicionado a completitud, documento generado y rol de Coordinación. |
| B10 | Dashboard por orden, técnico y estado. Bandeja de excepciones. |
| B11 | Configuración de nuevas actividades mediante reglas y plantilla sin reentrenar. |
| B12 | Roles y auditoría local. Vista previa de interoperabilidad v1. |

## Guion de presentación · 10–15 minutos

1. **A · 2 min.** Abre el centro ejecutivo, filtra ZTE y revisa Rentabilidad. Muestra el margen estimado del 35 % y el proyectado del 25 %. Abre la compra PO-112 y la cuenta ANA-0285.
2. **A · 3 min.** Encuentra en Facturación la actividad de 60 días, separa el monto bloqueado y pide actualización. Abre Contratistas y muestra la causa desconocida de CT-027. Asigna y actualiza una alerta. Abre la vista previa de WhatsApp o correo.
3. **A · 2 min.** Carga el XML de ejemplo, revisa el borrador y repite para mostrar el duplicado. Prepara un proveedor y aprueba el soporte bancario con Gerencia. Pregunta al asistente por los riesgos de margen.
4. **B · 3 min.** Abre MW-0285. Muestra 138 aceptadas, 5 por corregir y 7 sin recibir. En WhatsApp, envía el ejemplo de ODU incompleto, corrígelo, reenvíalo como duplicado y completa un lote fuera de orden. Revisa la marquilla y la condición de escala.
5. **B · 2 min.** Descarga el XLSX con evidencias mapeadas. Pasa a Coordinador, aprueba el cierre y descarga el acta. Crea Virtu / Fiscalía desde una plantilla y una regla sin historial. Abre Interoperabilidad y muestra la simulación deshabilitada al inicio.

## Accesos y decisiones para el piloto

- **A.** Sandbox anonimizado de Odoo 15, URL HTTPS, edición y alojamiento, nombre lógico de base, usuario técnico, API, conectividad, inventario de modelos personalizados y relaciones analíticas. Obtener XML/PDF, soportes ficticios y reglas de impuestos, conciliación, pagos y margen. Confirmar correo, Drive y permisos de escritura antes de integrar.
- **B.** Cuenta y número de WhatsApp Business, WABA ID, Phone Number ID, permisos de webhook, plantillas Meta si aplican y acceso autorizado a IA multimodal. Obtener plantillas originales, histórico, ejemplos correctos e incorrectos y criterios de cierre. Confirmar responsables, retención y consumo con ENERGOS.

La demo no procesa fotografías arbitrarias con visión real ni lee PDFs escaneados mediante OCR. Los estados duran en el navegador; no se sincronizan entre dispositivos. JSON-RPC, webhooks reales, RAG, colas, sincronización incremental, conciliación real, RBAC de producción y escrituras en Odoo requieren implementación o validación en el sandbox. La exportación XLSX debe verificarse con cada plantilla oficial y sus características avanzadas. La presentación utiliza datos y etiquetas de demostración, no una certificación técnica o contable.
