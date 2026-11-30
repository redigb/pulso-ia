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


def nuevo_refresh_token() -> tuple[str, str]:
    """Devuelve (token para la cookie, hash SHA-256 en hex para la BD)."""
    token = secrets.token_urlsafe(32)
    return token, hash_refresh_token(token)


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
