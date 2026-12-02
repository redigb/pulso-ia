"""Punto de entrada: arma la app con los módulos del prototipo.

    auth       → login, sesiones y roles
    alertas    → lista semanal priorizada y ficha por contrato
    gestiones  → contacto, acuerdo + seguimiento (Sarai), soporte técnico (Yhoy)
    politicas  → reglas Lego para ajustar la priorización (Y4)
    usuarios   → administración de cuentas por invitación (solo admin)
    publico    → cifras agregadas sin login para la landing (sin datos de clientes)
    asistente  → explica la predicción de un contrato (Gemini o explicación local), sin datos que identifiquen
    web        → adaptador del panel: ContractAlert[] en camelCase, firma de mensajes, acuerdo y soporte
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.db import Conn, abrir_pool, cerrar_pool
from app.core.errores import ErrorDeNegocio
from app.modulos.alertas.router import router as alertas_router
from app.modulos.asistente.router import router as asistente_router
from app.modulos.auth.router import router as auth_router
from app.modulos.gestiones.router import router as gestiones_router
from app.modulos.politicas.router import router as politicas_router
from app.modulos.publico.router import router as publico_router
from app.modulos.usuarios.router import router as usuarios_router
from app.modulos.web.router import router as web_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    abrir_pool(get_settings().database_url)
    yield
    cerrar_pool()


_docs = get_settings().docs_habilitados

app = FastAPI(
    title="Pulso IA · API de alertas de cobranza",
    description="Lista de alertas semanales y ficha por contrato. Flujo completo en apps/backend/README.md.",
    version="0.3.0",
    lifespan=lifespan,
    docs_url="/docs" if _docs else None,
    redoc_url=None,
    openapi_url="/openapi.json" if _docs else None,
)

# Toda respuesta lleva datos de clientes o tokens: que nadie la guarde ni la incruste.
_CABECERAS_SEGURIDAD = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-site",
}


@app.middleware("http")
async def _cabeceras_seguridad(request: Request, call_next):
    response = await call_next(request)
    for k, v in _CABECERAS_SEGURIDAD.items():
        response.headers.setdefault(k, v)
    return response

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_lista,
    allow_credentials=True,  # la cookie del refresh token
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
def _error_de_validacion(_: Request, exc: RequestValidationError) -> JSONResponse:
    """Como el 422 por defecto, pero SIN devolver lo que se envió ("input"): así una clave o un
    token mal formados no rebotan en la respuesta (ni en logs del front o de un proxy)."""
    errores = [{k: v for k, v in e.items() if k in ("type", "loc", "msg")} for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": jsonable_encoder(errores)})


@app.exception_handler(Exception)
def _error_inesperado(_: Request, exc: Exception) -> JSONResponse:
    """Nunca devolver detalles internos (SQL, rutas, datos). El detalle queda solo en el log del servidor."""
    import logging

    logging.getLogger("pulso").exception("Error no controlado", exc_info=exc)
    # Este handler corre fuera de los middlewares: las cabeceras de seguridad se ponen aquí.
    return JSONResponse(status_code=500, content={"detail": "Error interno"}, headers=_CABECERAS_SEGURIDAD)


@app.exception_handler(ErrorDeNegocio)
def _error_de_negocio(_: Request, exc: ErrorDeNegocio) -> JSONResponse:
    return JSONResponse(status_code=exc.status, content={"detail": exc.mensaje}, headers=exc.headers)


app.include_router(auth_router)
app.include_router(alertas_router)
app.include_router(asistente_router)
app.include_router(gestiones_router)
app.include_router(politicas_router)
app.include_router(usuarios_router)
app.include_router(web_router)
app.include_router(publico_router)


@app.get("/salud", tags=["salud"])
def salud(conn: Conn):
    conn.execute("SELECT 1")
    return {"ok": True}
