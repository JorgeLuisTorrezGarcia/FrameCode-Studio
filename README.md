# FrameCode Studio

**FrameCode Studio** es un entorno local de producción audiovisual programática **code-first** (inspirado en Remotion Studio) construido con React, TypeScript, Express, Vite y `esbuild`. Permite diseñar, editar, previsualizar, musicalizar y exportar videos deterministas donde **el código TSX es la única fuente de verdad**, manteniendo sincronizados de forma bidireccional el **Explorador de nodos**, el **Timeline multipista**, el **Inspector visual** y el **Sandbox de compilación multi-archivo**.

Su flujo principal —edición visual y de código, análisis multimedia con `ffprobe`/`ffmpeg`, reproducción de audio frame-accurate, biblioteca compartida, tokens de marca, laboratorio técnico y exportación— **funciona 100% de manera local y sin conexión a internet**. Opcionalmente, integra un **Asistente IA** en el servidor (mediante `GEMINI_API_KEY`) para generar composiciones TSX, guiones y locuciones TTS sintetizadas con ajuste automático de fotogramas.

---

## Tabla de contenidos

1. [Instalación y ejecución local](#1-instalación-y-ejecución-local)
2. [Recorrido paso a paso por toda la aplicación (guía del usuario)](#2-recorrido-paso-a-paso-por-toda-la-aplicación-guía-del-usuario)
   - [Paso 1: Primer arranque, tour interactivo y barra superior](#paso-1-primer-arranque-tour-interactivo-y-barra-superior)
   - [Paso 2: Panel izquierdo — Explorador de proyecto, módulos `src/` y recursos multimedia](#paso-2-panel-izquierdo--explorador-de-proyecto-módulos-src-y-recursos-multimedia)
   - [Paso 3: Área central — Visor determinista, formatos y controles de transporte](#paso-3-área-central--visor-determinista-formatos-y-controles-de-transporte)
   - [Paso 4: Panel inferior — Timeline multipista, curvas y editor TSX multi-archivo](#paso-4-panel-inferior--timeline-multipista-curvas-y-editor-tsx-multi-archivo)
   - [Paso 5: Panel derecho — Inspector visual bidireccional](#paso-5-panel-derecho--inspector-visual-bidireccional)
   - [Paso 6: Biblioteca compartida (`@framecode/elements`)](#paso-6-biblioteca-compartida-framecodeelements)
   - [Paso 7: Marca y Tokens (Motion Design System)](#paso-7-marca-y-tokens-motion-design-system)
   - [Paso 8: Laboratorio técnico aislado (`LAB-01` a `LAB-14`)](#paso-8-laboratorio-técnico-aislado-lab-01-a-lab-14)
   - [Paso 9: Asistente IA (`TSX + Guion + Voz TTS`, `Solo TSX` y `Guion y Escenas`)](#paso-9-asistente-ia-tsx--guion--voz-tts-solo-tsx-y-guion-y-escenas)
   - [Paso 10: Exportar y Renderizar](#paso-10-exportar-y-renderizar)
3. [Mejora del Sandbox multi-archivo (`esbuild.build`): guía técnica y casos de uso](#3-mejora-del-sandbox-multi-archivo-esbuildbuild-guía-técnica-y-casos-de-uso)
4. [Reglas de determinismo del motor (`remotionMath` y `tsxSync`)](#4-reglas-de-determinismo-del-motor-remotionmath-y-tsxsync)
5. [Estructura completa del repositorio](#5-estructura-completa-del-repositorio)
6. [API REST del servidor local](#6-api-rest-del-servidor-local)
7. [Pruebas automatizadas y scripts](#7-pruebas-automatizadas-y-scripts)
8. [Documentos complementarios](#8-documentos-complementarios)

---

## 1. Instalación y ejecución local

### Requisitos del sistema
- **Node.js** 20 o superior y `npm` (o `bun`).
- **FFmpeg y FFprobe** instalados en el `PATH` del sistema operativo *(recomendado para la subida real de archivos multimedia, inspección automática de duración/códec/FPS, extracción de formas de onda PCM y sincronización automática de audios TTS).*

### Puesta en marcha

1. **Clonar o descargar el proyecto e instalar dependencias:**
   ```bash
   npm install
   ```

2. **Configurar variables de entorno (opcional):**
   Copia o consulta `.env.example`. Solo es necesario configurar `GEMINI_API_KEY` si vas a utilizar la pestaña **Asistente IA** (generación de TSX, storyboards o síntesis TTS):
   ```env
   GEMINI_API_KEY="tu_clave_de_gemini"
   PORT=3000
   ```
   > **Seguridad:** `GEMINI_API_KEY` se lee únicamente en el servidor (`src/server/geminiAgent.ts`) y nunca se expone en el cliente. Si no defines clave, el resto del estudio sigue funcionando por completo de forma local.

3. **Iniciar el entorno de desarrollo (servidor Express + Vite en el puerto `3000`):**
   ```bash
   npm run dev
   ```
   Al arrancar por primera vez, el servidor inicializa automáticamente en disco las carpetas `workspace/`, `library/` y `laboratory/` con proyectos semilla, componentes compartidos, identidades visuales y experimentos de laboratorio.

4. **Abrir en el navegador:**
   Visita [`http://localhost:3000`](http://localhost:3000).

5. **Modo producción (opcional):**
   ```bash
   npm run build
   npm start
   ```

---

## 2. Recorrido paso a paso por toda la aplicación (guía del usuario)

Esta sección sigue exactamente el flujo que realiza cualquier usuario desde que abre `http://localhost:3000` hasta que exporta su composición final.

---

### Paso 1: Primer arranque, tour interactivo y barra superior

1. **Tour guiado automático (`driver.js`):**
   - La **primera vez** que abres el estudio, se lanza automáticamente un recorrido interactivo de 6 pasos que resalta el **Explorador izquierdo**, el **Visor central**, los **controles de paneles retráctiles**, el **Timeline/Código TSX**, el **Inspector derecho** y las acciones de cabecera.
   - Si algún panel estaba oculto, el tour lo despliega automáticamente antes de enfocarlo. Al cerrarlo o completarlo, se guarda la preferencia en `localStorage` (`framecode.studio.tourSeen.v1`).
   - Puedes repetir este recorrido en cualquier momento haciendo clic en **`Guía rápida`** en la esquina superior derecha.

2. **Navegación principal (`Header`):**
   - **`Estudio`**: espacio principal de edición visual, código TSX, timeline y visor.
   - **`Biblioteca`**: catálogo compartido `@framecode/elements`.
   - **`Marca y Tokens`**: gestión de paletas, tipografías y curvas de animación.
   - **`Laboratorio`**: entorno aislado de validación arquitectónica (`LAB-01` a `LAB-14`).
   - **`Asistente IA`**: generador opcional con Gemini (`TSX + Guion + Voz TTS`, `Solo TSX` y `Guion y Escenas`).
   - **`Exportar y Renderizar`**: modal para renderizar WebM local o empaquetar el código TSX.

---

### Paso 2: Panel izquierdo — Explorador de proyecto, módulos `src/` y recursos multimedia

El panel lateral izquierdo (**Explorador de proyecto**) administra todo lo que pertenece al proyecto activo en disco (`workspace/<id>/`).

#### A. Selector de proyecto, historial y creación de proyectos
- **Selector `Proyecto activo`:** permite alternar al instante entre los 3 proyectos semilla precargados o cualquiera que hayas creado:
  1. `SIMU — Sistema Interactivo de Movilidad Urbana` (con composición `16:9` y cápsula vertical `9:16`).
  2. `Machine Learning — Gradiente Descendente` (`16:9`, fórmula matemática y código).
  3. `Publicidad — Lanzamiento Producto` (`1:1`, métricas y llamado a la acción).
- **Deshacer / Rehacer:** botones de historial (`undoStack` / `redoStack`, hasta 25 estados recientes de TSX) para revertir ediciones visuales o de código.
- **Botón `Nuevo proyecto`:** abre un modal donde defines:
  - **Nombre** y **descripción**.
  - **Caso de uso** (`Demostración de Software`, `Educación Técnica`, `Redes Sociales`, `Publicidad`).
  - **Identidad visual** (vincula una marca de `library/brands.json`).
  - **Formato inicial** (`16:9` 1920×1080, `9:16` 1080×1920 o `1:1` 1080×1080), **FPS** (`24`, `30` o `60`) y **duración en segundos**.
  - Al confirmar, el servidor crea en `workspace/<slug>/` su `project.json`, `package.json`, `public/` y `src/Compositions/MainComposition.tsx` con una composición vacía determinista lista para editar.

#### B. Composiciones
- Lista todas las composiciones del proyecto activo con su resolución (`1920×1080`, `1080×1920`, etc.).
- El botón **`+ Vacía`** añade una nueva composición dentro del mismo proyecto (`src/Compositions/Escena<N>.tsx`), ideal para manejar versiones horizontales, verticales o escenas separadas dentro del mismo workspace.

#### C. Nodos JSX en escena
- Muestra el árbol de capas detectadas en el código TSX de la composición activa junto a su número de línea (`L15`, `L18`, etc.).
- Al hacer clic en un nodo, se selecciona en el **Visor**, en el **Timeline** y en el **Inspector visual**.
- Haz clic en **`Ver raíz`** para deseleccionar el nodo actual y editar en el Inspector las propiedades globales de la composición (resolución, FPS, duración y fondo).

#### D. Módulos locales (`src/`) — Gestión multi-archivo
- Lista todos los archivos de código fuente permitidos dentro de `workspace/<proyecto>/src/` (`.tsx`, `.ts`, `.jsx`, `.js`, `.json`).
- Haz clic en **`+ Módulo`** e introduce una ruta relativa dentro de `src/`, por ejemplo:
  - `Compositions/Escena2.tsx` (crea una escena TSX determinista lista para importar).
  - `utils/colores.ts` (crea constantes o helpers puros en TypeScript).
  - `data/datos.json` (crea un archivo JSON estructurado).
- Haz clic en cualquier archivo de la lista para abrirlo en el editor inferior (**Código TSX**). Los módulos auxiliares muestran un botón de papelera para eliminarlos (los archivos de entrada principales de las composiciones están protegidos contra borrado accidental).

#### E. Recursos multimedia (`+ Añadir`)
Permite incorporar recursos reales al proyecto sin salir del estudio:

1. **Subida real de archivos binarios (`Subir archivo (Audio/Video/Img)`):**
   - Formatos admitidos en la subida segura:
     - **Imágenes:** `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`
     - **Video:** `.mp4`, `.webm`, `.mov`, `.m4v`
     - **Audio:** `.mp3`, `.wav`, `.aac`, `.m4a`, `.ogg`, `.opus`, `.flac`
     - **Subtítulos y tipografías:** `.srt`, `.vtt`, `.ttf`, `.otf`, `.woff`, `.woff2`
   - Al subir un archivo (límite `45 MB`), el servidor:
     1. Sanitiza el nombre y lo guarda confinado en `workspace/<proyecto>/public/<archivo>`.
     2. Lo expone estáticamente en `/workspace/<proyecto>/public/<archivo>` con soporte de rangos de bytes HTTP para adelantar o pausar reproducción.
     3. Ejecuta **`ffprobe`** (de forma directa y sin shell) para detectar duración exacta, dimensiones, FPS, códec y frecuencia de muestreo (`kHz`).
     4. Si contiene pista de audio, ejecuta **`ffmpeg`** para extraer **48 picos de amplitud PCM normalizados (`waveformPeaks`)** que luego dibuja el timeline.
     5. Persiste el recurso en `project.json`.
2. **Previsualización e inserción de audio en 1 clic:**
   - Todo recurso de tipo `audio` muestra un reproductor `<audio controls>` integrado y el botón **`+ <Audio>`**.
   - Al pulsar **`+ <Audio>`**, se inserta automáticamente `<Sequence from={frameActual} durationInFrames={...}><Audio src="..." volume={1} startFrom={0} playbackRate={1} muted={false} /></Sequence>` en el TSX (añadiendo el import `Audio` en `'remotion'` si faltaba) y, si la pista excede la duración actual de la composición, amplía `durationInFrames` automáticamente.
3. **Registro manual de ruta:** si ya copiaste archivos manualmente a `workspace/<proyecto>/public/`, puedes registrarlos por nombre y tipo (`Imagen`, `Audio`, `Video`, `SVG`, `Subtítulo`, `Fuente`) desde el formulario inferior.

---

### Paso 3: Área central — Visor determinista, formatos y controles de transporte

1. **Barra superior del visor (`PreviewPlayer`):**
   - Muestra el nombre de la composición activa, su resolución actual y los FPS.
   - **Botones de formato rápido (`16:9` | `9:16` | `1:1`):** cambian la resolución de la composición entre `1920×1080`, `1080×1920` y `1080×1080` persistiendo el cambio en disco.
   - **Toggles de paneles retráctiles (`Visibilidad de paneles`):** tres iconos para ocultar o volver a mostrar el **Explorador izquierdo**, el **Timeline/TSX inferior** y el **Inspector derecho**. El lienzo se reescala automáticamente con `ResizeObserver` para aprovechar todo el espacio disponible.
2. **Lienzo de previsualización (`CompositionStage`):**
   - Renderiza el componente compilado mediante `esbuild.build` dentro de un `RemotionProvider` que inyecta `frame`, `isPlaying` y `config`.
   - Si el archivo TSX falla la validación o compilación, muestra un panel diagnóstico claro en el propio visor; si hay un nodo seleccionado y está activo en el fotograma actual, dibuja un marco guía azul discontinuo.
   - **Audio determinista en sandbox (`<Audio>`):** el componente `<Audio>` sincroniza automáticamente su `currentTime` con `(frameLocal + startFrom) / fps * playbackRate`, aplica `volume` y `muted`, y se reproduce o pausa junto al botón `Reproducir`.
3. **Barra de transporte determinista:**
   - Botones: **Ir al primer fotograma**, **Retroceder 1 fotograma**, **Reproducir / Pausar**, **Avanzar 1 fotograma**, **Ir al último fotograma**.
   - **Scrubbing exacto:** deslizador de fotogramas que permite saltar a cualquier frame sin perder determinismo.
   - **Timecode:** reloj `HH:MM:SS:FF` y contador `frame / total f`.

---

### Paso 4: Panel inferior — Timeline multipista y editor TSX multi-archivo

El panel inferior tiene dos pestañas:

#### Pestaña 1: `Timeline`
- **Regla de fotogramas** superior (`0f`, `25%`, `50%`, `75%`, `durationInFrames`).
- **Pistas por cada `<Sequence>`:**
  - Las capas visuales aparecen en tonos azul/gris, los presentadores 3D `<Avatar3D>` en **cian** y las capas `<Audio>` en **verde esmeralda** (`Audio · nombre.wav`) mostrando **la forma de onda real (`waveformPeaks`)** dentro de la barra de secuencia.
  - Hacer clic en una pista la selecciona en el Inspector; hacer clic sobre el carril vacío mueve el cabezal al fotograma correspondiente.
  - Botones **`-15f` / `+15f`** en el extremo derecho para desplazar cualquier secuencia 15 fotogramas hacia atrás o adelante actualizando directamente el código TSX.

#### Pestaña 2: `Código TSX`
- **Editor de fuente de verdad:** textarea monoespaciado que permite editar tanto la composición principal como cualquier módulo auxiliar en `src/`.
- **Indicadores de estado en tiempo real:**
  - Lista de símbolos importados desde `@framecode/elements`.
  - Badge **`+N módulo(s) local(es)`** cuando `esbuild.build` ha resuelto imports relativos locales (`./Escena2`, `../data/datos.json`, etc.).
  - Estado **`TSX determinista`** en verde o el conteo y detalle exacto de errores sintácticos/deterministas.
- **Selector de archivo en edición (columna derecha):** permite alternar entre `<entryFile> (principal)` y cualquier archivo detectado en `workspace/<proyecto>/src/`, y compilar con **`Aplicar y guardar TSX`** o **`Guardar módulo y compilar`**.

---

### Paso 5: Panel derecho — Inspector visual bidireccional

El panel lateral derecho (`VisualInspector`) lee y escribe directamente sobre el TSX (`tsxSync`):

- **Sin nodo seleccionado (modo raíz):** edita el nombre de la composición, ancho, alto, FPS (`24`, `30`, `60`), duración total en fotogramas y color de fondo.
- **Con un nodo seleccionado:**
  - **Tiempo en secuencia:** edita numéricamente `Inicio (frame)` y `Duración (frames)`.
  - **Props tipadas (esquema del catálogo o `<Audio>`):** controles especializados según tipo (`string`, `number` con slider, `color` con selector + hexadecimal, `select`, `boolean`). Para `<Audio>` expone `src`, `volume`, `startFrom`, `playbackRate` y `muted`.
  - **Atributos JSX detectados (componentes locales personalizados):** si seleccionas un componente propio (por ejemplo `<Escena2 from={0} durationInFrames={120} />`), muestra campos de edición para sus atributos primitivos.
  - **`+ Insertar`:** abre directamente la pestaña **Biblioteca** para añadir un nuevo elemento.
  - **`Promover variante a biblioteca`:** guarda los valores actuales del nodo seleccionado como nuevos `defaults` en el catálogo central (`POST /api/library`) e incrementa la versión semántica del componente.
  - **`Eliminar nodo de escena`:** elimina limpiamente el `<Sequence>` correspondiente del TSX sin corromper los bloques vecinos.

---

### Paso 6: Biblioteca compartida (`@framecode/elements`)

En la pestaña **`Biblioteca`** se gestionan los **9 componentes reutilizables** persistidos en `library/elements/<id>/` (`metadata.json`, `index.tsx`, `README.md`):

| Componente (`importName`) | Familia | Uso principal |
| :--- | :--- | :--- |
| `AnimatedTitle` | Typography | Titular y subtítulo con entrada elástica `spring()` |
| `GridBackdrop` | Backgrounds | Retícula dinámica con resplandor y partículas con `seededRandom` |
| `BrowserMockup` | UI & Mockups | Ventana web con barra de URL, métrica y cursor animado |
| `CodeHighlighter` | Data & Education | Código con numeración y resaltado de línea activo |
| `MathFormulaCard` | Data & Education | Tarjeta para ecuaciones matemáticas y explicaciones |
| `MetricBarChart` | Data & Education | Gráfico de barras animado (`"NombreA:84,NombreB:68"`) |
| `LowerThird` | Typography | Placa inferior para presentador, rol o módulo |
| `KineticCaptions` | Audio & Captions | Subtítulos palabra por palabra sincronizados al rango del `<Sequence>` |
| `CallToActionBadge` | Scenes & Templates | Pantalla o insignia de cierre con CTA y dominio |

- **Filtros:** búsqueda por texto y pestañas por familia (`Todas`, `Typography`, `Backgrounds`, `UI & Mockups`, `Data & Education`, `Audio & Captions`, `Scenes & Templates`).
- **Miniatura animada en vivo:** cada tarjeta renderiza el componente real en `frame={36}` dentro de un `RemotionProvider`.
- **`Insertar en escena`:** añade el componente al TSX de la composición activa en el fotograma actual sin duplicar la sentencia `import { ... } from '@framecode/elements'`.
- **`Contrato`:** abre el inspector central donde puedes ver los proyectos consumidores (`usageMap`), consultar el código `index.tsx`, actualizar la versión semántica y editar el `README.md` del elemento.

---

### Paso 7: Marca y Tokens (Motion Design System)

En la pestaña **`Marca y Tokens`** se administran las identidades persistidas en `library/brands.json` (`SIMU Movilidad Urbana`, `Academia Código & IA`, `Estudio Editorial Claro`):

- **Edición de tokens:** colores (`Fondo`, `Superficie`, `Primario`, `Acento`) y parámetros globales de movimiento (`defaultEasing`, `springDamping`, `springStiffness`).
- **`Guardar tokens globales`:** persiste los cambios en `library/brands.json`.
- **`Aplicar identidad al proyecto`:** actualiza el `backgroundColor` de la composición activa, vincula `brandId` en `project.json` y propaga los colores de la marca a props compatibles (`accentColor`, `baseColor`, `barColor`) de los nodos TSX del proyecto.

---

### Paso 8: Laboratorio técnico aislado (`LAB-01` a `LAB-14`)

La pestaña **`Laboratorio`** es un banco de pruebas separado del workspace de producción, cuya lógica y persistencia viven íntegramente dentro de `laboratory/` (`laboratory/experiments.json`):

- **Organización por fases:** `Fundamentos` (`LAB-01`..`LAB-04`), `Motion` (`LAB-05`..`LAB-07`), `Especialización` (`LAB-08`..`LAB-10`, `LAB-13`) e `Integración` (`LAB-11`, `LAB-12`, `LAB-14`).
- **Acciones disponibles:**
  - **`Ejecutar validación`** por experimento individual o **`Ejecutar suite completa`** (mide duración en `ms`, compila muestras reales contra `/api/compile-tsx` y guarda evidencia técnica verificable).
  - **`Marcar manual`** (`pending`, `passed`, `failed`) y **`Reiniciar todos`**.
  - **Notas de investigación persistentes** por experimento guardadas en `laboratory/experiments.json`.

---

### Paso 9: Asistente IA y Voz TTS (`TSX + Guion + Voz TTS`, `Solo Voz TTS`, `Solo TSX` y `Guion y Escenas`)

Disponible en la pestaña **`Asistente IA`** cuando el servidor tiene configurada `GEMINI_API_KEY` y/o un servidor local **`PIPER_TTS_URL`** (incluido en `tts-service/`). Ninguna propuesta modifica tu proyecto automáticamente: siempre pasa por validación determinista y aprobación explícita.

1. **`TSX + Guion + Voz TTS` (generación unificada de punta a punta):**
   - Indicas la **idea del video**, la **duración objetivo en segundos**, el **motor de voz TTS** (**Gemini TTS** o **Piper Local ONNX** con ajuste de velocidad `length_scale`) y si deseas sintetizar audio y reajustar fotogramas automáticamente.
   - **Flujo en servidor:**
     1. El modelo genera en una sola respuesta estructurada el **guion por escenas** (`order`, `name`, `estimatedDurationSec`, `narration`, `visualNote`) y el **TSX determinista** con `<KineticCaptions>` sincronizados.
     2. Por cada escena con `narration` no vacío, sintetiza un archivo `.wav` en `workspace/<proyecto>/public/` usando Gemini TTS o tu servidor local Piper FastAPI.
     3. Mide la duración real de cada `.wav` con **`ffprobe`** y extrae su forma de onda con **`ffmpeg`**.
     4. Ejecuta `retimeTsxWithMeasuredAudio`: recalcula `from` y `durationInFrames` de cada escena (añadiendo margen de respiración), ajusta el `GridBackdrop`, reasigna los rangos de `<KineticCaptions>` e inyecta automáticamente las pistas `<Audio>` sincronizadas.
   - Puedes escuchar cada escena con su reproductor `<audio controls>`, inspeccionar el TSX resultante y pulsar **`Aprobar e insertar en composición`** para llevar código, duración y audios al estudio.

2. **`Solo Voz TTS (WAV)`:** convierte cualquier guion directo a `.wav` usando **Piper Local ONNX** (sin depender de Gemini API si tienes `PIPER_TTS_URL`) o **Gemini TTS**, lo registra en `workspace/<proyecto>/public/` con su duración medida por `ffprobe`, y permite insertarlo como `<Audio>` en un clic.

3. **`Solo TSX`:** genera una composición TSX determinista ajustada a la resolución y duración actual de la composición activa para revisarla y aprobarla en un clic.

4. **`Guion y Escenas`:** planifica una escaleta estructurada en escenas con recomendación de componentes de `@framecode/elements`, narración y notas visuales según caso de uso.

---

### Paso 10: Exportar y Renderizar

El botón **`Exportar y Renderizar`** en la cabecera abre un modal con dos modos:

1. **`Renderizar video local` (WebM en navegador):**
   - Rasteriza deterministamente hasta 180 fotogramas sobre un `<canvas>` 2D y los codifica con `MediaRecorder` (`video/webm`).
   - Incluye barra de progreso por fotograma, botón **`Cancelar renderizado (QA-09)`** con limpieza de recursos y descarga directa `.webm`.
   - *Nota:* el renderizador WebM rápido en navegador dibuja las capas declarativas principales; para renderizado final completo con todos los componentes custom TSX, audio mezclado y efectos avanzados, utiliza el paquete TSX portable junto a Remotion CLI + FFmpeg.

2. **`Exportar paquete TSX portable`:**
   - **Autocontenido portable:** reescribe las importaciones `@framecode/elements` hacia `src/shared-resolved/elements/`, resuelve e incluye los archivos necesarios de la biblioteca compartida y **empaqueta también todos los módulos auxiliares de `workspace/<proyecto>/src/`**, generando un bundle JSON descargable (`package.json`, `project.json`, `remotion.config.ts` y todos los fuentes).
   - **Referencia a workspace compartido:** conserva las importaciones originales a `@framecode/elements` sin duplicar el código de la biblioteca.

---

## 3. Mejora del Sandbox multi-archivo (`esbuild.build`): guía técnica y casos de uso

Inicialmente el sandbox solo evaluaba un único archivo TSX con `esbuild.transform`. Ahora utiliza **`esbuild.build` con un plugin resolver personalizado (`src/server/sandboxCompiler.ts`) confinado estrictamente a `workspace/<proyecto>/src/`**, habilitando proyectos modulares reales.

### Qué puedes importar ahora desde tu composición principal

1. **Otras escenas TSX/JSX locales:**
   ```tsx
   import { Escena2 } from './Escena2';
   import { Intro } from './escenas/Intro';
   ```
2. **Utilidades, constantes y helpers TypeScript/JavaScript:**
   ```ts
   import { PALETA_SIMU, calcularPosicion } from '../utils/helpers';
   ```
3. **Archivos JSON locales (textos, métricas, configuración de escenas):**
   ```tsx
   import datos from '../data/datos.json';
   ```
4. **Los 3 paquetes permitidos del entorno:**
   - `'react'` (`React`, `useMemo`, `useRef`, `useEffect`)
   - `'remotion'` (`AbsoluteFill`, `Sequence`, `Loop`, `Audio`, `useCurrentFrame`, `useVideoConfig`, `interpolate`, `interpolateColors`, `spring`, `Easing`, `random`, `seededRandom`)
   - `'@framecode/elements'`

### Ejemplo rápido paso a paso en el Estudio

1. En el panel izquierdo (**Módulos locales (`src/`)**), haz clic en **`+ Módulo`**, escribe `data/datos.json` y pulsa **`Crear en src/`**. Edita su contenido si lo deseas y pulsa **`Guardar módulo y compilar`**.
2. Crea otro módulo `Compositions/Escena2.tsx`:
   ```tsx
   import React from 'react';
   import { Sequence } from 'remotion';
   import { AnimatedTitle } from '@framecode/elements';
   import datos from '../data/datos.json';

   export const Escena2: React.FC<{ from?: number; durationInFrames?: number }> = ({
     from = 0,
     durationInFrames = 90,
   }) => (
     <Sequence from={from} durationInFrames={durationInFrames}>
       <AnimatedTitle
         title={datos.titulo}
         subtitle={datos.subtitulo}
         accentColor={datos.acento}
       />
     </Sequence>
   );
   ```
   Pulsa **`Guardar módulo y compilar`**.
3. Selecciona tu composición principal (`SimuDemo.tsx` o `MainComposition.tsx`) e impórtala:
   ```tsx
   import React from 'react';
   import { AbsoluteFill, Sequence } from 'remotion';
   import { GridBackdrop } from '@framecode/elements';
   import { Escena2 } from './Escena2';

   export const MainComposition: React.FC = () => (
     <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>
       <Sequence from={0} durationInFrames={180}>
         <GridBackdrop baseColor="#0B0F17" accentColor="#10B981" />
       </Sequence>
       <Escena2 from={15} durationInFrames={120} />
     </AbsoluteFill>
   );
   ```
4. Pulsa **`Aplicar y guardar TSX`**. Verás el badge azul **`+2 módulos locales`** junto a **`TSX determinista`** y tu escena modular renderizada en vivo.

### Seguridad y límites del sandbox
- **Confinamiento estricto:** las rutas relativas (`./`, `../`) se resuelven con `path.resolve` y `fs.realpathSync`, rechazando cualquier escape fuera de `workspace/<proyecto>/src/` (incluidos enlaces simbólicos) y limitando extensiones a `.tsx`, `.ts`, `.jsx`, `.js` y `.json`.
- **Validación determinista recursiva:** cada módulo local TSX/TS/JS importado también se valida con `validateTsxDeterminism`; si un archivo importado usa `Math.random()` o `fetch()`, el compilador bloquea todo el bundle señalando el archivo exacto.
- **Paquetes externos bloqueados:** cualquier `import` distinto de `'react'`, `'remotion'`, `'@framecode/elements'` o rutas relativas dentro de `src/` es rechazado antes de ejecutarse.
- **Exportación consistente:** si el módulo principal usa export nombrado en PascalCase (como `export const SimuDemo: React.FC = ...`), `buildExecutableComponentFromJs` prioriza el símbolo exportado correcto incluso cuando el bundle incluye utilidades en minúsculas.

---

## 4. Reglas de determinismo del motor (`remotionMath` y `tsxSync`)

Para garantizar que el fotograma `N` produzca exactamente el mismo resultado en previsualización, scrub manual y exportación:

- **Prohibido en código TSX de composiciones y módulos:** `Math.random()`, `Date.now()`, `new Date()`, `performance.now()`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `fetch`, `XMLHttpRequest`, `eval`, `Function` y `window.open`.
- **Alternativas deterministas incluidas en `'remotion'`:**
  - `seededRandom("semilla")` / `random("semilla")` para aleatoriedad reproducible.
  - `interpolate(input, inputRange, outputRange, { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing })`.
  - `interpolateColors(input, inputRange, outputColors)`.
  - `spring({ frame, fps, config, delay, from, to, durationInFrames })`.
  - `Easing` (`linear`, `quad`, `cubic`, `ease`, `in`, `out`, `inOut`, `bezier`).
- **Contrato del Inspector Visual:** las capas de primer nivel que quieras editar visualmente desde el Timeline e Inspector deben declararse como `<Sequence from={...} durationInFrames={...}><Componente prop="valor" num={10} flag={true} /></Sequence>` usando props literales primitivas.

---

## 5. Estructura completa del repositorio

```text
├── server.ts                         # Servidor Express + Vite middleware y API REST local
├── .env.example                      # Plantilla de variables (GEMINI_API_KEY, PIPER_TTS_URL, PORT)
├── package.json                      # Dependencias y scripts (dev, build, start, lint)
├── PROMPT.md                         # Prompt técnico autocontenido para IAs externas
├── GUIA_CASO_PRACTICO.md             # Caso práctico: presentador centrado + cards en órbita
│
├── tts-service/                      # Microservicio FastAPI + Piper TTS ONNX local (puerto 8001)
│   ├── main.py                       # Servidor REST con lifespan, /health y /tts (WAV en memoria)
│   ├── requirements.txt              # fastapi, uvicorn, piper-tts==1.8.0, pydantic
│   ├── .env.example                  # Rutas de modelo ONNX, CORS y límite de caracteres
│   ├── README.md                     # Guía de instalación, descarga de voz ONNX y uso con Studio
│   └── models/                       # Carpeta local para archivos .onnx y .onnx.json
│
├── src/
│   ├── App.tsx                       # Estado global, historial undo/redo, compilación y vistas
│   ├── types/
│   │   └── studio.ts                 # Tipos centrales (proyectos, assets, módulos src/, lab, IA)
│   ├── components/
│   │   ├── Header.tsx                # Barra superior, pestañas, Guía rápida y Exportar
│   │   ├── ProjectExplorer.tsx       # Panel izquierdo: proyectos, módulos src/ y recursos/upload
│   │   ├── PreviewPlayer.tsx         # Visor central, formatos 16:9/9:16/1:1 y toggles de panel
│   │   ├── TimelineAndCodePanel.tsx  # Panel inferior: multipista, waveform y editor TSX
│   │   ├── VisualInspector.tsx       # Panel derecho: props tipadas, <Audio>, <Avatar3D> y promoción
│   │   ├── SharedLibraryView.tsx     # Vista Biblioteca (@framecode/elements)
│   │   ├── BrandsView.tsx            # Vista Marca y Tokens
│   │   ├── AgentGatewayView.tsx      # Vista Asistente IA (TSX+Guion+TTS, Solo TTS, TSX, Guion)
│   │   ├── NewProjectModal.tsx       # Modal de creación de proyectos locales
│   │   └── RenderExportModal.tsx     # Renderizado WebM local y exportación portable
│   ├── engine/
│   │   ├── remotionMath.ts           # spring, interpolate, interpolateColors, Easing, seededRandom
│   │   ├── remotionContext.tsx       # Contexto de frame/FPS, <Sequence>, <Loop> y <Audio>
│   │   ├── compositionEvaluator.tsx  # Ejecutor aislado en sandbox (React, remotion, elements)
│   │   ├── tsxSync.ts                # Validador determinista, parser AST y codemods
│   │   ├── audioTiming.ts            # Parseo ffprobe, picos PCM y retiming automático con Audio
│   │   ├── tourGuide.ts              # Recorrido guiado interactivo con driver.js
│   │   └── *.test.ts                 # Pruebas unitarias del motor y sincronización de audio
│   ├── library/
│   │   ├── renderElements.tsx        # Implementación runtime de los componentes compartidos
│   │   ├── seedLibrary.ts            # Definiciones iniciales del catálogo @framecode/elements
│   │   ├── seedBrands.ts             # Identidades visuales iniciales
│   │   └── seedProjects.ts           # Proyectos semilla (SIMU, ML, Publicidad)
│   └── server/
│       ├── storage.ts                # Persistencia confinada en workspace/, library/ y laboratory/
│       ├── sandboxCompiler.ts        # Bundler multi-archivo esbuild.build confinado a src/
│       ├── sandboxCompiler.test.ts   # Pruebas unitarias de bundling y confinamiento src/
│       ├── mediaProbe.ts             # Sanitización de subidas y ejecución segura ffprobe/ffmpeg
│       ├── piperTtsClient.ts         # Cliente HTTP opcional hacia el microservicio Piper FastAPI
│       └── geminiAgent.ts            # Cliente Gemini (TSX, Guion, flujo unificado y TTS)
│
├── workspace/                        # Proyectos de usuario persistidos en disco
│   └── <proyecto>/
│       ├── project.json              # Manifiesto de composiciones y recursos
│       ├── package.json              # Dependencias del proyecto
│       ├── public/                   # Recursos multimedia subidos + audios TTS .wav
│       └── src/                      # Composiciones y módulos locales (.tsx/.ts/.jsx/.js/.json)
│
├── library/                          # Biblioteca compartida persistida en disco
│   ├── brands.json                   # Paletas y tokens de motion
│   └── elements/<id>/                # metadata.json, index.tsx y README.md por elemento
│
└── laboratory/                       # Entorno aislado del laboratorio técnico
    ├── LaboratoryView.tsx            # UI de experimentos y notas técnicas
    ├── labValidators.ts              # Validadores deterministas LAB-01..LAB-14
    ├── labValidators.test.ts         # Pruebas unitarias del laboratorio
    ├── seedLabExperiments.ts         # Definición inicial de LAB-01..LAB-14
    └── experiments.json              # Resultados y notas persistidas en disco
```

---

## 6. API REST del servidor local

| Método | Ruta | Propósito |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Verifica estado del servidor y disponibilidad de `GEMINI_API_KEY`. |
| `GET` / `POST` | `/api/projects` | Lista proyectos de `workspace/` o crea un proyecto nuevo con composición vacía. |
| `PUT` | `/api/projects/:projectId` | Guarda cambios en metadatos, composiciones TSX y lista de recursos. |
| `POST` | `/api/projects/:projectId/export` | Resuelve dependencias (`self-contained` o `workspace`) e incluye módulos `src/`. |
| `POST` | `/api/projects/:projectId/assets/upload` | Sube archivos reales a `public/`, analiza con `ffprobe` y extrae waveform PCM con `ffmpeg`. |
| `GET` | `/workspace/:projectId/public/*` | Sirve recursos multimedia locales con soporte HTTP byte-range. |
| `GET` | `/api/projects/:projectId/files` | Lista archivos `.tsx/.ts/.jsx/.js/.json` dentro de `src/`. |
| `GET` / `PUT` / `DELETE` | `/api/projects/:projectId/files/content` | Lee, crea/actualiza o elimina módulos auxiliares dentro de `src/`. |
| `POST` | `/api/compile-tsx` | Valida determinismo y compila bundle CJS multi-archivo con `esbuild.build`. |
| `GET` / `POST` | `/api/library` | Lista elementos de `@framecode/elements` con mapa de uso o promueve cambios. |
| `GET` / `PUT` | `/api/brands` | Lee o actualiza identidades en `library/brands.json`. |
| `GET` / `PUT` | `/api/lab/experiments` | Lee o actualiza suite de laboratorio (`laboratory/experiments.json`). |
| `PUT` | `/api/lab/experiments/:id` | Actualiza estado, evidencia o notas de un experimento puntual. |
| `POST` | `/api/lab/reset` | Reinicia los 14 experimentos a `pending`. |
| `POST` | `/api/agent/generate-tsx` | Genera propuesta TSX validada con Gemini (`gemini-4-hydrogen`). |
| `POST` | `/api/agent/storyboard` | Genera guion estructurado por escenas. |
| `POST` | `/api/agent/tts` | Sintetiza audio `.wav` con Gemini TTS (`gemini-3.8-flash-lite-tts`), analiza con `ffprobe`/`ffmpeg` y registra el asset. |
| `POST` | `/api/agent/generate-unified` | Genera TSX + Guion + audios TTS por escena + retiming automático con `ffprobe`. |

---

## 7. Pruebas automatizadas y scripts

- **Verificar tipos TypeScript:**
  ```bash
  npm run lint
  ```
- **Compilar frontend para producción:**
  ```bash
  npm run build
  ```
- **Ejecutar toda la suite de pruebas unitarias (motor determinista, AST `tsxSync`, `audioTiming`, sandbox multi-archivo `esbuild.build` y validadores `LAB-01..LAB-14`):**
  ```bash
  npx tsx --test src/engine/*.test.ts src/server/*.test.ts laboratory/*.test.ts
  ```

---

## 8. Documentos complementarios

- **[`GUIA_CASO_PRACTICO.md`](./GUIA_CASO_PRACTICO.md):** tutorial paso a paso para construir un video con presentador grabado centrado y tarjetas animadas en órbita (imagen superior + texto inferior).
- **[`PROMPT.md`](./PROMPT.md):** prompt técnico autocontenido con las firmas exactas de `'remotion'` y `@framecode/elements` para que modelos externos generen composiciones 100% compatibles con FrameCode Studio.
