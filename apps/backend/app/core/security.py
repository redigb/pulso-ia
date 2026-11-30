import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.config import get_settings

_ph = PasswordHasher()  # argon2id con parámetros por defecto
# Se verifica contra este hash cuando el email no existe, para que la respuesta tarde lo mismo.
_HASH_FALSO = _ph.hash("contraseña-inexistente-para-igualar-tiempos")

MAX_INTENTOS = 5
MINUTOS_BLOQUEO = 15
COOKIE_REFRESH = "refresh_token"
# Valor de password_hash para un usuario que aún no eligió su clave. No es un hash argon2
# válido, así que verificar_password siempre da False: no puede iniciar sesión.
PASSWORD_PENDIENTE = "!pendiente"
LARGO_MINIMO_PASSWORD = 10


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verificar_password(password_hash: str | None, password: str) -> bool:
    try:
        return _ph.verify(password_hash or _HASH_FALSO, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


def crear_access_token(usuario_id: int, rol: str) -> str:
    s = get_settings()
    ahora = datetime.now(timezone.utc)
    payload = {
        "sub": str(usuario_id),
        "rol": rol,
        "typ": "access",
        "iat": ahora,
        "ems": int(ahora.timestamp() * 1000),  # emisión en ms: "cerrar sesiones" corta aun en el mismo segundo
        "exp": ahora + timedelta(minutes=s.jwt_access_minutos),
    }
    return jwt.encode(payload, s.jwt_secret, algorithm="HS256")


def leer_access_token(token: str) -> dict:
    """Lanza jwt.PyJWTError si la firma, la expiración o el tipo no son válidos."""
    payload = jwt.decode(
        token, get_settings().jwt_secret, algorithms=["HS256"], options={"require": ["exp", "sub"]}
    )
    if payload.get("typ") != "access":
        raise jwt.InvalidTokenError("tipo de token inválido")
    return payload


def nuevo_token() -> tuple[str, str]:
    """Token aleatorio de 256 bits: (valor para el cliente, hash SHA-256 en hex para la BD).
    Lo usan los refresh tokens y los enlaces de invitación."""
    token = secrets.token_urlsafe(32)
    return token, hash_token(token)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


nuevo_refresh_token = nuevo_token
hash_refresh_token = hash_token
