# Guía paso a paso para crear un proyecto y video en FrameCode Studio

Esta guía explica el flujo completo para crear un proyecto audiovisual desde cero en **FrameCode Studio** y lo aplica a un **caso práctico real**: editar un video explicativo donde apareces hablando en cámara **centrado en el medio**, rodeado de **cards en órbita** con **dos secciones** cada una (**imagen en la parte superior** y **texto en la parte inferior**) para presentar las funcionalidades de un proyecto.

---

## Caso práctico de referencia

- **Formato objetivo**: `16:9` (`1920×1080` px), `30 FPS`, duración sugerida `300` frames (`10 segundos`, ampliable según tu locución).
- **Elemento central**: Video grabado de ti mismo hablando sobre las funcionalidades del proyecto, encuadrado y centrado exactamente en el medio de la pantalla (`50%`, `50%`).
- **Elementos orbitales**: 4 cards que orbitan suavemente alrededor del video central mediante trigonometría determinista (`frame / fps`).
- **Anatomía de cada card (2 secciones)**:
  1. **Sección superior**: imagen/captura de la funcionalidad.
  2. **Sección inferior**: título y descripción breve de la funcionalidad.

```text
                ┌──────────────────────────┐
                │   [Imagen Superior]      │
                ├──────────────────────────┤
                │   Título + Texto breve   │
                └──────────────────────────┘
       ╭───────────────────────────────────────────╮
       │       ┌─────────────────────────┐         │
  ┌────┴────┐  │   Video del presentador │    ┌────┴────┐
  │ Img Sup │  │   (tú hablando en el    │    │ Img Sup │
  ├─────────┤  │    centro de la escena) │    ├─────────┤
  │  Texto  │  └─────────────────────────┘    │  Texto  │
  └─────────┘                                 └─────────┘
       ╰───────────────────────────────────────────╯
                ┌──────────────────────────┐
                │   [Imagen Superior]      │
                ├──────────────────────────┤
                │   Título + Texto breve   │
                └──────────────────────────┘
```

---

## Paso 1: Crear el proyecto desde una composición vacía

1. Abre la pestaña **Estudio** en la barra superior.
2. En el panel lateral izquierdo (**Explorador de proyecto**), haz clic en **Nuevo proyecto**.
3. Completa el formulario de creación:
   - **Nombre**: `Presentación Funcionalidades — Video Orbital`
   - **Descripción**: `Video del presentador centrado con cards orbitales de funcionalidades.`
   - **Categoría**: `Producto / Demo`
   - **Identidad de marca**: elige tu sistema de marca (por ejemplo `SIMU — Movilidad`).
   - **Resolución y FPS**: `1920 × 1080` (`16:9`), `30 FPS`, duración `300` frames (o `900` frames para `30 s`).
4. Haz clic en **Crear proyecto**. FrameCode Studio generará automáticamente el directorio `/workspace/presentacion-funcionalidades-video-orbital/` con una composición TSX vacía lista para editar.

---

## Paso 2: Preparar y registrar tus archivos multimedia

1. Coloca tus archivos locales en la carpeta pública servida localmente (por ejemplo `public/media/` para previsualizarlos inmediatamente en `/media/...`, y copia también una referencia en `workspace/<tu-proyecto>/public/` para empaquetado):
   - `presentador-centrado.mp4` (tu video grabado hablando a cámara).
   - `feat-autenticacion.png` (imagen de la funcionalidad 1).
   - `feat-analitica.png` (imagen de la funcionalidad 2).
   - `feat-automatizacion.png` (imagen de la funcionalidad 3).
   - `feat-exportacion.png` (imagen de la funcionalidad 4).
2. En el panel lateral izquierdo (**Explorador de proyecto** → **Recursos multimedia**), haz clic en **+ Añadir** para registrar cada archivo (`video` o `image`). Esto deja documentado el inventario del proyecto en `project.json`.

> **Nota técnica sobre reproducción en vivo**: en el navegador, la previsualización frame a frame sincroniza `<video>` asignando `videoRef.current.currentTime = frame / fps`. Para un renderizado final en MP4 conservando el audio y la decodificación exacta por fotograma de tu video grabado, usa el paquete exportado (`Exportar y Renderizar` → modo `self-contained`) sustituyendo la etiqueta `<video>` por `<OffthreadVideo>` de Remotion o combinando la pista con `ffmpeg`.

