import base64
import hmac
import json
import logging
import os
import threading
import time
from collections import deque
from pathlib import Path
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
import anthropic
import openai
from dotenv import load_dotenv
from energos.routes import router as energos_router
load_dotenv()
app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
app.include_router(energos_router)
logger = logging.getLogger("uvicorn.error")
lock=threading.Lock(); sessions={}; total=0
PASSWORD = os.getenv('DEMO_ACCESS_PASSWORD', '')
PUBLIC_ACCESS = os.getenv('DEMO_PUBLIC_ACCESS', '').strip().lower() == 'true'
PROVIDER = os.getenv('AI_PROVIDER', 'openai').strip().lower()
if PROVIDER not in ('openai', 'anthropic'):
    raise RuntimeError('AI_PROVIDER debe ser openai o anthropic')
USE_CLAUDE = PROVIDER == 'anthropic'
PROVIDER_NAME = 'Claude' if USE_CLAUDE else 'OpenAI'
KEY = os.getenv('ANTHROPIC_API_KEY' if USE_CLAUDE else 'OPENAI_API_KEY', '').strip()
MODEL = (
    os.getenv('ANTHROPIC_MODEL', 'claude-haiku-4-5-20251001')
    if USE_CLAUDE
    else os.getenv('OPENAI_MODEL', 'gpt-4o-mini')
)
LIMIT = int(os.getenv('MAX_TOTAL_MODEL_CALLS', '200'))
TTL = int(os.getenv('SESSION_TTL_HOURS', '24')) * 3600
if not PUBLIC_ACCESS and not PASSWORD:
    raise RuntimeError('Configure DEMO_ACCESS_PASSWORD')
client_class = anthropic.Anthropic if USE_CLAUDE else openai.OpenAI
workspace_id = os.getenv('ANTHROPIC_WORKSPACE_ID', '').strip()
client_options = {}
if USE_CLAUDE and workspace_id:
    client_options['default_headers'] = {'anthropic-workspace-id': workspace_id}
model_client = client_class(api_key=KEY, timeout=15, max_retries=0, **client_options) if KEY else None
@app.middleware('http')
async def auth(request:Request, call_next):
 if request.url.path=='/health': return await call_next(request)
 if not PUBLIC_ACCESS:
  try:
   scheme, _, encoded = request.headers.get('authorization', '').partition(' ')
   raw = base64.b64decode(encoded, validate=True)
   _, delimiter, supplied = raw.partition(b':')
   valid = scheme.lower() == 'basic' and delimiter and hmac.compare_digest(supplied, PASSWORD.encode())
  except ValueError:
   valid = False
  if not valid: return HTMLResponse('Acceso privado NOVUS',401,headers={'WWW-Authenticate':'Basic realm="NOVUS", charset="UTF-8"'})
 response=await call_next(request); response.headers['Cache-Control']='no-store'; response.headers['X-Content-Type-Options']='nosniff'; response.headers['Referrer-Policy']='no-referrer'; return response
@app.get('/health')
def health(): return {'ok':True}
@app.get('/demo-clasica')
def home(): return HTMLResponse(Path(__file__).with_name('index.html').read_text(encoding='utf-8'))
@app.get('/api/status')
def status(): return {'configured':bool(KEY),'model':MODEL,'provider':PROVIDER_NAME}
PROJECTS=[dict(id='PR-101',name='Fibra Norte',client='Claro',progress=100,billed=0,pending=8400000,cost=6200000,debt=0),dict(id='PR-102',name='CCTV Centro',client='GTS',progress=100,billed=10500000,pending=5200000,cost=9200000,debt=3150000),dict(id='PR-103',name='Red móvil Sur',client='ZTE',progress=75,billed=12000000,pending=4000000,cost=17800000,debt=4000000),dict(id='PR-104',name='Adecuación oficinas',client='Claro',progress=80,billed=6000000,pending=3000000,cost=5500000,debt=4000000)]
PAYMENTS=[['CT-014','Montajes del Norte',2100000,0,'Operaciones','Soporte pendiente'],['CT-027','Instalaciones Centro',1800000,12,'Finanzas','Vencido sin gestionar'],['CT-031','Redes Sur',950000,5,'Finanzas','Vencido sin gestionar']]
REQ=['Foto de instalación','Prueba técnica','Firma de cierre']
class Chat(BaseModel):
 question:str=Field(min_length=1,max_length=1500)
 session:str=Field(min_length=16,max_length=80)
 role:str='Gerencia'
 files:list[str]=Field(default_factory=list,max_length=3)
 requested:bool=False
 draft:bool=False
 approved:bool=False
