# NOVUS Intelligence — AI Business Command Center
Demo Energos Tech. Datos ficticios; no conecta sistemas empresariales reales.

## Railway
1. Descomprime y sube el contenido de esta carpeta a un repositorio privado de GitHub (no subas .env).
2. En Railway crea un proyecto desde ese repositorio. El Dockerfile arranca FastAPI en PORT.
3. En Variables configura el proveedor de IA, DEMO_ACCESS_PASSWORD (contraseña larga aleatoria), MAX_TOTAL_MODEL_CALLS=200 y SESSION_TTL_HOURS=24.
4. Genera un dominio público HTTPS en Networking. Comparte URL y contraseña por canales separados. El navegador solicita usuario (cualquier nombre) y contraseña. No compartas la API key.
5. Usa la rama `main`. En Settings → Deploy, configura Healthcheck Path como `/health`. Mantén una sola réplica: memoria, límites y conversaciones residen en RAM. Al reiniciar se pierden y el límite global se reinicia. El límite cuenta llamadas al modelo, no dólares. Revoca la clave y elimina el servicio al finalizar.

Para abrir la demo a cualquier visitante del dominio, configura `DEMO_PUBLIC_ACCESS=true` en Railway. El chat público usa la cuota de IA del servicio. Para volver a pedir contraseña, configura `DEMO_PUBLIC_ACCESS=false` y mantén `DEMO_ACCESS_PASSWORD` configurada.

## Proveedor de IA

- Claude: configura `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY` y, opcionalmente, `ANTHROPIC_MODEL`. El modelo predeterminado es Claude Haiku 4.5. Si la clave está limitada a la organización, configura también `ANTHROPIC_WORKSPACE_ID` con el ID del espacio de trabajo.
- OpenAI: configura `AI_PROVIDER=openai`, `OPENAI_API_KEY` y, opcionalmente, `OPENAI_MODEL`. El modelo predeterminado es `gpt-4o-mini`.

## Local
Python 3.11+; `python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt`.
Copia `.env.example` a `.env`, completa contraseña y clave. Ejecuta `uvicorn app:app --host 127.0.0.1 --port 8080`. Abre http://localhost:8080.

## Presentación
Pregunta: ¿Cómo está la empresa hoy? ¿Cuánto nos debe Claro? ¿Y ZTE? ¿Qué proyectos pierden dinero? ¿Qué falta para facturar Fibra Norte? En Evidencias WhatsApp solicita y registra las tres evidencias; en Informes y actas genera y aprueba el borrador; distribuye en Gmail y actualiza Looker. Vuelve al chat y pregunta por el estado. Las herramientas de IA consultan el estado local enviado por el navegador. La recepción, la aprobación y la distribución se realizan en la interfaz. El asistente requiere un proveedor configurado. Si falla una consulta, muestra su estado y los módulos simulados siguen disponibles.

## Límites
Acceso público opcional y autenticación HTTP Basic compartida para el modo privado; roles seleccionables para mostrar escenarios, no autorización de producción. No usar datos reales. Sesiones en RAM por identificador aleatorio y rol. Estado de negocio en navegador, no persistente. No hay SSE, PDF automático, análisis visual real ni ejecución autónoma de acciones. Actas HTML y reportes de texto/CSV del prototipo. La clave y la facturación se deben verificar en el despliegue. El modelo puede equivocarse; las cifras de las herramientas se calculan en Python. No hay garantía de gasto monetario. El acceso compartido no expira automáticamente; retirar el servicio o rotar contraseña al terminar.

## v3
Acciones de IA simuladas: solicitar evidencias, generar borrador condicionado a completitud, preparar alertas y actualizar tablero. La aprobación y recepción permanecen manuales. El asistente requiere el servidor y una clave válida del proveedor configurado. Los cambios se reflejan en el estado del navegador; no hay persistencia durable ni autenticación individual. No usar datos reales. Desplegar una sola instancia con HTTPS y contraseña robusta. No se ha probado contra una clave real.
