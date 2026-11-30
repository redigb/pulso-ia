from fastapi import APIRouter, status

from app.core.db import Conn
from app.modulos.auth.deps import Supervisor, UsuarioActual
from app.modulos.politicas import servicio
from app.modulos.politicas.schemas import NuevaVersionIn, Piezas, Politica, PoliticaVersion

router = APIRouter(prefix="/politicas", tags=["politicas (reglas Lego)"])


@router.get("/piezas", response_model=Piezas)
def piezas(_: UsuarioActual):
    return servicio.piezas()


@router.get("/{policy_name}", response_model=Politica)
def activa(policy_name: str, conn: Conn, _: UsuarioActual):
    return servicio.activa(conn, policy_name)


@router.get("/{policy_name}/versiones", response_model=list[PoliticaVersion])
def versiones(policy_name: str, conn: Conn, _: UsuarioActual):
    return servicio.versiones(conn, policy_name)


@router.post("/{policy_name}", response_model=Politica, status_code=status.HTTP_201_CREATED)
def nueva_version(policy_name: str, body: NuevaVersionIn, conn: Conn, usuario: Supervisor):
    return servicio.nueva_version(conn, policy_name, body, usuario)