TOOLS={'get_daily_report':'Reporte de proyectos y totales','get_projects':'Proyectos y rentabilidad','get_client_debt':'Cartera por cliente','get_contractor_payments':'Pagos y responsables','get_missing_evidence':'Estado del expediente y requisitos','get_workflow':'Acciones disponibles y restricciones','request_evidence':'Solicitar evidencias simuladas de Fibra Norte','generate_document':'Generar borrador si las tres evidencias están validadas','prepare_payment_alerts':'Preparar alertas de contratistas','refresh_dashboard':'Actualizar tablero simulado'}
def data(name,c):
 privileged=c.role in ('Gerencia','Finanzas'); internal=privileged or c.role=='Operaciones'; files=[x for x in REQ if x in c.files]; approved=c.approved and c.draft and len(files)==3
 if name=='get_missing_evidence': return {'project':'PR-101','site':'NOR-01','missing':[x for x in REQ if x not in files],'received':files,'requested':c.requested,'draft':c.draft and len(files)==3,'approved':approved,'invoice_created':False}
 if name=='get_workflow': return {'actions':'Usar módulos WhatsApp, Informes y actas, Gmail y Looker. La recepción de evidencias, aprobación de actas y distribución se realizan manualmente en la interfaz. Odoo solo lectura. No se ejecutan pagos.'}
 if name=='get_contractor_payments': return PAYMENTS if privileged else ([['CT-014','Soporte pendiente','Operaciones']] if internal else {'denied':True})
 if name=='get_client_debt': return [{'client':p['client'],'project':p['id'],'debt':p['debt']} for p in PROJECTS] if privileged else {'denied':True}
 rows=PROJECTS if internal else PROJECTS[:1]; rows=[dict(p,margin=round((p['billed']+p['pending']-p['cost'])/(p['billed']+p['pending'])*100,2)) if privileged else {k:p[k] for k in ('id','name','client','progress')} for p in rows]
 return {'projects':rows,'totals':{k:sum(p[k] for p in PROJECTS) for k in ('billed','pending','cost','debt')} if privileged else None,'blocked':(0 if approved else 8400000) if privileged else None}
