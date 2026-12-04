"""Vercel adapter."""
from app import application

def app(environ, start_response):
    return application(dict(environ, PATH_INFO="/api/lookup"), start_response)
