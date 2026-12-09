import {root, escape as e, cop, title, card, table, plain, options, button, metrics, date, state, moduleNav, addAudit, auditTable} from './common.js';

const PROJECTS = [
  {id:'ZTE-0285', client:'ZTE', name:'Enlaces microondas', activity:'Instalación MW', pm:'Laura Díaz', period:'2026-10', sale:'SO0285', analytic:'ANA-0285', po:'PO-112', contracted:200e6, executed:190e6, billed:160e6, collected:156e6, debt:4e6, budget:130e6, committed:30e6, caused:100e6, paid:85e6, remaining:20e6, age:60, blocked:8.4e6, reason:'Documentación técnica incompleta'},
  {id:'CLA-0104', client:'Claro', name:'Adecuación de oficinas', activity:'Instalación TI', pm:'Carlos Ruiz', period:'2026-11', sale:'SO0104', analytic:'ANA-0104', po:'PO-121', contracted:60e6, executed:48e6, billed:42e6, collected:38e6, debt:4e6, budget:39e6, committed:7e6, caused:31e6, paid:24e6, remaining:3e6, age:18, blocked:0, reason:'Pendiente de gestión administrativa'},
  {id:'GTS-0102', client:'GTS', name:'Infraestructura CCTV', activity:'Instalación CCTV', pm:'Laura Díaz', period:'2026-11', sale:'SO0102', analytic:'ANA-0102', po:'PO-130', contracted:45e6, executed:42e6, billed:40e6, collected:36.85e6, debt:3.15e6, budget:28e6, committed:5e6, caused:22e6, paid:18e6, remaining:2e6, age:6, blocked:0, reason:''},
  {id:'S3-0021', client:'S3 / Aerocivil', name:'Mantenimiento de redes', activity:'Operación y mantenimiento', pm:'Carlos Ruiz', period:'2026-12', sale:'SO0021', analytic:'ANA-0021', po:'PO-142', contracted:36e6, executed:9e6, billed:9e6, collected:9e6, debt:0, budget:23e6, committed:3e6, caused:5e6, paid:5e6, remaining:15e6, age:0, blocked:0, reason:''},
];

const OBLIGATIONS = [
  ['CT-014','ZTE-0285','Montajes del Norte','Servicio ejecutado sin factura',2100000,0,'Laura Díaz','Soporte pendiente'],
  ['CT-027','GTS-0102','Instalaciones Centro','Obligación vencida',1800000,12,'Laura Díaz',''],
  ['CT-031','CLA-0104','Redes Sur','Factura recibida · por vencer',950000,0,'Carlos Ruiz','En revisión'],
  ['CT-045','S3-0021','Redes Sur','Pago conciliado',1300000,0,'Carlos Ruiz','Conciliación RC-045'],
];

const ROLES = ['Gerencia','PM · Laura Díaz','Contabilidad','Administrador'];
const WRITERS = ['Gerencia','Contabilidad'];
const INVOICE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2">
  <ID>FV-2026-041</ID><IssueDate>2026-12-03</IssueDate><DocumentCurrencyCode>COP</DocumentCurrencyCode>
  <OrderReference><ID>PO-112</ID></OrderReference>
  <AccountingSupplierParty><Party><PartyTaxScheme><RegistrationName>Montajes del Norte (ficticio)</RegistrationName><CompanyID>900000041</CompanyID></PartyTaxScheme></Party></AccountingSupplierParty>
  <TaxTotal><TaxAmount>399000</TaxAmount></TaxTotal>
  <LegalMonetaryTotal><TaxExclusiveAmount>2100000</TaxExclusiveAmount><PayableAmount>2499000</PayableAmount></LegalMonetaryTotal>
