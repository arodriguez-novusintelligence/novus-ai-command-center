import {root, escape as e, title, card, table, plain, button, options, metrics, state, moduleNav, addAudit, auditTable} from './common.js';

const NAV=[
  ['operaciones','Operaciones'],['whatsapp','WhatsApp AI'],['revision','Revisión humana'],
  ['plantillas','Clientes y plantillas'],['informes','Site Folder y cierre'],['conocimiento','Conocimiento'],['auditoria','Auditoría'],
];
const ROLES=['Documentador','Coordinador','Técnico','Administrador'];
const LABELS=['Vista general del sitio','Identificación de equipo','Montaje y fijación','Cableado y trayectoria','Verificación de instalación','Estado final'];
const SAMPLE={
  139:{label:'Aterrizaje de ODU al barraje',rule:'Cable verde, terminal y conexión al barraje visibles.'},
  140:{label:'Marquilla del enlace',rule:'Identificación legible. La dimensión física requiere una referencia de escala.'},
};
const DEFAULT_TEMPLATE={client:'ZTE / Claro',project:'Enlaces microondas',activity:'Instalación MW',name:'Site Folder microondas',version:1,format:'Excel',sheet:'Evidencias',anchor:'D24',size:150,rule:'Identificar equipo, ubicación y detalle requerido.'};

function makeOrder(id,template,technician,seed=false) {
  return {id,template:{...template},technician,released:false,document:null,messages:seed?[
    ['NOVUS','Tienes asignada la instalación MW-0285. El informe requiere 150 evidencias.'],
    ['NOVUS','Hay 138 evidencias aceptadas, 5 por corregir y 7 sin recibir.'],
  ]:[],seen:{},slots:Array.from({length:template.size},(_,i)=>{
    const number=i+1, specific=seed?SAMPLE[number]:null;
    const label=specific?.label||(seed ? `${LABELS[i%LABELS.length]} · equipo ${Math.floor(i/6)+1} · extremo ${i%2?'B':'A'}` : `${template.activity} · requisito ${number}`);
    const status=seed&&number<=138?'aceptada':seed&&number<=143?'rechazada':'pendiente';
    return {number,label,rule:specific?.rule||template.rule,status,
      reason:status==='rechazada'?(number===139?'No se observa claramente la conexión al barraje.':'La evidencia inicial no cumple el requisito.'):'',
      attempts:status==='pendiente'?0:1};
  })};
}
const initial = ()=>({templates:[DEFAULT_TEMPLATE], orders:[makeOrder('MW-0285',DEFAULT_TEMPLATE,'Diana Torres',true)],audit:[]});
const storage=state('novus.energos.b.v1',initial);
const counts=order=>order.slots.reduce((acc,slot)=>{acc[slot.status]=(acc[slot.status]||0)+1;return acc;},{});
const complete=order=>order.slots.every(slot=>slot.status==='aceptada'||slot.status==='no aplica');
const pending=order=>order.slots.filter(slot=>!['aceptada','no aplica'].includes(slot.status));
const ESCALATED='revisión';
const REASONS={good:'La ilustración de prueba cumple la regla visible.',partial:'La foto no permite observar la conexión al barraje.',unclear:'No hay detalles suficientes para asignar o validar la evidencia.'};
const rowsFor=order=>order.slots.map(slot=>[slot.number,slot.label,slot.status,slot.attempts,slot.reason,`${order.template.sheet}!${order.template.anchor.replace(/\d+$/,n=>Number(n)+slot.number-1)}`]);

function logMessage(order,actor,text) {
  order.messages.push([actor,text]);
  order.messages.splice(0,Math.max(0,order.messages.length-80));
}

