"""Errores de negocio. Los servicios los lanzan sin saber de HTTP; main.py los traduce a
respuestas con el código y el mensaje correspondientes."""


class ErrorDeNegocio(Exception):
    status = 400
    headers: dict[str, str] | None = None

    def __init__(self, mensaje: str):
        super().__init__(mensaje)
        self.mensaje = mensaje


class NoEncontrado(ErrorDeNegocio):
    status = 404


class NoAutorizado(ErrorDeNegocio):
    status = 401
    headers = {"WWW-Authenticate": "Bearer"}


class Prohibido(ErrorDeNegocio):
    status = 403


class Conflicto(ErrorDeNegocio):
    status = 409


class DatosInvalidos(ErrorDeNegocio):
    status = 422
