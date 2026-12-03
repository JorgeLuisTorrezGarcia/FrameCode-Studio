from __future__ import annotations

import io
import logging
import os
import threading
import wave
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncIterator

from fastapi import FastAPI, Request, status
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from piper import PiperVoice
from pydantic import BaseModel, Field, field_validator

try:
    from piper import SynthesisConfig
except ImportError:  # pragma: no cover - compatibility across piper 1.8 builds
    from piper.config import SynthesisConfig

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("piper_tts_api")

DEFAULT_MODEL_PATH = "./models/es_MX-claude-high.onnx"
DEFAULT_CONFIG_PATH = "./models/es_MX-claude-high.onnx.json"
MAX_TEXT_LENGTH = max(1, int(os.getenv("MAX_TEXT_LENGTH", "2000")))


def _parse_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000")
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    return origins or ["http://localhost:5173", "http://localhost:3000"]


class TTSRequest(BaseModel):
    text: str = Field(
        ...,
        description="Texto en español para sintetizar a voz WAV.",
    )
    length_scale: float = Field(
        default=1.0,
        ge=0.5,
        le=2.0,
        description="Controla la velocidad de habla (>1 más lento, <1 más rápido).",
    )
    noise_scale: float = Field(
        default=0.667,
        ge=0.0,
        le=1.5,
        description="Variabilidad acústica del habla.",
    )
    noise_w_scale: float = Field(
        default=0.8,
        ge=0.0,
        le=1.5,
        description="Variabilidad de duración entre fonemas.",
    )
    volume: float = Field(
        default=1.0,
        ge=0.1,
        le=2.0,
        description="Multiplicador de volumen de salida.",
    )

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El campo 'text' no puede estar vacío.")
        if len(cleaned) > MAX_TEXT_LENGTH:
            raise ValueError(
                f"El campo 'text' excede el máximo permitido de {MAX_TEXT_LENGTH} caracteres."
            )
        return cleaned


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    model_path = Path(os.getenv("PIPER_MODEL_PATH", DEFAULT_MODEL_PATH)).resolve()
    config_path = Path(os.getenv("PIPER_CONFIG_PATH", DEFAULT_CONFIG_PATH)).resolve()

    if not model_path.is_file():
        raise FileNotFoundError(
            f"No se encontró el archivo del modelo ONNX: {model_path}. "
            "Coloca 'es_MX-claude-high.onnx' en ./models/ o ajusta PIPER_MODEL_PATH."
        )
    if not config_path.is_file():
        raise FileNotFoundError(
            f"No se encontró la configuración JSON del modelo: {config_path}. "
            "Coloca 'es_MX-claude-high.onnx.json' en ./models/ o ajusta PIPER_CONFIG_PATH."
        )

    logger.info("Cargando modelo Piper en RAM: %s", model_path.name)
    voice = PiperVoice.load(str(model_path), config_path=str(config_path))

    application.state.voice = voice
    application.state.tts_lock = threading.Lock()
    application.state.model_name = model_path.stem
    logger.info(
        "Modelo '%s' listo en memoria (sample_rate=%s Hz).",
        application.state.model_name,
        getattr(getattr(voice, "config", None), "sample_rate", "desconocido"),
    )

    try:
        yield
    finally:
        application.state.voice = None


app = FastAPI(
    title="Piper TTS Local API",
    description="Servicio REST local de síntesis de voz con Piper ONNX para React y FrameCode Studio.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_parse_cors_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
    expose_headers=["Content-Disposition", "X-Audio-Sample-Rate"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "error": "Parámetros de síntesis inválidos.",
            "details": [
                {
                    "field": ".".join(str(loc) for loc in err.get("loc", [])),
                    "message": err.get("msg", "Valor inválido"),
                }
                for err in exc.errors()
            ],
        },
    )


def _synthesize_wav_in_memory(
    voice: PiperVoice,
    lock: threading.Lock,
    payload: TTSRequest,
) -> io.BytesIO:
    wav_buffer = io.BytesIO()
    syn_config = SynthesisConfig(
        volume=payload.volume,
        length_scale=payload.length_scale,
        noise_scale=payload.noise_scale,
        noise_w_scale=payload.noise_w_scale,
        normalize_audio=True,
    )

    with lock:
        with wave.open(wav_buffer, "wb") as wav_file:
            voice.synthesize_wav(payload.text, wav_file, syn_config=syn_config)

    # El contexto wave.open ya cerró y escribió el tamaño RIFF/data antes de rebobinar.
    wav_buffer.seek(0)
    return wav_buffer


@app.get("/health")
async def health_check(request: Request) -> JSONResponse:
    voice: PiperVoice | None = getattr(request.app.state, "voice", None)
    if voice is None:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "unavailable", "error": "El modelo Piper no está cargado."},
        )

    return JSONResponse(
        status_code=status.HTTP_200_OK,
        content={
            "status": "ok",
            "model": getattr(request.app.state, "model_name", "es_MX-claude-high"),
            "sample_rate": getattr(getattr(voice, "config", None), "sample_rate", None),
        },
    )


@app.post("/tts")
async def synthesize_speech(request: Request, payload: TTSRequest) -> StreamingResponse:
    voice: PiperVoice | None = getattr(request.app.state, "voice", None)
    lock: threading.Lock | None = getattr(request.app.state, "tts_lock", None)
    if voice is None or lock is None:
        return JSONResponse(  # type: ignore[return-value]
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"error": "El servicio TTS aún no tiene el modelo cargado."},
        )

    try:
        wav_buffer = await run_in_threadpool(
            _synthesize_wav_in_memory, voice, lock, payload
        )
    except Exception:
        logger.exception("Fallo interno durante la síntesis TTS con Piper")
        return JSONResponse(  # type: ignore[return-value]
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"error": "Error interno generando el audio WAV."},
        )

    sample_rate = getattr(getattr(voice, "config", None), "sample_rate", 22050)
    return StreamingResponse(
        wav_buffer,
        media_type="audio/wav",
        headers={
            "Content-Disposition": 'inline; filename="tts.wav"',
            "X-Audio-Sample-Rate": str(sample_rate),
        },
    )
