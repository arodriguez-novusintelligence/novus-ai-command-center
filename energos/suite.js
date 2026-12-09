import { mountProcess } from './process.js';
import { mountDocuments } from './documents.js';

import {root, title, card, button} from './common.js';

function hub() {
  root.innerHTML = `<div class="hero"><h1>NOVUS Enterprise Intelligence</h1><p>Optimización empresarial y documental para Energos Tech.</p></div>
    <div class="split">
      ${card('A · Process Optimizer', '<p>Primera implementación. Sigue la salud financiera, el ciclo comercial y las operaciones sobre una réplica ficticia de Odoo 15.</p><a class="button primary" href="/a">Abrir centro ejecutivo</a>')}
      ${card('B · Document Intelligence', '<p>Controla evidencias, simula conversaciones de campo y genera un Site Folder a partir de requisitos aprobados.</p><a class="button primary" href="/b">Abrir operaciones documentales</a>')}
    </div>
    ${card('Integración opcional', '<p>Los proyectos funcionan de forma independiente. La integración está deshabilitada al iniciar.</p><a href="/interoperabilidad">Ver intercambio simulado</a>')}`;
}

function interoperability() {
  let enabled = false;
  function show() {
    root.innerHTML = title('Interoperabilidad A/B','Prueba un intercambio de eventos versionado entre los dos proyectos.') +
      card('Adaptador de demostración', `<label class="check"><input id="bridge" type="checkbox" ${enabled?'checked':''}>Activar intercambio simulado en esta pantalla</label>
        <div class="actions">${button('Simular orden de trabajo','preview','work_order.created',!enabled)} ${button('Simular cierre aprobado','preview','document.release_approved',!enabled)}</div>
        <p class="muted">La vista previa no modifica ninguno de los proyectos ni habilita facturación.</p><pre id="event">Sin intercambio.</pre>`);
    root.querySelector('#bridge').onchange = event=>{ enabled = event.target.checked; show(); };
  }
  root.addEventListener('click', event=>{
    const action = event.target.closest('[data-action="preview"]');
    if (!enabled || !action) return;
    const type = action.dataset.arg;
    root.querySelector('#event').textContent = JSON.stringify({
      eventId:crypto.randomUUID(), schemaVersion:1, type, correlationId:crypto.randomUUID(), timestamp:new Date().toISOString(),
      source:type==='work_order.created'?'A':'B', externalIds:{project:'ZTE-0285',order:'MW-0285'}, mode:'simulation',
    },null,2);
  });
  show();
}

const route = location.pathname;
document.querySelector(`.sidebar nav a[href="${route}"]`)?.setAttribute('aria-current','page');
if (route === '/a') mountProcess();
else if (route === '/b') mountDocuments();
else if (route === '/interoperabilidad') interoperability();
else hub();