---

## Paso 3: Escribir la composición TSX determinista (Video centrado + Cards en órbita)

1. En el panel inferior (**Timeline y editor TSX**), cambia a la pestaña **Código TSX**.
2. Pega el siguiente código en `src/Compositions/MainComposition.tsx` y haz clic en **Compilar y aplicar** (`esbuild`).

Este código cumple estrictamente las reglas deterministas de FrameCode Studio (sin `Math.random()`, sin `Date.now()`, sin `setInterval`):

```tsx
import React, { useEffect, useRef } from 'react';
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { GridBackdrop, LowerThird, KineticCaptions } from '@framecode/elements';

interface OrbitCardProps {
  title: string;
  description: string;
  imageUrl: string;
  accentColor: string;
  baseAngleDeg: number;
  radiusX?: number;
  radiusY?: number;
  angularSpeed?: number;
}

const OrbitFeatureCard: React.FC<OrbitCardProps> = ({
  title,
  description,
  imageUrl,
  accentColor,
  baseAngleDeg,
  radiusX = 560,
  radiusY = 300,
  angularSpeed = 0.018,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Entrada elástica determinista
  const enter = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  // Posición orbital determinista en función del fotograma
  const rad = (baseAngleDeg * Math.PI) / 180 + frame * angularSpeed;
  const x = Math.cos(rad) * radiusX * enter;
  const y = Math.sin(rad) * radiusY * enter;

  // Ligero efecto de profundidad según posición vertical en la órbita
  const depthScale = interpolate(Math.sin(rad), [-1, 1], [0.88, 1.06], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const zIndex = Math.sin(rad) > 0 ? 30 : 10;

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: 280,
        transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${enter * depthScale})`,
        opacity: interpolate(frame, [0, 15], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        }),
        zIndex,
        backgroundColor: '#111827',
        border: `1px solid ${accentColor}55`,
        borderRadius: 16,
        overflow: 'hidden',
        boxShadow: '0 20px 45px rgba(2, 6, 23, 0.65)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* SECCIÓN SUPERIOR: Imagen de la funcionalidad */}
      <div
        style={{
          height: 140,
          width: '100%',
          backgroundColor: '#0F172A',
          borderBottom: `1px solid ${accentColor}33`,
          overflow: 'hidden',
        }}
      >
        <img
          src={imageUrl}
          alt={title}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      </div>

      {/* SECCIÓN INFERIOR: Texto descriptivo */}
      <div
        style={{
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div
          style={{
            fontSize: 18,
            fontWeight: 700,
            color: '#F8FAFC',
            lineHeight: 1.2,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: 13,
            color: '#94A3B8',
            lineHeight: 1.4,
          }}
        >
          {description}
        </div>
      </div>
    </div>
  );
};

interface CenterSpeakerVideoProps {
  src: string;
  accentColor: string;
}

const CenterSpeakerVideo: React.FC<CenterSpeakerVideoProps> = ({
  src,
  accentColor,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const scale = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 110 },
  });

  // Sincronización determinista del video al mover el cabezal de frames
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const targetTime = frame / Math.max(1, fps);
    if (Math.abs(el.currentTime - targetTime) > 0.04) {
      el.currentTime = targetTime;
    }
  }, [frame, fps]);

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: 400,
        height: 400,
        transform: `translate(-50%, -50%) scale(${scale})`,
        zIndex: 20,
        borderRadius: '9999px',
        padding: 6,
        background: `linear-gradient(135deg, ${accentColor}, #3B82F6)`,
        boxShadow: '0 25px 60px rgba(2, 6, 23, 0.85)',
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: '9999px',
          overflow: 'hidden',
          backgroundColor: '#0B0F17',
        }}
      >
        <video
          ref={videoRef}
          src={src}
          muted
          playsInline
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      </div>
    </div>
  );
};