export function mountDocuments() {
  let data=storage.load(), current=data.orders[0].id, role='Documentador', section=NAV[0][0];
  let filter='Pendientes y correcciones', notice='', selection=139;
  let draftTemplate=null, templateFile=null;
  const order=()=>data.orders.find(row=>row.id===current)||data.orders[0];
  const reviewer=()=>['Documentador','Coordinador','Administrador'].includes(role);
  const coordinator=()=>['Coordinador','Administrador'].includes(role);
  const technicianAccess=row=>role!=='Técnico'||row.technician==='Diana Torres';
  const save=(action,source)=>{addAudit(data.audit,role,action,source);storage.save(data);};
  function recordFixture(slot,kind,duplicate=false) {
    const row=order();
    if (!technicianAccess(row)||row.released) return false;
    const evidenceId=`demo-${slot.number}-${kind}`;
    if (duplicate||row.seen[evidenceId]) {
      logMessage(row,'NOVUS',`Duplicado de requisito ${slot.number}. El contador permanece igual.`);
      save('Duplicado ignorado',row.id+' / '+slot.number);
      return false;
    }
    if (['aceptada','no aplica'].includes(slot.status)) {
      logMessage(row,'NOVUS',`El requisito ${slot.number} ya está cerrado. Se conserva la evidencia anterior.`);
      return false;
    }
    row.seen[evidenceId]=true;
    slot.attempts++;
    slot.status=kind==='good'?'aceptada':kind==='partial'?'rechazada':ESCALATED;
    slot.reason=kind==='partial'&&slot.number!==139?'La imagen de ejemplo no permite verificar el detalle requerido.':REASONS[kind];
    const visibleMessage=`#${slot.number} · ${slot.label} · ${slot.status}. ${slot.reason}`;
    logMessage(row,'Técnico',`Archivo de demostración para #${slot.number}`);
    logMessage(row,'NOVUS',visibleMessage);
    row.document=null;
    return true;
  }
  function dashboard() {
    const row=order(), tally=counts(row);
    const status=(slot)=>filter==='Todas'||(filter==='Pendientes y correcciones'?pending(row).includes(slot):slot.status===filter);
    return metrics([['Requisitos',row.slots.length],['Aceptadas',tally.aceptada||0],['Rechazadas',tally.rechazada||0],
      ['No recibidas',tally.pendiente||0],['En revisión',tally.revisión||0],['No aplica',tally['no aplica']||0]])
      +card('Control de la orden',`<p>${e(row.template.project)} · ${e(row.technician)} · plantilla v${row.template.version}</p>
         <label>Requisitos aprobados<progress max="${row.slots.length}" value="${(tally.aceptada||0)+(tally['no aplica']||0)}"></progress></label>
         <div class="actions"><label>Filtrar por estado<select id="b-filter">${options(['Pendientes y correcciones','Todas','aceptada','rechazada','pendiente','revisión','no aplica'],filter)}</select></label></div>`
         +plain(['#','Evidencia','Estado','Intentos','Observación','Celda'],rowsFor(row).filter((_,i)=>status(row.slots[i]))));
  }
  function whatsapp() {
    const row=order(), slot=row.slots.find(x=>x.number===selection)||row.slots[0];
    const labels=row.slots.filter(x=>!['aceptada','no aplica'].includes(x.status)||x.number===slot.number);
    return card('WhatsApp AI · simulador de campo',`<div class="chat">${row.messages.map(([actor,text])=>`<p><b>${e(actor)}</b><br>${e(text)}</p>`).join('')||'<p>Sin mensajes. Selecciona una evidencia de prueba.</p>'}</div>
      <form class="actions" id="b-message"><label>Mensaje al documentador<input name="message" maxlength="160" placeholder="¿Cuántas fotos me faltan?" required></label><button ${row.released?'disabled':''}>Enviar texto simulado</button>${button('Enviar audio de ejemplo','audio','',row.released)}</form>`
      +`<div class="actions"><label>Seleccionar requisito<select id="b-slot">${labels.map(x=>`<option value="${x.number}" ${x.number===slot.number?'selected':''}>#${x.number} · ${e(x.label)}</option>`).join('')}</select></label></div>
      <div class="actions">${button('Enviar foto incompleta','fixture','partial',row.released)}${button('Enviar foto correcta','fixture','good',row.released)}${button('Enviar foto ambigua','fixture','unclear',row.released)}${button('Reenviar duplicado','fixture','duplicate',row.released)}${button('Enviar lote de pendientes fuera de orden','batch','',row.released||!pending(row).length)}</div>
      <p class="muted">Los envíos usan ilustraciones precalificadas para demostrar decisiones de Vision AI. No se envían mensajes ni se certifican instalaciones.</p>`)
      +card('Criterio y ejemplo de referencia',`<p><b>${e(slot.label)}</b> · ${e(slot.rule)}</p><img width="160" height="76" src="/api/b/fixtures/${slot.number}" alt="Ilustración de prueba del requisito ${slot.number}">`);
  }
  function reviews() {
    const row=order();
    if (!reviewer()) return card('Acceso restringido','<p>La revisión está asignada al documentador y al coordinador.</p>');
    return card('Bandeja de excepciones',table(['Requisito','Estado','Observación','Acción'],pending(row).map(slot=>[
      e(slot.number+' · '+slot.label),e(slot.status),e(slot.reason||'Sin archivo recibido'),
      `<form class="review-form" data-slot="${slot.number}"><label>Decisión<select name="status">${options(coordinator()?['revisión','aceptada','rechazada','no aplica']:['revisión','aceptada','rechazada'],'revisión')}</select></label>
        <label>Justificación<input name="reason" maxlength="160" required></label>
        <button ${row.released?'disabled':''}>Registrar decisión</button></form>`,
    ]))+'<p class="muted">La decisión «no aplica» requiere Coordinación. El control documental no condiciona la retirada de un sitio inseguro.</p>');
  }
  function builder() {
    return card('Project Builder',`<p>Incluye una plantilla inicial sin informes históricos. Define la primera regla y el catálogo de requisitos.</p>
      <form id="b-builder">
      <div class="filters">
        <label>Cliente<input name="client" maxlength="80" placeholder="Virtu / Fiscalía" required value="${e(draftTemplate?.client)}"></label>
        <label>Proyecto<input name="project" maxlength="80" placeholder="Infraestructura Wi-Fi" required value="${e(draftTemplate?.project)}"></label>
        <label>Tipo de actividad<input name="activity" maxlength="60" placeholder="Instalación Wi-Fi" required value="${e(draftTemplate?.activity)}"></label>
        <label>Nombre de plantilla<input name="name" maxlength="80" required value="${e(draftTemplate?.name)}"></label>
        <label>Formato de referencia<select name="format">${options(['Excel','Word','PDF'],draftTemplate?.format||'Excel')}</select></label>
        <label>Plantilla de referencia<input id="b-template-file" type="file" accept=".xlsx,.docx,.pdf"></label>
        <label>Hoja XLSX<input name="sheet" maxlength="31" value="${e(draftTemplate?.sheet||'Evidencias')}" required></label>
        <label>Celda inicial<input name="anchor" maxlength="5" pattern="[A-Za-z]{1,2}[1-9][0-9]{0,2}" value="${e(draftTemplate?.anchor||'D24')}" required></label>
        <label>Requisitos<input name="size" type="number" min="1" max="150" value="${draftTemplate?.size||5}" required></label>
        <label>Regla inicial<input name="rule" maxlength="150" required placeholder="Debe verse el identificador del equipo" value="${e(draftTemplate?.rule)}"></label>
        <label>Técnico asignado<select name="technician">${options(['Diana Torres','Miguel Soto'],draftTemplate?.technician||'Diana Torres')}</select></label>
      </div>
      <p class="muted">${e(templateFile?.name||'Sin archivo de referencia.')}</p><p class="muted">Adjunta una plantilla ficticia de hasta 250 KB. El XLSX se puede rellenar en la hoja indicada. Word y PDF se registran como referencia para el formato de origen.</p>
      <div class="actions">${button('Probar alta Virtu / Fiscalía','client-example','',!coordinator())}<button class="primary" ${coordinator()?'':'disabled'}>Aprobar plantilla y asignar orden</button></div></form>`)
      +card('Plantillas versionadas',plain(['Cliente','Proyecto','Plantilla','Versión','Referencia','Requisitos'],data.templates.map(t=>[t.client,t.project,t.name,t.version,t.fileName||t.format,t.size])));
  }
  function documents() {
    const row=order();
    return card('Site Folder',`<p>${e(row.id)} · ${e(row.template.name)} · plantilla v${row.template.version}</p>
      <p>${complete(row)?'Expediente completo.':'Cierre bloqueado: '+pending(row).length+' requisitos sin resolver.'}</p>
      <p>${row.released?'Cierre documental aprobado en simulación.':row.document?'Documento generado · versión '+row.document.version:'Sin documento generado.'}</p>
      <div class="actions">${button('Generar y descargar XLSX','export','',!reviewer()||!complete(row))}
      ${button('Aprobar cierre documental','release','',!coordinator()||!complete(row)||!row.document||row.released)}
      ${button('Descargar acta PDF','release-note','',!reviewer()||!row.released)}</div>
      <details><summary>Vista previa del mapeo</summary>${plain(['#','Evidencia','Estado','Intentos','Observación','Ubicación'],rowsFor(row).slice(0,8))}</details>
      <p class="muted">El XLSX contiene ilustraciones de referencia y conserva el mapeo de la plantilla de demostración.</p>`);
  }
  const views={
    operaciones:dashboard,whatsapp,revision:reviews,plantillas:builder,informes:documents,
    conocimiento:()=>card('Referencias de validación',plain(['Referencia','Validación','Criterio'],Object.entries(SAMPLE).map(([id,ref])=>[id,ref.label,ref.rule]))+'<p class="muted">WhatsApp recibe evidencias cuando hay conexión. El servidor no puede validar fotografías que aún no se han entregado.</p>'),
    auditoria:()=>card('Auditoría del navegador',auditTable(data.audit.filter(x=>role!=='Técnico'||x.role==='Técnico'))+button('Restablecer solo Proyecto B','reset','',!coordinator())),
  };
  function render(tab=section) {
    section=tab;
    if (!technicianAccess(order())) current=data.orders.find(technicianAccess)?.id || data.orders[0].id;
    const row=order();
    root.innerHTML=title(NAV.find(x=>x[0]===tab)[1],'Document Intelligence · WhatsApp y Vision AI simulados · Proyecto independiente')
      +`<div class="filters"><label>Orden de trabajo<select id="b-order">${options(data.orders.filter(technicianAccess).map(x=>x.id),row.id)}</select></label>
        <label>Rol de demostración<select id="b-role">${options(ROLES,role)}</select></label></div>`
      +(notice?`<p class="notice" role="status">${e(notice)}</p>`:'')+views[tab]();
    const chat=root.querySelector('.chat');
    if (chat) chat.scrollTop=chat.scrollHeight;
  }
  root.addEventListener('change',async event=>{
    const {id,value}=event.target;
    if (id==='b-template-file') {
      const file=event.target.files[0];
      if (!file) return;
      if (!/\.(xlsx|docx|pdf)$/i.test(file.name)||file.size>250*1024) {
        notice='Selecciona una plantilla XLSX, DOCX o PDF ficticia de hasta 250 KB.';
        event.target.value='';
      } else {
        const bytes=new Uint8Array(await file.arrayBuffer());
        const binary=Array.from(bytes,byte=>String.fromCharCode(byte)).join('');
        templateFile={name:file.name,xlsx:/\.xlsx$/i.test(file.name)?btoa(binary):null};
        notice='Archivo de referencia seleccionado.';
      }
      draftTemplate=Object.fromEntries(new FormData(event.target.form));
      render();
      return;
    }
    notice='';
    if (id==='b-order') {current=value; selection=pending(order())[0]?.number||1;}
    else if (id==='b-role') role=value;
    else if (id==='b-slot') selection=Number(value);
    else if (id==='b-filter') filter=value;
    else return;
    render();
  });
  async function exportFile(target,row,acta=false) {
    if (!reviewer()||!complete(row)||(acta&&!row.released)) return;
    target.disabled=true;
    const snapshot=JSON.stringify(row.slots);
    const response=await fetch(acta?'/api/b/release-note':'/api/b/documents',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      order:row.id, client:row.template.client, size:row.slots.length,
      sheet:row.template.sheet, anchor:row.template.anchor, template:acta?null:row.template.fileData, slots:row.slots.map(({number,label,status})=>({number,label,status})),
    })});
    if (!response.ok) {
      const detail=(await response.json()).detail;
      throw new Error(typeof detail==='string'?detail:'No se pudo generar el documento.');
    }
    if (snapshot!==JSON.stringify(row.slots)) throw new Error('Las evidencias cambiaron durante la exportación. Genera el informe de nuevo.');
    const url=URL.createObjectURL(await response.blob());
    const link=document.createElement('a');
    link.href=url; link.download=acta?`Acta-${row.id}.pdf`:`Site-Folder-${row.id}.xlsx`; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    if (acta) {
      save('Acta PDF descargada',row.id);
      notice='Acta PDF descargada.';
      return;
    }
    row.document={version:(row.document?.version||0)+1,generatedAt:new Date().toISOString()};
    save('Site Folder XLSX generado',row.id);
    notice='Archivo XLSX descargado.';
  }
  root.addEventListener('click',async event=>{
    const target=event.target.closest('button[data-action]');
    if (!target) return;
    event.preventDefault();
    const {action,arg}=target.dataset, row=order();
    notice='';
    try {
      if (action==='fixture'&&!row.released) {
        const slot=row.slots.find(x=>x.number===selection)||row.slots[0];
        if (arg==='duplicate'&&!Object.keys(row.seen).some(id=>id.startsWith(`demo-${slot.number}-`))) throw new Error('Envía primero una evidencia para este requisito.');
        if (recordFixture(slot,arg==='duplicate'?'good':arg,arg==='duplicate')) save('Evidencia '+slot.status,row.id+' / '+slot.number);
        else storage.save(data);
      }
      if (action==='batch'&&!row.released) {
        const slots=pending(row).reverse();
        const accepted=slots.filter(slot=>recordFixture(slot,'good')).length;
        logMessage(row,'NOVUS',`Lote fuera de orden: ${accepted} requisitos actualizados sin duplicar registros.`);
        save('Lote de evidencias simulado',row.id);
      }
      if (action==='audio'&&!row.released) {
        logMessage(row,'Técnico','Audio de ejemplo · transcripción simulada: «¿Qué evidencias faltan?»');
        logMessage(row,'NOVUS',`Faltan ${pending(row).length} requisitos. Consulta la lista en Operaciones.`);
        save('Audio de demostración',row.id);
      }
      if (action==='client-example'&&coordinator()) draftTemplate={client:'Virtu / Fiscalía',project:'Infraestructura Wi-Fi',activity:'Instalación Wi-Fi',name:'Plantilla Wi-Fi inicial',format:'Excel',size:5,rule:'Identificador del punto de acceso y fijación visibles.',technician:'Miguel Soto'};
      if (action==='export'||action==='release-note') await exportFile(target,row,action==='release-note');
      if (action==='release'&&coordinator()&&complete(row)&&row.document&&!row.released) {
        row.released=true; save('Cierre documental aprobado',row.id);
        notice='Cierre documental aprobado. La facturación se gestiona por separado.';
      }
      if (action==='reset'&&coordinator()&&confirm('¿Restablecer solo la información ficticia de Document Intelligence?')) {
        data=initial();storage.save(data);current=data.orders[0].id;selection=139;notice='Proyecto B restablecido.';
      }
    } catch (error) { notice=error.message; }
    render();
  });
  root.addEventListener('submit',event=>{
    event.preventDefault();
    const row=order(), form=event.target, fields=new FormData(form);
    notice='';
    if (form.id==='b-builder'&&coordinator()) {
      const t=Object.fromEntries([...fields].map(([key,value])=>[key,value.trim()]));
      t.size=Number(t.size);
      if (!Number.isInteger(t.size)||t.size<1||t.size>150||!t.client||!t.name||!t.rule) return;
      t.anchor=t.anchor.toUpperCase();
      if (!/^(?:[D-Z]|[A-Z]{2})[1-9][0-9]{0,2}$/.test(t.anchor)) {
        notice='Selecciona una celda válida desde la columna D.';
        render();
        return;
      }
      t.fileName=templateFile?.name;
      t.fileData=templateFile?.xlsx;
      t.version=1+Math.max(0,...data.templates.filter(x=>x.client===t.client&&x.project===t.project&&x.name===t.name).map(x=>x.version));
      data.templates.push(t);
      const newOrder=makeOrder('DI-'+String(data.orders.length+1).padStart(4,'0'),t,t.technician);
      data.orders.push(newOrder);current=newOrder.id;selection=1;draftTemplate=null;templateFile=null;
      save('Plantilla aprobada y orden asignada',newOrder.id);
      notice='Cliente y orden disponibles sin histórico documental.';
    }
    if (form.id==='b-message'&&!row.released) {
      const description=String(fields.get('message')).trim();
      if (!description) return;
      logMessage(row,'Técnico',description);
      const todo=pending(row);
      const response=/falt|pendien|cu[aá]nt/i.test(description)
        ? `Pendientes ${todo.length}/${row.slots.length}. ${todo.slice(0,12).map(x=>`#${x.number} ${x.label}`).join(' · ')}`
        : 'Indica el requisito de la orden para asociar una evidencia de prueba.';
      logMessage(row,'NOVUS',response);
      save('Mensaje simulado',row.id);
    }
    if (form.classList.contains('review-form')&&reviewer()&&!row.released) {
      const slot=pending(row).find(x=>x.number===Number(form.dataset.slot));
      const decision=fields.get('status'), reason=String(fields.get('reason')).trim();
      if (!slot||!reason||!['aceptada','rechazada','revisión','no aplica'].includes(decision)||(decision==='no aplica'&&!coordinator())) return;
      if (decision==='aceptada'&&!slot.attempts) {
        notice='Primero recibe una evidencia antes de aceptarla manualmente.';
      } else {
        slot.status=decision;slot.reason=reason;row.document=null;
        save('Revisión humana · '+decision,row.id+' / '+slot.number);
      }
    }
    render();
  });
  moduleNav(NAV,render);
}
