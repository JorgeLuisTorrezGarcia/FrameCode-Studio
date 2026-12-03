export function getConfiguredPiperUrl(): string | null {
  const raw = process.env.PIPER_TTS_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export async function synthesizeSpeechWithPiper(params: {
  text: string;
  lengthScale?: number;
}): Promise<{ wavBuffer: Buffer; mimeType: string }> {
  const baseUrl = getConfiguredPiperUrl();
  if (!baseUrl) {
    throw new Error(
      'PIPER_TTS_URL no está configurada en el entorno del servidor (ej. http://127.0.0.1:8001).'
    );
  }

  const trimmed = params.text.trim();
  if (!trimmed) {
    throw new Error('El texto para síntesis Piper no puede estar vacío.');
  }

  const lengthScale = Math.max(0.5, Math.min(2.0, Number(params.lengthScale) || 1.0));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(`${baseUrl}/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: trimmed,
        length_scale: lengthScale,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(
        `Piper TTS respondió con estado ${res.status}${errBody ? `: ${errBody}` : ''}`
      );
    }

    const arrayBuf = await res.arrayBuffer();
    const wavBuffer = Buffer.from(arrayBuf);
    if (wavBuffer.length < 44) {
      throw new Error('Piper TTS devolvió un buffer WAV vacío o incompleto.');
    }

    return {
      wavBuffer,
      mimeType: res.headers.get('content-type') || 'audio/wav',
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Tiempo de espera agotado conectando con el servidor Piper TTS.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
