from base64 import b64decode
from io import BytesIO
from pathlib import Path
from typing import Literal, Optional
from zipfile import ZipFile

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse, Response
from openpyxl import Workbook, load_workbook
from openpyxl.drawing.image import Image as SpreadsheetImage
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils.cell import coordinate_from_string, column_index_from_string
from PIL import Image, ImageDraw
from pydantic import BaseModel, Field
from pypdf import PdfReader

router = APIRouter()
DIRECTORY = Path(__file__).parent
XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
ASSETS = {'suite.css', 'suite.js', 'common.js', 'process.js', 'documents.js'}


@router.get('/')
@router.get('/a')
@router.get('/b')
@router.get('/interoperabilidad')
def suite():
    return FileResponse(DIRECTORY / 'suite.html')


@router.get('/energos/{name}')
def asset(name: str):
    if name not in ASSETS:
        raise HTTPException(404)
    return FileResponse(DIRECTORY / name)


@router.post('/api/a/pdf-text')
async def pdf_text(request: Request):
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > 1024 * 1024:
            raise HTTPException(413, 'El PDF de demostración supera 1 MB.')
        data.extend(chunk)
    if not data.startswith(b'%PDF-'):
        raise HTTPException(422, 'El archivo no tiene formato PDF.')
    # Parsing runs off the event loop. This demo accepts only small, text-based PDFs.
    from starlette.concurrency import run_in_threadpool
    return await run_in_threadpool(extract_pdf, bytes(data))


def extract_pdf(data):
    try:
        reader = PdfReader(BytesIO(data), strict=True)
        if reader.is_encrypted:
            raise ValueError('Cifrado')
        if len(reader.pages) > 15:
            raise ValueError('Demasiadas páginas')
        text = '\n'.join(page.extract_text() or '' for page in reader.pages[:3]).strip()
    except Exception:
        raise HTTPException(422, 'PDF ilegible, cifrado o fuera del límite de 15 páginas.') from None
    if not text:
        raise HTTPException(422, 'El PDF no contiene texto legible. Usa XML o un PDF con capa de texto.')
    return {'text': text[:14000]}


class Slot(BaseModel):
    number: int = Field(ge=1, le=150)
    label: str = Field(min_length=1, max_length=100)
    status: Literal['aceptada', 'no aplica']


class Export(BaseModel):
    order: str = Field(pattern=r'^[A-Z0-9-]{1,28}$')
    client: str = Field(min_length=1, max_length=80)
    size: int = Field(ge=1, le=150)
    slots: list[Slot] = Field(min_length=1, max_length=150)
    template: Optional[str] = Field(default=None, max_length=350000)
    sheet: str = Field(default='Evidencias', min_length=1, max_length=31)
    anchor: str = Field(default='D24', pattern=r'^[A-Z]{1,2}[1-9][0-9]{0,2}$')


def diagram(number):
    """Illustrated evidence fixture. It never represents a photograph received in the field."""
    image = Image.new('RGB', (160, 76), '#e4effa')
    drawing = ImageDraw.Draw(image)
    drawing.rectangle((8, 8, 152, 68), outline='#2459d3', width=2)
    if number == 139:
        drawing.rectangle((18, 19, 57, 48), fill='#173758')
        drawing.line((56, 36, 119, 51), fill='#15835e', width=4)
        drawing.rectangle((113, 48, 139, 55), fill='#9a6a2a')
        label = 'ODU / barraje'
    elif number == 140:
        drawing.rectangle((26, 19, 135, 45), fill='#173758')
        drawing.text((38, 25), 'MW-0285', fill='white')
        label = 'Marquilla'
    else:
        drawing.line((42, 44, 71, 22, 107, 44), fill='#173758', width=3)
        label = f'Evidencia {number:03d}'
    drawing.text((15, 55), label + ' / DEMO', fill='#173758')
    output = BytesIO()
    image.save(output, 'PNG')
    output.seek(0)
    return output


@router.get('/api/b/fixtures/{number}')
def fixture(number: int):
    if number < 1 or number > 150:
        raise HTTPException(404)
    return Response(diagram(number).getvalue(), media_type='image/png')


def add_literal(sheet, coordinate, value):
    cell = sheet[coordinate]
    cell.value = value
    cell.data_type = 's'


