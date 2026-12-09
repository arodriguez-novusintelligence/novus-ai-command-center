import io
from base64 import b64encode
import os
import unittest
from zipfile import ZipFile

from fastapi.testclient import TestClient
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font

os.environ['DEMO_PUBLIC_ACCESS'] = 'true'
from app import app
from energos.odoo import MockOdooGateway


class EnergosTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_domain_routes(self):
        for route in ['/', '/a', '/b', '/interoperabilidad', '/demo-clasica', '/energos/common.js']:
            with self.subTest(route=route):
                self.assertEqual(self.client.get(route).status_code, 200)
        self.assertEqual(self.client.get('/energos/routes.py').status_code, 404)

    def test_missing_and_duplicate_slots_block_export(self):
        slot = {'number': 1, 'label': 'Requisito de prueba', 'status': 'aceptada'}
        for slots in [[slot], [slot, slot]]:
            data = {'order': 'MW-TEST', 'client': 'ZTE', 'size': 2, 'slots': slots}
            self.assertEqual(self.client.post('/api/b/documents', json=data).status_code, 409)

    def test_workbook_contains_mapped_image_and_literal_text(self):
        data = {
            'order': 'MW-TEST', 'client': 'ZTE', 'size': 2,
            'slots': [
                {'number': 1, 'label': '=SUM(1,2)', 'status': 'aceptada'},
                {'number': 2, 'label': 'Excepción autorizada', 'status': 'no aplica'},
            ],
        }
        response = self.client.post('/api/b/documents', json=data)
        self.assertEqual(response.status_code, 200)
        with ZipFile(io.BytesIO(response.content)) as xlsx:
            self.assertEqual(len([name for name in xlsx.namelist() if name.startswith('xl/media/')]), 1)
        workbook = load_workbook(io.BytesIO(response.content))
        sheet = workbook['Evidencias']
        self.assertEqual(sheet['B24'].value, '=SUM(1,2)')
        self.assertEqual(sheet['B24'].data_type, 's')
        self.assertEqual(sheet['C25'].value, 'no aplica')
        anchor = sheet._images[0].anchor._from
        self.assertEqual((anchor.col, anchor.row), (3, 23))

    def test_uploaded_template_retains_content_and_anchor(self):
        buffer = io.BytesIO()
        workbook = Workbook()
        workbook.active.title = 'Cliente'
        workbook.active['A1'] = 'Formato original'
        workbook.active['A1'].font = Font(bold=True)
        workbook.save(buffer)
        data = {
            'order': 'MW-TEST', 'client': 'ZTE', 'size': 1,
            'slots': [{'number': 1, 'label': 'Marquilla', 'status': 'aceptada'}],
            'template': b64encode(buffer.getvalue()).decode(), 'sheet': 'Cliente', 'anchor': 'F22',
        }
        response = self.client.post('/api/b/documents', json=data)
        self.assertEqual(response.status_code, 200)
        worksheet = load_workbook(io.BytesIO(response.content))['Cliente']
        self.assertEqual(worksheet['A1'].value, 'Formato original')
        self.assertTrue(worksheet['A1'].font.bold)
        anchor = worksheet._images[0].anchor._from
        self.assertEqual((anchor.col, anchor.row), (5, 21))

    def test_completed_release_note_is_pdf(self):
        data = {
            'order': 'MW-TEST', 'client': 'ZTE', 'size': 1,
            'slots': [{'number': 1, 'label': 'ODU', 'status': 'aceptada'}],
        }
        response = self.client.post('/api/b/release-note', json=data)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.content.startswith(b'%PDF-'))
        self.assertIn('Acta-MW-TEST.pdf', response.headers['Content-Disposition'])

    def test_mock_odoo_projects_fields_and_paginates(self):
        gateway = MockOdooGateway({'sale.order': [
            {'id': 7, 'name': 'SO007', 'secret': 'ficticio'},
            {'id': 2, 'name': 'SO002'}, {'id': 5, 'name': 'SO005'},
        ]})
        result = gateway.search_read('sale.order', ['name'], after_id=2)
        self.assertEqual(result, [{'id': 5, 'name': 'SO005'}, {'id': 7, 'name': 'SO007'}])

    def test_rejects_non_pdf_and_oversized_pdf(self):
        self.assertEqual(self.client.post('/api/a/pdf-text', content=b'invalid').status_code, 422)
        self.assertEqual(self.client.post('/api/a/pdf-text', content=b'x' * (2**20 + 1)).status_code, 413)


if __name__ == '__main__':
    unittest.main()
