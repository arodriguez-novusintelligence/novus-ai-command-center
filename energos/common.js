export const root = document.querySelector('#workspace');
export const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char]);
export const cop = value => 'COP $' + Math.round(value).toLocaleString('es-CO');
export const title = (name, description) => `<h1>${escape(name)}</h1><p class="lead">${escape(description)}</p>`;
export const card = (name, body) => `<section class="card"><h2>${escape(name)}</h2>${body}</section>`;
export const table = (heads, rows) => `<div class="scroll"><table><thead><tr>${heads.map(x=>`<th scope="col">${escape(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export const plain = (heads, rows) => table(heads, rows.map(row=>row.map(escape)));
export const options = (values, selected) => values.map(value=>`<option ${value===selected?'selected':''}>${escape(value)}</option>`).join('');
export const button = (label, action, arg = '', disabled = false) => `<button type="button" data-action="${escape(action)}" data-arg="${escape(arg)}" ${disabled?'disabled':''}>${escape(label)}</button>`;
export const metrics = rows=>`<div class="grid">${rows.map(([label,value])=>`<section class="card metric"><small>${escape(label)}</small><b>${escape(value)}</b></section>`).join('')}</div>`;
export const date = '5 dic 2026';
export function state(key, initial) {
  return {
    load() { try { return JSON.parse(localStorage.getItem(key)) || initial(); } catch { return initial(); } },
    save(value) { localStorage.setItem(key, JSON.stringify(value)); },
  };
}

export function moduleNav(entries, render) {
  const update = () => {
    const active = location.hash.slice(1);
    const current = entries.find(([key]) => key === active) ?? entries[0];
    document.querySelector('#module-nav').innerHTML = entries.map(([key,label]) =>
      `<a href="#${key}" ${key === current[0] ? 'aria-current="page"' : ''}>${escape(label)}</a>`).join('');
    render(current[0]);
  };
  window.addEventListener('hashchange', update);
  update();
}

export function addAudit(entries, role, action, source) {
  entries.unshift({date:new Intl.DateTimeFormat('es-CO',{timeZone:'America/Bogota', dateStyle:'short',timeStyle:'short'}).format(new Date()),role,action,source});
  entries.splice(120);
}

export const auditTable = entries => entries.length
  ? plain(['Colombia','Rol','Acción','Origen'], entries.map(x=>[x.date,x.role,x.action,x.source]))
  : '<p class="muted">Sin actividad registrada en este navegador.</p>';
