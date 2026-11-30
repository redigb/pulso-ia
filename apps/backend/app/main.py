"""Punto de entrada: arma la app con los módulos del prototipo.

    auth       → login, sesiones y roles
    alertas    → lista semanal priorizada y ficha por contrato
    gestiones  → contacto, acuerdo + seguimiento (Sarai), soporte técnico (Yhoy)
    politicas  → reglas Lego para ajustar la priorización (Y4)
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.db import Conn, abrir_pool, cerrar_pool
from app.core.errores import ErrorDeNegocio
from app.modulos.alertas.router import router as alertas_router
from app.modulos.auth.router import router as auth_router
from app.modulos.gestiones.router import router as gestiones_router
from app.modulos.politicas.router import router as politicas_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    abrir_pool(get_settings().database_url)
    yield
    cerrar_pool()


app = FastAPI(
    title="Millennium · API de alertas de cobranza",
    description="Lista de alertas semanales y ficha por contrato. Flujo completo en apps/backend/README.md.",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_lista,
    allow_credentials=True,  # la cookie del refresh token
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(ErrorDeNegocio)
def _error_de_negocio(_: Request, exc: ErrorDeNegocio) -> JSONResponse:
    return JSONResponse(status_code=exc.status, content={"detail": exc.mensaje}, headers=exc.headers)


app.include_router(auth_router)
app.include_router(alertas_router)
app.include_router(gestiones_router)
app.include_router(politicas_router)


@app.get("/salud", tags=["salud"])
def salud(conn: Conn):
    conn.execute("SELECT 1")
    return {"ok": True}