</Invoice>`;
const SUPPLIER_DOCS = {
  'Persona jurídica':['RUT','Cámara de Comercio','Identificación del representante','Certificación bancaria'],
  'Persona natural':['RUT','Cédula','Certificación bancaria','Información de contacto'],
};
const NAV = [
  ['ejecutivo','Centro ejecutivo'], ['comercial','CRM y ventas'], ['contabilidad','Facturas de proveedor'],
  ['proveedores','Proveedores'], ['finanzas','Rentabilidad y presupuesto'], ['facturacion','Facturación y cartera'],
  ['contratistas','Contratistas'], ['alertas','Alertas'], ['asistente','Asistente gerencial'],
  ['conocimiento','Conocimiento'], ['gobernanza','Gobernanza'],
];
const A_STATE = state('novus.energos.a.v1',()=>({threshold:35, invoices:[], suppliers:[], alerts:{}, blocks:{}, contractorRequests:[], audit:[]}));
const projected = p=>p.caused+p.committed+p.remaining;
const margin = (income,cost)=>income ? (income-cost)/income*100 : null;
const pct = n=>n===null ? 'N/D' : n.toLocaleString('es-CO',{maximumFractionDigits:1})+' %';
const pending = p=>Math.max(0,p.executed-p.billed);
const sum = (rows,fn)=>rows.reduce((total,row)=>total+fn(row),0);
const trim = value=>value?.trim() || '';
const plainText = (text,key)=>trim(text.match(new RegExp('^'+key+'\\s*:\\s*(.+)$','im'))?.[1]);

function extractInvoice(text, xml) {
  if (xml) {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('El XML contiene declaraciones no admitidas.');
    const doc = new DOMParser().parseFromString(text,'application/xml');
    const node = doc.documentElement;
    if (node.localName !== 'Invoice' || doc.querySelector('parsererror')) throw new Error('El archivo no contiene una factura UBL válida.');
    const path = (...tags)=>tags.reduce((parent, tag)=>Array.from(parent?.children || []).find(x=>x.localName===tag),node)?.textContent?.trim() || '';
    return {
      id:path('ID'), date:path('IssueDate'), currency:path('DocumentCurrencyCode'),
      supplier:path('AccountingSupplierParty','Party','PartyTaxScheme','RegistrationName'),
      taxId:path('AccountingSupplierParty','Party','PartyTaxScheme','CompanyID'),
      po:path('OrderReference','ID'), base:path('LegalMonetaryTotal','TaxExclusiveAmount'),
      tax:path('TaxTotal','TaxAmount'), total:path('LegalMonetaryTotal','PayableAmount'),
    };
  }
  return Object.fromEntries(Object.entries({id:'Factura',date:'Fecha',currency:'Moneda',supplier:'Proveedor',taxId:'NIT',po:'Orden',base:'Base',tax:'IVA',total:'Total'}).map(([field,label])=>[field,plainText(text,label)]));
}

function saveFile(name,text,type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text],{type}));
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

async function documentText(file) {
  if (!file || file.size > 1048576) throw new Error('Selecciona un archivo ficticio de hasta 1 MB.');
  if (file.name.toLowerCase().endsWith('.pdf')) {
    const response = await fetch('/api/a/pdf-text',{method:'POST',headers:{'Content-Type':'application/pdf'},body:file});
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || 'No se pudo leer el PDF.');
    return result.text;
  }
  return file.text();
}

export function mountProcess() {
  let data = A_STATE.load();
  let role = 'Gerencia';
  let filters = {};
  let section = NAV[0][0];
  let selected = 'ZTE-0285';
  let channel = 'Correo';
  let message = '';
  let invoice = null;
  let invoiceText = '';
  let supplier = {type:'Persona jurídica',docs:{},taxId:'',name:'',bank:''};
  let chat = [];
  let knowledge = '';
  const writable = ()=>WRITERS.includes(role);
  const scope = ()=>PROJECTS.filter(p=>role !== 'PM · Laura Díaz' || p.pm==='Laura Díaz');
  const records = ()=>scope().filter(p=>Object.entries(filters).every(([key,value])=>!value || p[key]===value));
  const contractorRows = ()=>OBLIGATIONS.filter(row=>records().some(p=>p.id===row[1]));
  const save = (action,source)=>{ addAudit(data.audit,role,action,source); A_STATE.save(data); };
  const filterPanel = ()=>`<div class="filters">${Object.entries({client:'Cliente',id:'Proyecto',activity:'Actividad',pm:'PM',period:'Período'}).map(([key,label])=>
    `<label>${label}<select data-filter="${key}"><option value="">Todos</option>${options([...new Set(scope().map(p=>p[key]))],filters[key])}</select></label>`).join('')}${button('Limpiar filtros','filter-reset')}</div>`;
  const source = p=>button('Ver origen','source',p.id);
  function alerts() {
    const rows = scope().flatMap(p=>[
      ...(margin(p.contracted,projected(p))<data.threshold ? [[`M-${p.id}`,p,'Alta','Margen inferior al objetivo','Compromisos abiertos y estimación restante']] : []),
      ...(projected(p)>p.budget ? [[`P-${p.id}`,p,'Media','Costo proyectado sobre presupuesto','Consulta la orden '+p.po]] : []),
      ...(p.age>=30 && pending(p) ? [[`F-${p.id}`,p,'Alta','Ejecutado sin facturar',data.blocks[p.id]||p.reason||'Causa desconocida']] : []),
      ...(p.age>=60 ? [[`U-${p.id}`,p,'Media','Proyecto desactualizado','La actividad lleva '+p.age+' días abierta']] : []),
    ]);
    for (const [id,project,,status,,,reason] of contractorRows()) {
      if (status==='Obligación vencida') rows.push([`C-${id}`,scope().find(p=>p.id===project),'Alta','Obligación vencida',reason||'Causa desconocida']);
    }
    const p = scope()[0];
    if (p && writable()) {
      for (const bill of data.invoices) rows.push([`I-${bill.taxId}-${bill.id}`,p,'Media','Factura borrador sin causar',bill.id]);
    }
    return rows;
  }
  const alertState = row=>data.alerts[row[0]] || {status:'Abierta', owner:row[1].pm};
  const alertSummary = ()=>alerts().filter(x=>alertState(x).status!=='Resuelta').map(row=>`${row[0]} · ${row[3]} · ${alertState(row).owner}`).join('\n') || 'No hay alertas abiertas.';
  function executive() {
    const list=records();
    const revenue=sum(list,p=>p.billed), costs=sum(list,p=>p.caused);
    return filterPanel()+metrics([
      ['Ingreso facturado',cop(revenue)],['Costos causados',cop(costs)],
      ['Resultado demo · facturado − causado',cop(revenue-costs)],
      ['Margen proyectado',pct(margin(sum(list,p=>p.contracted),sum(list,projected)))],
      ['Ejecutado sin facturar',cop(sum(list,pending))],
      ['Cartera vencida',cop(sum(list,p=>p.debt))],
      ['Obligaciones vencidas',cop(sum(contractorRows().filter(x=>x[3]==='Obligación vencida'),x=>x[4]))],
    ])+card('Proyectos y registros fuente',list.length?table(['Proyecto','Cliente','PM','Margen proyectado','Ejecutado sin facturar','Origen'],
      list.map(p=>[e(p.name),e(p.client),e(p.pm),pct(margin(p.contracted,projected(p))),cop(pending(p)),source(p)])):'<p>Sin proyectos para los filtros seleccionados.</p>');
  }
  function commercial() {
    const p = records().find(p=>p.id===selected) || records()[0];
    return filterPanel()+card('Trazabilidad comercial',p ? `<label>Proyecto<select id="source-choice">${options(records().map(x=>x.id),p.id)}</select></label>`+plain(
      ['Etapa','Modelo Odoo 15','Registro','Detalle'],
      [
        ['Contacto','res.partner',p.client,'Cliente'],
        ['Oportunidad','crm.lead','CRM-'+p.id,'Ganada'],
        ['Estimación','Modelo personalizado','EST-'+p.id,cop(p.budget)],
        ['Cotización / Orden','sale.order / sale.order.line',p.sale,cop(p.contracted)],
        ['Cuenta analítica','account.analytic.account',p.analytic,'Centro de costo'],
        ['Compra','purchase.order',p.po,cop(p.committed)+' pendiente por causar'],
        ['Actividad','project.task',p.activity,cop(p.executed)+' ejecutado'],
        ['Factura','account.move','FAC-'+p.id,cop(p.billed)],
        ['Cobro conciliado','account.partial.reconcile','RC-'+p.id,cop(p.collected)],
      ]) : '<p>Sin registros para esta selección.</p>');
  }
  function finances() {
    return filterPanel()+card('Estimación frente a proyección',`<form id="threshold" class="actions"><label>Margen objetivo (%)<input type="number" min="0" max="100" step="1" name="value" value="${data.threshold}" required></label><button ${role==='Administrador'||role==='Gerencia'?'':'disabled'}>Actualizar umbral</button></form>`
      + table(['Proyecto','Ingreso contratado','Ejecutado','Facturado','Cobrado','Presupuestado','Compromiso pendiente','Causado','Pagado','Restante','Proyectado','Margen estimado / proyectado','Origen'],
        records().map(p=>[e(p.id),...['contracted','executed','billed','collected','budget','committed','caused','paid','remaining'].map(key=>cop(p[key])),cop(projected(p)),pct(margin(p.contracted,p.budget))+' → '+pct(margin(p.contracted,projected(p))),source(p)]))
      +'<p class="muted">Proyección = causado + compromiso pendiente de causar + estimación restante sin solapamiento. El pagado es informativo.</p>');
  }
  function billing() {
    return filterPanel()+card('Actividades ejecutadas pendientes de factura',table(['Proyecto / actividad','Antigüedad','Pendiente','Bloqueado','Listo*','Motivo / responsable','Acción'],
      records().filter(p=>pending(p)).map(p=>[e(p.id+' · '+p.activity),p.age+' días',cop(pending(p)),cop(p.blocked),cop(pending(p)-p.blocked),
        e((data.blocks[p.id]||p.reason||'Causa desconocida')+' · '+p.pm),button('Solicitar actualización','request-block',p.id)+source(p)]))+'<p class="muted">*Saldo ilustrativo elegible pendiente de gestión en Odoo. Fecha de corte '+date+'.</p>')
      +card('Cartera vencida',plain(['Cliente','Registro','Facturado','Cobrado','Vencido'],records().map(p=>[p.client,'FAC-'+p.id,cop(p.billed),cop(p.collected),cop(p.debt)])));
  }
  function contractors() {
    return filterPanel()+card('Obligaciones y conciliaciones',table(['Referencia','Proyecto','Contratista','Estado','Importe','Vencido','Responsable','Causa','Acción'],
      contractorRows().map(([id,project,name,status,amount,age,owner,reason])=>[e(id),e(project),e(name),e(status),cop(amount),age+' días',e(owner),e(reason||'Causa desconocida'),
        button(data.contractorRequests.includes(id)?'Solicitada':'Pedir actualización','request-contractor',id,data.contractorRequests.includes(id)||status==='Pago conciliado')])));
  }
  function invoiceView() {
    if (!writable()) return card('Acceso restringido','<p>El rol activo puede consultar operaciones, pero la revisión de facturas corresponde a Contabilidad o Gerencia.</p>');
    const p = invoice && PROJECTS.find(x=>x.po===invoice.po);
    const duplicate = invoice && data.invoices.some(x=>x.id===invoice.id&&x.taxId===invoice.taxId);
    return card('Recepción XML / PDF',`<p>Usa documentos ficticios. El XML UBL tiene prioridad. El PDF requiere capa de texto y campos identificables.</p>
      <div class="actions"><label>Documento<input id="invoice-file" type="file" accept=".xml,.pdf"></label>${button('Cargar factura XML de ejemplo','invoice-example')}${button('Descargar XML de ejemplo','invoice-download')}</div>`)
      +(invoice?`<div class="split">${card('Documento fuente',`<pre>${e(invoiceText)}</pre>`)}${card('Extracción y conciliación',
        `<form id="invoice-review"><div class="filters">${Object.entries({id:'Número',date:'Fecha',supplier:'Proveedor',taxId:'NIT',po:'Orden',currency:'Moneda',base:'Base',tax:'IVA',total:'Total'}).map(([key,label])=>
          `<label>${label}<input name="${key}" value="${e(invoice[key])}" maxlength="100" required></label>`).join('')}</div>
          <p>Cuenta analítica detectada: ${e(p?.analytic||'sin coincidencia')}</p>${duplicate?'<p class="notice">Duplicado de proveedor y número detectado.</p>':''}
          <button class="primary">Revisar y crear borrador simulado</button></form>`)}</div>`:'')
      +card('Bandeja de borradores',data.invoices.length?plain(['Referencia','Proveedor','Orden','Total','Estado'],data.invoices.map(x=>[x.id,x.supplier,x.po,cop(Number(x.total)),'Borrador simulado'])):'<p>Sin comprobantes revisados.</p>');
  }
  function supplierView() {
    if (!writable()) return card('Acceso restringido','<p>El rol activo no puede revisar altas de proveedores.</p>');
    return card('Alta asistida',`<form id="supplier">
      <div class="filters"><label>Tipo de persona<select id="supplier-type">${options(Object.keys(SUPPLIER_DOCS),supplier.type)}</select></label>
      <label>Nombre o razón social<input name="name" value="${e(supplier.name)}" maxlength="80" required></label>
      <label>NIT o identificación<input name="taxId" value="${e(supplier.taxId)}" maxlength="25" required></label>
      <label>Referencia bancaria ficticia<input name="bank" value="${e(supplier.bank)}" maxlength="40" required></label></div>
      <div class="filters">${SUPPLIER_DOCS[supplier.type].map(label=>`<label>${label} ${supplier.docs[label]?'✓':''}<input data-supplier-doc="${e(label)}" type="file" accept=".txt,.pdf"></label>`).join('')}</div>
      <div class="actions">${button('Cargar soportes de ejemplo','supplier-example')}<button class="primary">Preparar contacto simulado</button></div>
      <p class="muted">Extrae campos etiquetados Nombre, NIT y Banco en soportes TXT o PDF con texto. La revisión bancaria es un paso separado.</p></form>`)
      +card('Contactos preparados',table(['Identificación','Proveedor','Soportes','Estado','Banco'],data.suppliers.map(x=>[e(x.taxId),e(x.name),Object.keys(x.docs).length,e(x.approved?'Contacto aprobado · simulado':'Pendiente de aprobación bancaria'),button('Aprobar datos bancarios','bank-approve',x.taxId,x.approved||role!=='Gerencia')])));
  }
  function alertView() {
    return card('Alertas proactivas',table(['ID','Prioridad','Evento / causa','Detección / plazo','Responsable','Estado','Seguimiento'],
      alerts().map(row=>{const state=alertState(row);return [e(row[0]),e(row[2]),e(row[3]+' · '+row[4]),e(date+' / '+(row[2]==='Alta'?'1 día hábil':'3 días hábiles')),
      e(state.owner),e(state.status),`<form class="alert-form" data-id="${e(row[0])}"><label>Responsable<input name="owner" value="${e(state.owner)}" maxlength="60" required></label><label>Estado<select name="status">${options(['Abierta','Asignada','En seguimiento','Resuelta'],state.status)}</select></label><label>Nota de seguimiento<input name="note" maxlength="180"></label><button>Guardar</button></form>`];})))
      +card('Resumen diario · America/Bogota',`<div class="actions"><label>Canal<select id="channel">${options(['Correo','WhatsApp'],channel)}</select></label>${button('Registrar vista previa','summary')}</div><pre>${e(channel+' · Entrega simulada\n'+alertSummary())}</pre>`);
  }
  const knowledgeItems = [
    ['DOC-001','Odoo · ir.attachment','Política de facturación parcial','Verificar cantidades entregadas y aprobación antes de radicar.'],
    ['DOC-002','Drive · ficticio','Procedimiento documental basado en ISO 9001','Registrar versión, autor, revisión y evidencia asociada; estructura ilustrativa.'],
    ['DOC-003','Drive · ficticio','Control de altas de proveedor','Validar identificación, soportes y certificación bancaria mediante revisión humana.'],
  ];
  function assistance() {
    return card('Asistente gerencial · simulación determinística',`<div class="chat">${chat.length?chat.map(x=>`<p><b>${e(x[0])}</b><br>${e(x[1])}</p>`).join(''):'<p>Consulta riesgos de margen, cartera, bloqueos de facturación o contratistas.</p>'}</div>
      <form class="actions" id="assistant"><label>Pregunta<input name="question" maxlength="500" required placeholder="¿Qué proyectos tienen margen bajo?"></label><button class="primary">Consultar</button></form>
      <a href="/demo-clasica">Abrir el asistente de IA en vivo de la demo clásica</a>`);
  }
  function answer(question) {
    const text=question.toLowerCase();
    const found=records().filter(p=>text.includes(p.client.toLowerCase()));
    const rows=found.length?found:records();
    if (/contrat|pagos/.test(text)) return contractorRows().filter(x=>x[3]!=='Pago conciliado').map(x=>`${x[0]} · ${x[3]} · ${cop(x[4])} · ${x[7]||'Causa desconocida'}`).join(' | ')||'Sin obligaciones en la selección.';
    if (/factura|bloque/.test(text)) return rows.filter(p=>pending(p)).map(p=>`${p.id}: ${cop(pending(p))} pendiente · ${p.age} días · ${data.blocks[p.id]||p.reason||'Causa desconocida'}`).join(' | ')||'Sin actividades pendientes.';
    if (/cartera|debe|cobro/.test(text)) return `Cartera vencida: ${cop(sum(rows,p=>p.debt))}. Registros: ${rows.map(p=>'FAC-'+p.id).join(', ')||'ninguno'}.`;
    if (/margen|riesgo|rentab|decisi/.test(text)) return rows.filter(p=>margin(p.contracted,projected(p))<data.threshold).map(p=>`${p.id} · ${pct(margin(p.contracted,p.budget))} → ${pct(margin(p.contracted,projected(p)))} · verificar ${p.po} con ${p.pm}`).join(' | ')||'Sin alertas de margen para la selección.';
    return 'Prueba una consulta de cartera, margen, facturación o contratistas.';
  }

  const views = {ejecutivo:executive,comercial:commercial,finanzas:finances,facturacion:billing,contratistas:contractors,
    contabilidad:invoiceView,proveedores:supplierView,alertas:alertView,asistente:assistance,
    conocimiento:()=>card('Documentos de ejemplo',`<form class="actions" id="knowledge"><label>Buscar por título o fuente<input name="query" value="${e(knowledge)}"></label><button>Buscar</button></form>`+plain(['ID','Fuente','Documento','Contenido'],knowledgeItems.filter(x=>x.join(' ').toLowerCase().includes(knowledge.toLowerCase())).map(x=>role.startsWith('PM')&&x[0]==='DOC-003'?x.slice(0,3).concat('Acceso restringido'):x))),
    gobernanza:()=>card('Configuración y accesos','<p>Odoo 15 · XML-RPC HTTPS · adaptador disponible para validación técnica. Fuente demo ficticia. Escritura externa desactivada.</p><p>Los roles de esta demo simulan alcance y aprobaciones. ENERGOS debe suministrar sandbox, edición, usuario técnico, inventario de campos y políticas contables para el piloto.</p>'+button('Restablecer solo Proyecto A','reset'))+card('Auditoría del navegador',auditTable(data.audit)),
  };
  function render(tab=section) {
    section=tab;
    root.innerHTML=title(NAV.find(x=>x[0]===tab)[1],`Process Optimizer · Odoo 15 simulado · Corte ${date}`)
      +`<div class="actions"><label>Rol de demostración<select id="role-a">${options(ROLES,role)}</select></label></div>`
      +(message?`<p class="notice" role="status">${e(message)}</p>`:'')+views[tab]();
  }
  function readSupplier(form) {
    const fields=new FormData(form);
    for (const key of ['name','taxId','bank']) supplier[key]=trim(fields.get(key));
  }
  function saveInvoice(form) {
    if (!writable()) return;
    invoice=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
    const po=PROJECTS.find(x=>x.po===invoice.po);
    const duplicate=data.invoices.some(x=>x.id.toUpperCase()===invoice.id.toUpperCase()&&x.taxId.replace(/\D/g,'')===invoice.taxId.replace(/\D/g,''));
    if (duplicate) throw new Error('Duplicado detectado. No se creó otro borrador.');
    if (!po) throw new Error('La orden de compra no existe en los datos ficticios.');
    const amounts=['base','tax','total'].map(k=>Number(invoice[k]));
    if (invoice.currency!=='COP'||amounts.some(x=>!Number.isFinite(x)||x<0)||Math.abs(amounts[0]+amounts[1]-amounts[2])>0.01) throw new Error('La moneda o los importes de base, IVA y total no concilian.');
    if (amounts[0]>po.committed) throw new Error('La base supera el compromiso pendiente de la orden.');
    data.invoices.push({...invoice,analytic:po.analytic});
    save('Factura borrador simulada',invoice.id);
    message='Borrador simulado preparado para Contabilidad. No se contabilizó.';
  }
  root.addEventListener('change',async event=>{
    const input=event.target;
    message='';
    try {
      if (input.dataset.filter) filters[input.dataset.filter]=input.value;
      else if (input.id==='source-choice') selected=input.value;
      else if (input.id==='role-a') {role=input.value; filters={}; invoice=null; invoiceText=''; supplier={type:'Persona jurídica',docs:{},taxId:'',name:'',bank:''}; chat=[];}
      else if (input.id==='channel') channel=input.value;
      else if (input.id==='supplier-type') {readSupplier(input.form); supplier.type=input.value; supplier.docs={};}
      else if (input.id==='invoice-file'&&writable()) {
        const file=input.files[0]; if (!file) return;
        invoice=null; invoiceText='';
        if (!/\.(xml|pdf)$/i.test(file.name)) throw new Error('Solo se admite XML UBL o PDF con texto.');
        invoiceText=await documentText(file);
        invoice=extractInvoice(invoiceText,file.name.toLowerCase().endsWith('.xml'));
        save('Documento de factura revisado',file.name);
      } else if (input.dataset.supplierDoc&&writable()) {
        const file=input.files[0]; if (!file) return;
        readSupplier(input.form);
        const text=await documentText(file);
        supplier.docs[input.dataset.supplierDoc]=file.name;
        for (const [key,label] of Object.entries({name:'Nombre',taxId:'NIT',bank:'Banco'})) {
          supplier[key] ||= plainText(text,label);
        }
        save('Soporte ficticio incorporado',input.dataset.supplierDoc);
      } else return;
    } catch (error) { message=error.message; }
    render();
  });
  root.addEventListener('click',event=>{
    const target=event.target.closest('button[data-action]');
    if (!target) return;
    event.preventDefault();
    const {action,arg}=target.dataset;
    message='';
    if (action==='filter-reset') filters={};
    if (action==='source') { selected=arg; if (section==='comercial') render(); else location.hash='comercial'; return; }
    if (action==='invoice-example'&&writable()) { invoiceText=INVOICE_XML; invoice=extractInvoice(INVOICE_XML,true); }
    if (action==='invoice-download') saveFile('Factura-demo-FV-2026-041.xml',INVOICE_XML,'application/xml');
    if (action==='supplier-example'&&writable()) supplier={...supplier, name:'Operaciones DEMO SAS',taxId:'900000086',bank:'Certificado DEMO-086',docs:Object.fromEntries(SUPPLIER_DOCS[supplier.type].map(x=>[x,'Ejemplo ficticio']))};
    if (action==='bank-approve'&&role==='Gerencia') {
      const row=data.suppliers.find(x=>x.taxId===arg);
      if (row&&!row.approved) {row.approved=true; save('Datos bancarios aprobados en simulación',arg);}
    }
    if (action==='request-block'||action==='request-contractor') {
      if (action==='request-contractor'&&!data.contractorRequests.includes(arg)) data.contractorRequests.push(arg);
      save('Solicitud de actualización simulada',arg);
      message='Solicitud registrada para el responsable. No se envió un mensaje externo.';
    }
    if (action==='summary') {save('Vista previa de resumen',channel); message='Vista previa registrada. No se envió un mensaje externo.';}
    if (action==='reset'&&confirm('¿Restablecer los datos ficticios de Process Optimizer de este navegador?')) {
      data={threshold:35,invoices:[],suppliers:[],alerts:{},blocks:{},contractorRequests:[],audit:[]};
      A_STATE.save(data); filters={}; invoice=null; chat=[]; message='Proyecto A restablecido.';
    }
    render();
  });
  root.addEventListener('submit',event=>{
    const form=event.target;
    event.preventDefault();
    const fields=new FormData(form);
    message='';
    try {
      if (form.id==='threshold'&&['Gerencia','Administrador'].includes(role)) {
        const value=Number(fields.get('value'));
        if (!Number.isInteger(value)||value<0||value>100) throw new Error('Ingresa un margen de 0 a 100%.');
        data.threshold=value; save('Umbral de margen actualizado','A06');
      }
      if (form.getAttribute('id')==='invoice-review') saveInvoice(form);
      if (form.id==='supplier'&&writable()) {
        readSupplier(form);
        if (!SUPPLIER_DOCS[supplier.type].every(label=>supplier.docs[label])) throw new Error('Faltan soportes del checklist.');
        if (data.suppliers.some(row=>row.taxId===supplier.taxId)||['900000041','900000027'].includes(supplier.taxId)) throw new Error('Ya existe un contacto con esta identificación.');
        data.suppliers.push({...supplier,approved:false}); save('Contacto preparado',supplier.taxId);
        supplier={type:'Persona jurídica',docs:{},taxId:'',name:'',bank:''};
        message='Contacto preparado en simulación. La certificación bancaria requiere aprobación de Gerencia.';
      }
      if (form.classList.contains('alert-form')) {
        const row=alerts().find(x=>x[0]===form.dataset.id);
        if (!row) return;
        const status=fields.get('status'), owner=trim(fields.get('owner')), note=trim(fields.get('note'));
        if (status==='Resuelta'&&!note) throw new Error('Indica la evidencia o decisión que permite cerrar la alerta.');
        data.alerts[row[0]]={status,owner,note};
        save(`Alerta ${status.toLowerCase()} · ${owner}${note?' · '+note:''}`,row[0]);
      }
      if (form.id==='assistant') {
        const question=trim(fields.get('question'));
        if (question) chat.push(['Tú',question],['NOVUS · simulación',answer(question)+' Corte: '+date+'.']);
      }
      if (form.id==='knowledge') knowledge=trim(fields.get('query'));
    } catch(error) { message=error.message; }
    render();
  });
  moduleNav(NAV,render);
}