def require_complete(payload):
    if {slot.number for slot in payload.slots} != set(range(1, payload.size + 1)) or len(payload.slots) != payload.size:
        raise HTTPException(409, 'El expediente debe incluir todos los requisitos aceptados o exceptuados.')


def open_template(payload):
    try:
        binary = b64decode(payload.template, validate=True)
        with ZipFile(BytesIO(binary)) as archive:
            members = archive.infolist()
            if len(members) > 120 or sum(member.file_size for member in members) > 2**21:
                raise ValueError('Plantilla demasiado grande')
            if any('/externalLinks/' in member.filename or member.filename.endswith('vbaProject.bin') for member in members):
                raise ValueError('La plantilla incluye objetos no admitidos')
        workbook = load_workbook(BytesIO(binary), keep_links=False)
        return workbook, workbook[payload.sheet]
    except Exception:
        raise HTTPException(422, 'Plantilla XLSX incompatible o sin la hoja indicada.') from None


@router.post('/api/b/documents')
def export_site_folder(payload: Export):
    require_complete(payload)
    if payload.template:
        workbook, sheet = open_template(payload)
    else:
        workbook = Workbook()
        sheet = workbook.active
        sheet.title = payload.sheet
        sheet.append(['NOVUS · Site Folder de demostración'])
        add_literal(sheet, 'A2', f'{payload.order} · {payload.client}')
        sheet.append(['Requisito', 'Descripción', 'Estado', 'Ilustración de prueba'])
        for cell in sheet[3]:
            cell.fill = PatternFill('solid', fgColor='173758')
            cell.font = Font(color='FFFFFF', bold=True)
        for column, width in {'A': 14, 'B': 49, 'C': 18, 'D': 28}.items():
            sheet.column_dimensions[column].width = width
        sheet.freeze_panes = 'A4'
    column, first_row = coordinate_from_string(payload.anchor)
    if column_index_from_string(column) < 4:
        raise HTTPException(422, 'La columna de imágenes debe ser D o posterior.')
    if not payload.template and first_row < 4:
        raise HTTPException(422, 'El mapeo debe comenzar en la fila 4 o posterior.')
    for slot in sorted(payload.slots, key=lambda row: row.number):
        row = first_row + slot.number - 1
        if not payload.template:
            sheet.cell(row, 1, slot.number)
            add_literal(sheet, f'B{row}', slot.label)
            sheet.cell(row, 3, slot.status)
            sheet.cell(row, 2).alignment = Alignment(wrap_text=True, vertical='center')
        if slot.status == 'aceptada':
            sheet.add_image(SpreadsheetImage(diagram(slot.number)), f'{column}{row}')
            if not payload.template:
                sheet.row_dimensions[row].height = 60
    output = BytesIO()
    workbook.save(output)
    return Response(output.getvalue(), media_type=XLSX, headers={
        'Content-Disposition': f'attachment; filename="Site-Folder-{payload.order}.xlsx"',
    })


@router.post('/api/b/release-note')
def export_release_note(payload: Export):
    require_complete(payload)
    image = Image.new('RGB', (840, 620), 'white')
    drawing = ImageDraw.Draw(image)
    drawing.rectangle((0, 0, 840, 88), fill='#173758')
    drawing.text((30, 30), 'NOVUS / ENERGOS - Acta de cierre documental simulada', fill='white', font_size=20)
    accepted = sum(slot.status == 'aceptada' for slot in payload.slots)
    lines = [
        f'Orden de trabajo: {payload.order}',
        f'Cliente de demostración: {payload.client}',
        f'Requisitos cubiertos: {payload.size}',
        f'Aceptados: {accepted}    No aplica: {payload.size - accepted}',
        'Revisión simulada de Coordinación',
        'La revisión documental no habilita la facturación ni certifica la instalación.',
    ]
    for index, text in enumerate(lines):
        drawing.text((30, 126 + index * 44), text, fill='#173758', font_size=18)
    output = BytesIO()
    image.save(output, 'PDF')
    return Response(output.getvalue(), media_type='application/pdf', headers={
        'Content-Disposition': f'attachment; filename="Acta-{payload.order}.pdf"',
    })
