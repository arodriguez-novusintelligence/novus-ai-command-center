const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
    headless: true,
  });
  const errors = [];
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    page.on('pageerror', error => errors.push(error.message));
    const base = process.env.DEMO_TEST_URL || 'http://127.0.0.1:8894';
    const button = name => page.getByRole('button', { name, exact: true });
    const text = value => page.getByText(value, { exact: false }).first().waitFor();
    await page.goto(base);
    await text('NOVUS Enterprise Intelligence');

    await page.goto(base + '/a#finanzas');
    await text('35 % → 25 %');
    await page.locator('[data-filter=client]').selectOption('ZTE');
    assert.equal(await page.locator('tbody tr').count(), 1);
    await button('Ver origen').click();
    await text('ANA-0285');
    await page.goto(base + '/a#contabilidad');
    await button('Cargar factura XML de ejemplo').click();
    await button('Revisar y crear borrador simulado').click();
    await text('Borrador simulado preparado');
    await button('Revisar y crear borrador simulado').click();
    await text('Duplicado detectado');
    await page.goto(base + '/a#proveedores');
    await button('Cargar soportes de ejemplo').click();
    await button('Preparar contacto simulado').click();
    await text('Pendiente de aprobación bancaria');
    await page.locator('#role-a').selectOption('Contabilidad');
    assert.equal(await button('Aprobar datos bancarios').isDisabled(), true);
    await page.locator('#role-a').selectOption('Gerencia');
    await button('Aprobar datos bancarios').click();
    await text('Contacto aprobado · simulado');
    await page.goto(base + '/a#alertas');
    await text('Margen inferior al objetivo');
    const firstAlert = page.locator('.alert-form').first();
    await firstAlert.locator('[name=status]').selectOption('En seguimiento');
    await firstAlert.locator('[name=note]').fill('Revisar compras comprometidas.');
    await firstAlert.getByRole('button', {name:'Guardar'}).click();
    await page.goto(base + '/a#gobernanza');
    await text('Revisar compras comprometidas.');

    await page.goto(base + '/b');
    assert.deepEqual(await page.locator('.metric b').allTextContents(), ['150','138','5','7','0','0']);
    await page.goto(base + '/b#informes');
    assert.equal(await button('Generar y descargar XLSX').isDisabled(), true);
    await page.goto(base + '/b#whatsapp');
    await button('Enviar foto incompleta').click();
    await text('no permite observar la conexión');
    await button('Enviar foto correcta').click();
    await text('ilustración de prueba cumple');
    await button('Reenviar duplicado').click();
    await text('El contador permanece igual');
    await button('Enviar lote de pendientes fuera de orden').click();
    await page.goto(base + '/b');
    assert.deepEqual(await page.locator('.metric b').allTextContents(), ['150','150','0','0','0','0']);
    await page.reload();
    assert.equal((await page.locator('.metric b').allTextContents())[1], '150');
    await page.goto(base + '/b#informes');
    const download = page.waitForEvent('download');
    await button('Generar y descargar XLSX').click();
    const xlsx = await download;
    assert.equal(xlsx.suggestedFilename(), 'Site-Folder-MW-0285.xlsx');
    assert.equal(await xlsx.failure(), null);
    await page.locator('#b-role').selectOption('Coordinador');
    await button('Aprobar cierre documental').click();
    await text('Cierre documental aprobado');
    const pdfDownload = page.waitForEvent('download');
    await button('Descargar acta PDF').click();
    assert.equal((await pdfDownload).suggestedFilename(), 'Acta-MW-0285.pdf');
    await page.goto(base + '/b#plantillas');
    await page.locator('#b-role').selectOption('Coordinador');
    await button('Probar alta Virtu / Fiscalía').click();
    await button('Aprobar plantilla y asignar orden').click();
    await text('sin histórico documental');

    await page.goto(base + '/interoperabilidad');
    assert.equal(await button('Simular orden de trabajo').isDisabled(), true);
    await page.getByRole('checkbox').check();
    await button('Simular orden de trabajo').click();
    assert.equal(JSON.parse(await page.locator('#event').textContent()).schemaVersion, 1);
    await page.goto(base + '/a#contabilidad');
    await text('FV-2026-041');
    assert.deepEqual(errors, []);
    console.log('Chrome E2E: A, B, permisos, reinicio de página, XLSX e independencia verificados.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
