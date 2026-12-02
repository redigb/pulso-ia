from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuración desde variables de entorno o .env (ver .env.example)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    jwt_secret: str = Field(min_length=32)
    jwt_access_minutos: int = 15
    refresh_dias: int = 7
    cors_origins: str = "http://localhost:3000"
    cookie_secure: bool = True
    # Ruta de la cookie del refresh token TAL COMO LA VE EL NAVEGADOR. Si la web reenvía /api/* a
    # la API (rewrite de Vercel), el navegador llama a /api/auth/refresh → COOKIE_PATH=/api/auth.
    cookie_path: str = "/auth"
    # lax: web y API en el mismo sitio (rewrite o subdominios del mismo dominio). Recomendado.
    # none: dominios distintos; exige COOKIE_SECURE=true y Safari puede bloquearla.
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    # Horas que dura un enlace de activación o de restablecimiento de clave.
    invitacion_horas: int = Field(default=48, ge=1, le=168)
    # Swagger (/docs, /redoc, /openapi.json). En producción: false, así no se publica el mapa de la API.
    docs_habilitados: bool = True
    # Asistente que explica predicciones. Sin clave responde con la explicación local (sin LLM).
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_model_respaldo: str | None = "gemini-2.5-flash"  # si el principal está saturado

    @model_validator(mode="after")
    def _cookie_coherente(self) -> "Settings":
        if self.cookie_samesite == "none" and not self.cookie_secure:
            raise ValueError("COOKIE_SAMESITE=none exige COOKIE_SECURE=true (los navegadores la rechazan)")
        if not self.cookie_path.startswith("/"):
            raise ValueError("COOKIE_PATH debe empezar con /")
        if "*" in self.cors_lista:
            raise ValueError("CORS_ORIGINS no admite '*': con cookies, cualquier web podría leer los datos")
        return self

    @property
    def cors_lista(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