export const MainComposition: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>
      <Sequence from={0} durationInFrames={300}>
        <GridBackdrop
          baseColor="#0B0F17"
          gridColor="#1E293B"
          glowColor="#10B981"
          cellSize={64}
          particleCount={14}
          showGlow={true}
        />
      </Sequence>

      {/* Presentador grabado centrado en el medio */}
      <Sequence from={0} durationInFrames={300}>
        <CenterSpeakerVideo
          src="/media/presentador-centrado.mp4"
          accentColor="#10B981"
        />
      </Sequence>

      {/* 4 Cards en órbita explícitas (editables en Timeline e Inspector) */}
      <Sequence from={15} durationInFrames={285}>
        <OrbitFeatureCard
          title="Autenticación Segura"
          description="Acceso con roles y sesiones protegidas en entorno local."
          imageUrl="/media/feat-autenticacion.png"
          accentColor="#10B981"
          baseAngleDeg={0}
        />
      </Sequence>

      <Sequence from={25} durationInFrames={275}>
        <OrbitFeatureCard
          title="Analítica en Tiempo Real"
          description="Métricas instantáneas y seguimiento por módulo."
          imageUrl="/media/feat-analitica.png"
          accentColor="#3B82F6"
          baseAngleDeg={90}
        />
      </Sequence>

      <Sequence from={35} durationInFrames={265}>
        <OrbitFeatureCard
          title="Flujos Automatizados"
          description="Ejecución determinista de tareas sin intervención manual."
          imageUrl="/media/feat-automatizacion.png"
          accentColor="#8B5CF6"
          baseAngleDeg={180}
        />
      </Sequence>

      <Sequence from={45} durationInFrames={255}>
        <OrbitFeatureCard
          title="Exportación Portable"
          description="Paquetes reproducibles listos para producción."
          imageUrl="/media/feat-exportacion.png"
          accentColor="#F59E0B"
          baseAngleDeg={270}
        />
      </Sequence>

      <Sequence from={10} durationInFrames={110}>
        <LowerThird
          name="Tu Nombre"
          role="Presentación del Proyecto"
          accentColor="#10B981"
          align="left"
        />
      </Sequence>

      <Sequence from={40} durationInFrames={180}>
        <KineticCaptions
          transcript="Conoce las cuatro funcionalidades clave de nuestro proyecto"
          highlightColor="#10B981"
          fontSize={32}
          yOffset={340}
        />
      </Sequence>
    </AbsoluteFill>
  );
};
```

> **Por qué declaramos cada `<OrbitFeatureCard />` explícitamente**: al evitar `.map()`, FrameCode Studio detecta cada `<Sequence>` en el **Explorador izquierdo**, el **Timeline inferior** y el **Inspector derecho**, permitiéndote editar títulos, imágenes, colores y tiempos de aparición visualmente sin tocar el código.

---

## Paso 4: Ajustar tiempos, propiedades y previsualización

1. **Ajusta la entrada escalonada de las cards**:
   - En el **Timeline inferior**, selecciona cada pista `OrbitFeatureCard` y usa los botones `-15f` / `+15f` para sincronizar cuándo aparece cada tarjeta mientras hablas de esa funcionalidad en el video central.
2. **Edita textos o colores desde el Inspector visual**:
   - Haz clic en cualquier tarjeta en el **Explorador izquierdo** o en el **Timeline**, cambia el texto inferior (`description`), el título (`title`) o el `accentColor` desde el panel derecho y verifica que el código TSX se actualiza automáticamente.
3. **Revisa el lienzo a tamaño ampliado**:
   - Utiliza los botones retráctiles de los paneles laterales e inferior (o los controles en la barra superior del visor) para ocultar paneles temporalmente y comprobar que ninguna card en órbita recorte los bordes del video centrado.

---

## Paso 5: Exportar y renderizar el resultado

1. Haz clic en **Exportar y Renderizar** en la barra superior derecha.
2. Elige una de las dos salidas según tu flujo:
   - **Render WebM local**: útil para validar rápidamente los gráficos, órbita, textos e imágenes generadas en TSX.
   - **Paquete portable (`self-contained`)**: descarga el proyecto completo con sus dependencias resueltas para renderizar en **Remotion CLI** a MP4 (`npx remotion render`), cambiando `CenterSpeakerVideo` a `<OffthreadVideo src={staticFile('presentador-centrado.mp4')} />` para conservar tu audio y sincronía exacta en el archivo final.
