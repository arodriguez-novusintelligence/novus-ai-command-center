"""Read-only Odoo 15 transport. The demo never instantiates it."""
from dataclasses import dataclass
from typing import Protocol
from urllib.parse import urlsplit
from xmlrpc.client import ServerProxy, SafeTransport


class OdooGateway(Protocol):
    def search_read(self, model: str, fields: list[str], after_id: int = 0) -> list[dict]:
        ...


@dataclass
class MockOdooGateway:
    rows: dict[str, list[dict]]

    def search_read(self, model, fields, after_id=0):
        rows = [row for row in self.rows.get(model, []) if row['id'] > after_id]
        rows.sort(key=lambda row: row['id'])
        return [{key: row.get(key) for key in ['id', *fields]} for row in rows[:100]]


class TimeoutTransport(SafeTransport):
    def make_connection(self, host):
        connection = super().make_connection(host)
        connection.timeout = 10
        return connection


class Odoo15XmlRpcGateway:
    FIELDS = {
        'res.partner': {'name', 'vat', 'write_date'},
        'sale.order': {'name', 'state', 'amount_untaxed', 'write_date'},
        'account.move': {'name', 'move_type', 'state', 'amount_total', 'write_date'},
        'account.analytic.account': {'name', 'write_date'},
    }

    def __init__(self, base_url, db, username, api_key):
        url = urlsplit(base_url)
        if url.scheme != 'https' or not url.hostname or url.username or url.password or url.query or url.fragment:
            raise ValueError('Se requiere una URL HTTPS de Odoo.')
        self.base_url = base_url.rstrip('/')
        self.db = db
        self.api_key = api_key
        with self.proxy('common') as common:
            version = common.version()
            if version['server_version_info'][0] != 15:
                raise ValueError('Se requiere Odoo 15.')
            self.uid = common.authenticate(db, username, api_key, {})
        if not self.uid:
            raise PermissionError('Odoo rechazó la autenticación.')

    def proxy(self, endpoint):
        return ServerProxy(f'{self.base_url}/xmlrpc/2/{endpoint}', transport=TimeoutTransport())

    def search_read(self, model, fields, after_id=0):
        if model not in self.FIELDS or not set(fields) <= self.FIELDS[model]:
            raise ValueError('Modelo o campos fuera de la lista permitida.')
        with self.proxy('object') as models:
            return models.execute_kw(
                self.db, self.uid, self.api_key, model, 'search_read',
                [[['id', '>', after_id]]],
                {'fields': ['id', *fields], 'order': 'id asc', 'limit': 100},
            )