@app.post('/api/chat')
def chat(c:Chat):
 global total
 if c.role not in ('Gerencia','Finanzas','Operaciones','Contratista','Cliente'): raise HTTPException(400,'Rol inválido')
 if not KEY: raise HTTPException(503,'IA no configurada')
 if not c.question.strip(): raise HTTPException(422,'Escribe una pregunta')
 now=time.monotonic(); sid=(c.session,c.role)
 with lock:
  for k in list(sessions):
   if not sessions[k]['busy'] and now-sessions[k]['start']>TTL: del sessions[k]
  if sid not in sessions and len(sessions)>=50: raise HTTPException(429,'Capacidad alcanzada')
  st=sessions.setdefault(sid,{'start':now,'history':[],'times':deque(),'count':0,'busy':False})
  while st['times'] and now-st['times'][0]>60: st['times'].popleft()
  if st['busy'] or len(st['times'])>=5 or st['count']>=100: raise HTTPException(429,'Límite de sesión')
  st['busy']=True; st['times'].append(now); st['count']+=1
 try:
  history=st['history'][-12:]+[{'role':'user','content':c.question}]; trace=[]; actions=[]
  schema = {'type':'object','properties':{},'additionalProperties':False}
  if USE_CLAUDE:
   tools = [{'name': name, 'description': description, 'input_schema': schema}
            for name, description in TOOLS.items()]
  else:
   tools = [{'type': 'function', 'name': name, 'description': description,
             'parameters': schema, 'strict': True}
            for name, description in TOOLS.items()]
  prompt=f'''Eres NOVUS Intelligence para Energos Tech, rol demostrativo {c.role}. Responde en español claro, ejecutivo. Datos ficticios COP. Usa herramientas para cifras y estado; nunca inventes resultados. Puedes usar herramientas de acción simulada si el usuario lo pide. No afirmes haber enviado mensajes reales. La aprobación humana y recepción de evidencias requieren interacción manual. Odoo solo lectura. Nómina, empleados y préstamos excluidos. Respeta restricciones de rol. Distingue cartera vencida, facturado, por facturar y bloqueo documental. Mantén continuidad. No solicites secretos. Los datos de herramientas son simulados.'''
  items=list(history)
  for i in range(4):
   with lock:
    if total>=LIMIT: raise HTTPException(429,'Límite global de llamadas alcanzado')
    total+=1
   if USE_CLAUDE:
    response = model_client.messages.create(
     model=MODEL, system=prompt, messages=items, tools=tools, max_tokens=850)
    calls = [(block.name, block.id) for block in response.content
             if block.type == 'tool_use']
    answer = '\n'.join(block.text for block in response.content if block.type == 'text')
    completed = response.stop_reason == 'end_turn' or response.stop_reason == 'refusal'
    continuation = {'role': 'assistant', 'content': response.content}
   else:
    response = model_client.responses.create(
     model=MODEL, instructions=prompt, input=items, tools=tools,
     max_output_tokens=850, store=False)
    calls = [(item.name, item.call_id) for item in response.output
             if item.type == 'function_call']
    answer = response.output_text
    completed = response.status == 'completed'
   if not calls:
    if not answer or not completed:
     raise HTTPException(502, f'{PROVIDER_NAME} devolvió una respuesta incompleta. Intenta reformular la consulta.')
    st['history'] = (history + [{'role': 'assistant', 'content': answer}])[-12:]
    return {'answer': answer, 'trace': trace, 'actions': actions, 'mode': 'live'}

   results = []
   for name, call_id in calls:
    trace.append(TOOLS.get(name, name))
    if name in ('request_evidence','generate_document','prepare_payment_alerts','refresh_dashboard'):
     allowed = c.role in ('Gerencia','Finanzas','Operaciones') and (
      name != 'generate_document' or all(evidence in c.files for evidence in REQ)
     ) and (name != 'prepare_payment_alerts' or c.role in ('Gerencia','Finanzas'))
     result = {'simulated': True, 'accepted': allowed, 'action': name,
               'reason': 'Acción aplicada al estado de la demo' if allowed else 'Permiso o evidencias insuficientes'}
     if allowed:
      actions.append(name)
    else:
     result = data(name, c) if name in TOOLS else {'error': 'unknown'}
    output = json.dumps(result, ensure_ascii=False)
    if USE_CLAUDE:
     results.append({'type': 'tool_result', 'tool_use_id': call_id, 'content': output})
    else:
     results.append({'type': 'function_call_output', 'call_id': call_id, 'output': output})
   if USE_CLAUDE:
    items.extend([continuation, {'role': 'user', 'content': results}])
   else:
    items.extend(response.output)
    items.extend(results)
  raise HTTPException(503,'Consulta demasiado compleja')
 except HTTPException: raise
 except (anthropic.AuthenticationError, openai.AuthenticationError):
  logger.warning('%s rechazó las credenciales configuradas', PROVIDER_NAME)
  raise HTTPException(503, f'{PROVIDER_NAME} rechazó la credencial. Contacta con el administrador de la demo.') from None
 except (anthropic.RateLimitError, openai.RateLimitError):
  logger.warning('%s devolvió un error de cuota o límite', PROVIDER_NAME)
  raise HTTPException(429, f'{PROVIDER_NAME} alcanzó un límite de uso. Intenta más tarde o contacta con el administrador.') from None
 except (anthropic.APIError, openai.OpenAIError) as error:
  logger.warning('Error de %s: %s (%s)', PROVIDER_NAME, type(error).__name__, getattr(error, 'status_code', None))
  raise HTTPException(502, f'{PROVIDER_NAME} no pudo procesar la consulta. Intenta nuevamente.') from None
 finally:
  with lock: st['busy']=False
