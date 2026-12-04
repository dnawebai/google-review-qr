"""Vercel Python function adapter for the shared QR generator."""
from app import application

def app(environ, start_response):
    return application(dict(environ, PATH_INFO="/api/qr"), start_response)
