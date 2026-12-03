# Servicio TTS Local con FastAPI y Piper ONNX (`es_MX-claude-high`)

Microservicio independiente en Python para generar locuciones WAV en memoria RAM usando **Piper TTS (`piper-tts==1.8.0`)** y conectarlo tanto con **FrameCode Studio** (`http://localhost:3000`) como con cualquier cliente React (`http://localhost:5173`).

## 1. Requisitos previos y archivos del modelo

1. Python 3.11 o superior.
2. Descarga o copia ambos archivos de voz dentro de `tts-service/models/`:
   - `tts-service/models/es_MX-claude-high.onnx`
   - `tts-service/models/es_MX-claude-high.onnx.json`

## 2. Instalación y arranque local

```bash
cd tts-service
python -m venv .venv
source .venv/bin/activate        # En Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --host 0.0.0.0 --port 8001
```

## 3. Verificación rápida con `curl`

Comprobar salud del servicio y modelo cargado:
```bash
curl http://127.0.0.1:8001/health
```

Generar un audio WAV de prueba sin archivos temporales en el servidor:
```bash
curl -X POST http://127.0.0.1:8001/tts \
  -H "Content-Type: application/json" \
  -d '{"text":"Hola, esta es una locución generada localmente con Piper y FastAPI.","length_scale":1.0}' \
  --output prueba.wav
```

## 4. Conectar con FrameCode Studio

En la raíz del proyecto principal (`FrameCode Studio`), define en tu `.env`:

```env
PIPER_TTS_URL="http://127.0.0.1:8001"
```

Al reiniciar FrameCode Studio (`npm run dev`), la pestaña **Asistente IA** te permitirá elegir **Piper Local (ONNX FastAPI)** tanto para locución directa de guiones (`Solo Voz TTS`) como para la generación unificada (`TSX + Guion + Voz TTS`), pasando el `.wav` automáticamente por `ffprobe`, extracción de onda y sincronización de fotogramas.
