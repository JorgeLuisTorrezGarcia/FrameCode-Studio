# FrameCode Studio

> Especificación conceptual, requisitos y planificación técnica de un estudio local de producción audiovisual programática.

| Campo | Descripción |
| --- | --- |
| Versión del documento | 0.4 — borrador consolidado |
| Fecha | 30 de noviembre de 2026 |
| Estado | Investigación y definición técnica |
| Finalidad | Producción audiovisual personal |
| Motor principal | Remotion |
| Fuente de verdad audiovisual | TypeScript + TSX |
| Plataforma | Aplicación web local (`localhost`) |
| Modelo de biblioteca | Centralizada y compartida entre proyectos |

Este documento consolida las decisiones de las tres sesiones de planificación socrática y la investigación documental realizada hasta el momento. No representa una implementación terminada ni resultados de pruebas experimentales. Las decisiones aprobadas se distinguen de las propuestas de arquitectura y los aspectos pendientes de validación.

## 1. Visión del proyecto

FrameCode Studio es un estudio híbrido de creación audiovisual programática orientado a producir videos mediante código TSX, edición visual, componentes reutilizables y asistencia opcional de inteligencia artificial.

El sistema deberá permitir iniciar una composición vacía y construir un video original combinando elementos, animaciones, efectos, transiciones, recursos multimedia y escenas. Los diseños realizados podrán convertirse en recursos reutilizables de una biblioteca central, facilitando nuevas producciones sin repetir implementaciones.

FrameCode no pretende replicar un editor audiovisual tradicional como Premiere, CapCut o DaVinci Resolve. Se especializará en motion graphics, demostraciones de software, contenido educativo y producción audiovisual personalizada mediante programación.

### 1.1. Objetivo general

Desarrollar un entorno web de ejecución local que facilite la creación, edición, organización, reutilización y renderizado de composiciones audiovisuales mediante Remotion, con una biblioteca compartida de recursos programáticos y capacidades de asistencia por IA.

### 1.2. Objetivos específicos

- Aprovechar las capacidades nativas de Remotion antes de desarrollar funcionalidades equivalentes.
- Construir una biblioteca audiovisual centralizada, accesible desde todos los proyectos.
- Combinar edición visual y libertad de programación en TypeScript y TSX.
- Facilitar la construcción de videos desde un lienzo vacío.
- Crear un sistema de diseño audiovisual (*Motion Design System*) coherente y extensible.
- Permitir reutilizar diseños, escenas y plantillas sin que estas condicionen el inicio de una composición.
- Integrar herramientas especializadas cuando aporten capacidades verificables.
- Mantener el procesamiento y almacenamiento principal en el equipo local.
- Facilitar la asistencia de agentes para producir código, guiones, escenas, voz, subtítulos y recursos.
- Documentar las decisiones técnicas, licencias, limitaciones y resultados experimentales.

## 2. Decisiones aprobadas

| ID | Aspecto | Decisión |
| --- | --- | --- |
| D-01 | Enfoque | Estudio híbrido de producción audiovisual. |
| D-02 | Finalidad | Herramienta personal de producción de contenido. |
| D-03 | Conectividad | Procesamiento local, con servicios externos opcionales. |
| D-04 | Edición | Inspector visual y código TSX. |
| D-05 | Inicio creativo | Composición vacía. |
| D-06 | Libertad de edición | Propiedades, posicionamiento, combinación de elementos, keyframes y curvas de animación. |
| D-07 | Motor principal | Remotion, como base de investigación y desarrollo. |
| D-08 | Estrategia de implementación | Arquitectura híbrida: FrameCode + Remotion Studio. |
| D-09 | Fuente de verdad | TSX (*Code-first*). |
| D-10 | Plataforma | Aplicación web local mediante `localhost`. |
| D-11 | Hardware | Capacidad suficiente declarada por el usuario; sin restricciones iniciales ni necesidad de especificaciones en esta etapa. |
| D-12 | Biblioteca | Central compartida entre proyectos. Sustituye la decisión anterior de copias independientes. |
| D-13 | Asistencia IA | Generación de código TSX, guiones y organización de escenas, recursos multimedia, voz y subtítulos. |

La biblioteca compartida es el único cambio respecto de las decisiones previamente acordadas. La selección de su taxonomía definitiva (atómica, prediseñada o híbrida) continúa pendiente.

## 3. Casos de uso prioritarios

| Tipo de contenido | Capacidades principales |
| --- | --- |
| Presentación y demostración de proyectos web | Mockups, capturas de interfaces, animaciones de navegación, cursores, tarjetas, recorridos y presentación de funcionalidades. |
| Educación en programación, IA y ciencia de datos | Código resaltado, fórmulas, diagramas, visualización de datos, simulaciones y explicaciones animadas. |
| Redes sociales y marca personal | Formatos verticales, subtítulos dinámicos, tipografía cinética, identidad visual y piezas promocionales. |
| Publicidad de productos y servicios | Presentaciones de producto, imágenes, efectos, textos comerciales, transiciones y llamadas a la acción. |

SIMU (Sistema Interactivo de Movilidad Urbana) es un caso real disponible para probar la presentación de aplicaciones web. Su uso en el laboratorio no limita el alcance general de FrameCode.

## 4. Flujo de producción audiovisual

1. Crear un proyecto local y configurar nombre, dimensiones, FPS, duración e identidad visual.
2. Iniciar una composición vacía registrada en Remotion.
3. Construir escenas incorporando elementos de la biblioteca compartida o escribiendo componentes específicos.
4. Modificar propiedades, posiciones, escalas, animaciones, efectos, keyframes y curvas mediante Studio y TSX.
5. Incorporar imágenes, videos, audio, narración, subtítulos y otros recursos.
6. Previsualizar y validar la composición, sus dependencias y su sincronización temporal.
7. Renderizar y exportar el resultado localmente.
8. Identificar recursos reutilizables y, de manera deliberada, promoverlos al catálogo central.

Las plantillas serán una capacidad de reutilización, no una condición para comenzar a crear un video.

## 5. Arquitectura conceptual

La propuesta inicial es un monolito modular local. Los módulos son responsabilidades lógicas, no microservicios independientes.

```mermaid
flowchart TD
    U[Usuario] --> F[FrameCode web local]
    U --> S[Remotion Studio]
    F --> B[Backend local]
    B --> W[Proyectos TSX]
    B --> C[Biblioteca audiovisual compartida]
    W --> C
    S --> W
    S --> C
    W --> R[Remotion Renderer]
    R --> O[Exportación local]
    A[Agentes y proveedores IA opcionales] --> B
```

### 5.1. Módulos funcionales propuestos

| Módulo | Responsabilidad |
| --- | --- |
| Workspace | Crear, abrir, guardar, organizar e importar proyectos. |
| Asset Manager | Gestionar imágenes, videos, audio, fuentes y recursos SVG. |
| Design System | Administrar tokens, identidades visuales y convenciones de movimiento. |
| Element Library | Catalogar y distribuir componentes, animaciones, efectos y transiciones compartidos. |
| Template Engine | Reutilizar escenas, composiciones y diseños configurables. |
| Editor | Aprovechar Remotion Studio para edición visual y TSX; ampliar capacidades solo cuando sea necesario. |
| Render Engine | Compilar y exportar, controlar trabajos de renderizado, errores, progreso y calidad. |
| Agent Gateway | Integrar agentes y proveedores de IA opcionales con autorización explícita. |

### 5.2. Fuente de verdad: TSX

El código de las composiciones será la fuente de verdad audiovisual. Los archivos JSON podrán almacenar información complementaria, como metadatos, preferencias y configuraciones del catálogo, sin duplicar la lógica de la composición.

La arquitectura debe evitar una sincronización bidireccional general entre TSX y un formato propietario de escenas. FrameCode, Studio y los agentes trabajarán sobre el código y los recursos autorizados del proyecto.

Para facilitar la edición individual desde Studio, se favorecerán nodos JSX explícitos cuando corresponda. Los bucles y las expresiones dinámicas seguirán siendo válidos para elementos agrupados o generados procedimentalmente, aunque pueden limitar la edición visual individual.

### 5.3. Arquitectura física propuesta

| Capa | Tecnología candidata |
| --- | --- |
| Lenguaje | TypeScript |
| Interfaz local | React + Vite |
| Backend | Node.js |
| Edición audiovisual | Remotion Studio |
| Previsualización integrada | Remotion Player |
| Compilación y exportación | Remotion Bundler y Renderer |
| Validación de datos | Zod |
| Persistencia inicial | Archivos TSX, JSON y sistema de archivos |
| Persistencia avanzada | SQLite, solo si resulta necesario |
| Procesamiento multimedia | Mediabunny y/o FFmpeg según la tarea |
| Estilos | CSS y tokens de diseño |

Estas tecnologías complementarias y la organización física todavía son propuestas. La aplicación web local no requiere inicialmente Next.js, una aplicación de escritorio ni infraestructura de nube.

## 6. Biblioteca audiovisual centralizada y compartida

La biblioteca constituirá un recurso común para todos los proyectos de FrameCode. Su código fuente, metadatos, documentación y recursos reutilizables se mantendrán en una ubicación central, en lugar de duplicarse en cada proyecto.

```mermaid
flowchart TD
    C[Biblioteca compartida] --> A[Proyecto A: SIMU]
    C --> B[Proyecto B: Educación]
    C --> D[Proyecto C: Publicidad]
    A --> RA[Recursos específicos A]
    B --> RB[Recursos específicos B]
    D --> RD[Recursos específicos C]
```

### 6.1. Consecuencias de la decisión

- Los proyectos reutilizarán componentes mediante referencias o importaciones a la biblioteca común.
- Los archivos específicos de cada video permanecerán dentro de su proyecto: composiciones, escenas particulares, medios y configuración.
- Una mejora en el catálogo podrá beneficiar a varios proyectos, según el mecanismo de versionado adoptado.
- Los proyectos serán independientes en su contenido y ciclo de producción, pero no en las dependencias de la biblioteca audiovisual común.
- Una modificación incompatible en la biblioteca puede afectar proyectos existentes. Se requiere una política de compatibilidad, pruebas de regresión y control de versiones.
- La exportación de un proyecto fuera del entorno FrameCode deberá resolver explícitamente sus dependencias compartidas. Podría realizarse mediante paquetes versionados o una exportación autocontenida opcional; el mecanismo no está decidido.

### 6.2. Integración propuesta

Investigar un paquete local compartido o un espacio de trabajo de paquetes (*workspace*) que permita importar los componentes desde TSX. Ejemplo ilustrativo:

```tsx
import { AnimatedTitle } from '@framecode/elements';

export const Intro = () => <AnimatedTitle text="Mi proyecto" />;
```

El nombre del paquete es ilustrativo. Todavía no existe ni se ha seleccionado el mecanismo definitivo de distribución.

El sistema oficial Remotion Elements debe evaluarse con especial atención: su flujo de instalación puede copiar código al proyecto, mientras que nuestra decisión requiere una biblioteca compartida. No se asumirá que Studio Protocol resuelve directamente esta diferencia. El laboratorio deberá comprobar si es posible conservar las importaciones compartidas y obtener una edición visual satisfactoria.

### 6.3. Clasificación provisional de la biblioteca

| Familia | Recursos |
| --- | --- |
| Typography | Títulos, textos cinéticos, lower thirds, palabras resaltadas. |
| Backgrounds | Gradientes, mallas, ruido, cuadrículas y partículas. |
| Shapes & Paths | Figuras, flechas, trayectorias SVG, máscaras y conectores. |
| UI & Mockups | Navegadores, teléfonos, terminales, tarjetas y cursores. |
| Data & Education | Gráficos, fórmulas, diagramas, redes neuronales y código. |
| Animations | Entradas, salidas, desplazamientos, escalas y curvas. |
| Effects | Blur, glow, glitch, distorsiones y corrección de color. |
| Transitions | Fade, slide, wipe, zoom y otras transiciones. |
| Audio & Captions | Ondas, visualizadores, subtítulos y sincronización. |
| 3D & Characters | Objetos, cámaras, personajes y animación labial. |
| Scenes & Templates | Escenas completas y composiciones reutilizables. |
| Brands | Tokens, tipografías, paletas y configuraciones visuales. |

La organización en primitivas, elementos prediseñados y escenas es una propuesta que se definirá en la fase del Motion Design System. No se ha aprobado todavía la filosofía definitiva de construcción del catálogo.

### 6.4. Contrato técnico propuesto para los recursos

Cada recurso debería contar con propiedades tipadas, valores predeterminados, documentación, ejemplo, metadatos y previsualización. Cuando corresponda, deberá ser editable desde Studio, adaptable a diferentes resoluciones y compatible con el renderizado offline.

```text
AnimatedTitle/
├── index.tsx
├── schema.ts
├── defaults.ts
├── metadata.json
├── preview.webp
├── README.md
└── tests/
```

Los grupos de propiedades comunes serán transformación, apariencia, tipografía, tiempo, animación, efectos, layout y contenido, sin obligar a todos los elementos a implementar controles irrelevantes.

## 7. Investigación técnica de Remotion

Remotion es la plataforma principal seleccionada. La investigación realizada es documental; aún no se ha validado el comportamiento de cada API mediante pruebas de concepto ni se ha fijado una versión definitiva.

### 7.1. Inventario de capacidades

| Área | API o paquetes relevantes |
| --- | --- |
| Composición y tiempo | `Composition`, `Still`, `Folder`, `Sequence`, `Series`, `Loop`, `Freeze`, `AbsoluteFill` |
| Movimiento | `useCurrentFrame`, `useVideoConfig`, `interpolate`, `interpolateColors`, `spring`, `Easing`, `random`, `@remotion/animation-utils` |
| Geometría | `@remotion/shapes`, `@remotion/paths`, `@remotion/noise` |
| Tipografía y layout | `@remotion/fonts`, `@remotion/layout-utils`, `@remotion/rounded-text-box` |
| Efectos | `@remotion/effects`, `@remotion/motion-blur`, HTML-in-canvas (según compatibilidad) |
| Transiciones | `@remotion/transitions` |
| Multimedia | `@remotion/media`, `@remotion/media-utils`, `staticFile` |
| Subtítulos | `@remotion/captions`, `@remotion/install-whisper-cpp` |
| Edición visual | `Interactive.create`, `InteractivitySchema`, `@remotion/studio`, `@remotion/studio-protocol` |
| Previsualización | `@remotion/player` |
| Renderizado | `@remotion/bundler`, `@remotion/renderer` |
| Calidad | `@remotion/zod-types`, `@remotion/eslint-plugin`, `@remotion/eslint-config` |
| Gráficos avanzados | `@remotion/three`, `@remotion/lottie`, `@remotion/rive`, `@remotion/skia` |
| Animación externa | `@remotion/gsap` |
| Experimentación adicional | `@remotion/web-renderer`, `@remotion/video-matting`, `@remotion/whisper-webgpu` |

La prioridad es conocer el ecosistema y seleccionar dependencias por necesidad, no instalar todos los paquetes automáticamente. Se evitarán APIs deprecadas y servicios de renderizado en nube dentro del MVP. Los nombres y capacidades concretas deberán contrastarse con la versión de Remotion que se fije.

### 7.2. Contrato temporal y determinismo

El estado de una animación deberá poder calcularse para cualquier fotograma sin depender de la reproducción de los anteriores.

```text
tiempo_en_segundos = fotograma / FPS
```

Se utilizarán mecanismos de Remotion como `useCurrentFrame`, `interpolate` y `spring`. Las librerías externas deberán demostrar que permiten controlar su estado temporal de manera reproducible. No se utilizarán relojes en tiempo real, aleatoriedad no controlada ni animaciones autónomas como fundamento del render.

### 7.3. Limitaciones relevantes

| Limitación | Estrategia propuesta |
| --- | --- |
| Edición visual condicionada por la estructura TSX | Diseñar componentes interactivos compatibles y validar sus controles. |
| Animaciones basadas en el reloj real | Sincronizar con fotogramas o búsqueda temporal determinista. |
| Escenas complejas y procesamiento gráfico costoso | Medir rendimiento y optimizar en función del caso. |
| Restricciones del renderizado en navegador | Priorizar el renderer de Node.js para exportaciones. |
| Dependencia de fuentes y medios remotos | Almacenar recursos necesarios localmente. |
| Generación de voz y medios no integrada de forma universal | Usar proveedores especializados opcionales. |
| Simulaciones con estado acumulado | Precalcular o reconstruir estados reproducibles. |
| Edición de cualquier código React arbitrario no garantizada | Mantener la edición TSX como alternativa y estudiar restricciones del inspector. |
| Licencia propia de Remotion | Verificar términos vigentes para el uso personal y las dependencias. |

## 8. Tecnologías complementarias

Las siguientes tecnologías son candidatas, no dependencias definitivamente aprobadas.

| Tecnología | Aporte potencial | Decisión provisional |
| --- | --- | --- |
| GSAP | Timelines y animaciones complejas; integración con Remotion | Comparar con Remotion nativo y revisar licencia. |
| Anime.js | Timelines y animación SVG; alternativa a GSAP | Comparar determinismo y complejidad. |
| HyperFrames | Motor HTML/CSS/JS alternativo y referencia para agentes | Investigar por separado; no integrarlo como segundo motor en el MVP. |
| Shiki | Resaltado de código fuente | Prioritaria para educación. |
| KaTeX | Renderizado de fórmulas matemáticas | Prioritaria para educación. |
| D3.js | Gráficos, escalas y diagramas | Prioritaria para visualización de datos. |
| Mediabunny | Inspección y procesamiento multimedia | Prioritaria para evaluación. |
| Lucide | Iconos SVG | Candidata. |
| FFmpeg | Conversión y procesamiento audiovisual | Complemento cuando sea necesario. |
| Whisper.cpp | Transcripción local | Complemento. |
| Piper | Síntesis de voz local | Experimental. |
| Three.js | Escenas 3D | Según necesidad. |
| PixiJS | Gráficos 2D acelerados | Experimental. |
| Lottie y Rive | Animaciones vectoriales y personajes | Según necesidad. |
| Motion Canvas | Animaciones explicativas | Referencia arquitectónica. |
| Playwright | Capturas de aplicaciones y pruebas | Candidata. |
| Monaco Editor | Edición de código integrada | Fase posterior. |

Otras herramientas mencionadas para evaluación futura incluyen Rough.js, Matter.js, Rapier, Rhubarb Lip Sync y Blender. No se incorporarán sin un caso de uso justificado.

La evaluación deberá considerar compatibilidad temporal, disponibilidad offline, licencia, rendimiento, mantenibilidad y aporte funcional. Como propuesta inicial de ponderación: 25 %, 20 %, 20 %, 15 %, 10 % y 10 %, respectivamente. Una incompatibilidad crítica de licencia o funcionamiento local podrá descartar una candidata independientemente de su puntuación.

## 9. Requisitos funcionales del MVP

Priorización MoSCoW propuesta, pendiente de ratificación definitiva. La biblioteca compartida se añade como requisito explícito derivado de la nueva decisión aprobada.

| ID | Requisito | Prioridad |
| --- | --- | --- |
| RF-01 | Crear proyectos locales. | Must |
| RF-02 | Crear composiciones vacías. | Must |
| RF-03 | Configurar resolución, FPS y duración. | Must |
| RF-04 | Abrir proyectos en Remotion Studio. | Must |
| RF-05 | Administrar recursos multimedia. | Must |
| RF-06 | Consultar un catálogo visual de elementos. | Must |
| RF-07 | Incorporar elementos reutilizables desde la biblioteca compartida. | Must |
| RF-08 | Editar propiedades visualmente. | Must |
| RF-09 | Modificar keyframes y curvas compatibles. | Must |
| RF-10 | Aplicar efectos y transiciones. | Must |
| RF-11 | Editar código TSX. | Must |
| RF-12 | Renderizar videos localmente. | Must |
| RF-13 | Guardar escenas como plantillas. | Should |
| RF-14 | Administrar múltiples identidades visuales. | Should |
| RF-15 | Deshacer cambios y recuperar versiones. | Should |
| RF-16 | Generar código mediante agentes. | Should |
| RF-17 | Generar guiones y organizar escenas. | Should |
| RF-18 | Transcribir audio y generar subtítulos. | Should |
| RF-19 | Generar voz mediante IA. | Could |
| RF-20 | Generar imágenes y videos mediante IA. | Could |
| RF-21 | Editor visual completamente propio. | Won't (MVP) |
| RF-22 | Múltiples motores de renderizado. | Won't (MVP) |
| RF-23 | Colaboración multiusuario. | Won't (MVP) |
| RF-24 | Renderizado en la nube. | Won't (MVP) |
| RF-25 | Mantener un catálogo central compartido por los proyectos, evitando copias independientes por defecto. | Must |

## 10. Requisitos no funcionales

- **Privacidad:** almacenamiento local de proyectos y recursos; uso de proveedores externos solo cuando se autorice.
- **Disponibilidad:** edición y renderizado offline después de instalar las dependencias y recursos necesarios.
- **Reproducibilidad:** versiones identificables de dependencias, recursos compartidos y código fuente.
- **Portabilidad:** posibilidad de exportar proyectos con sus dependencias resueltas, sin exigir FrameCode como formato propietario.
- **Seguridad:** no ejecutar código TSX externo o generado por IA automáticamente sin revisión y autorización; limitar el acceso del backend a archivos permitidos y evaluar aislamiento de procesos.
- **Mantenibilidad:** módulos desacoplados, documentación, pruebas y reglas de compatibilidad para la biblioteca compartida.
- **Rendimiento:** configurar recursos y concurrencia en función de pruebas reales; no se fijan objetivos absolutos sin mediciones.
- **Costos:** priorizar opciones gratuitas adecuadas al uso personal y verificar las licencias aplicables.
- **Calidad visual:** previsualización y render consistentes; soporte de formatos horizontal, vertical y cuadrado cuando el diseño sea adaptable.

## 11. Inteligencia artificial

La integración de IA será opcional y no constituirá una dependencia obligatoria del flujo de edición y renderizado. Se contempla la separación lógica de responsabilidades:

| Rol | Responsabilidad |
| --- | --- |
| Planificador audiovisual | Guion, storyboard, escenas y duración. |
| Generador de código | Construcción y modificación de TSX. |
| Asistente de diseño y medios | Preparación de recursos visuales y adaptación a estilos. |
| Asistente de audio | Voz, transcripción y subtítulos. |
| Validador | Revisión de tipos, dependencias, recursos y render de prueba. |

Estos roles podrían implementarse con un único modelo y herramientas especializadas; no se ha aprobado una arquitectura multiagente específica. La revisión humana y la edición visual conservarán el control final. Se investigarán las Agent Skills oficiales de Remotion para orientar el código generado.

## 12. Estructura de directorios propuesta

La estructura se actualiza para reflejar la biblioteca compartida. Los nombres y la estrategia de paquetes son ilustrativos.

```text
FrameCode/
├── studio/
│   ├── frontend/
│   └── backend/
├── library/                     # Código audiovisual compartido
│   ├── elements/
│   ├── animations/
│   ├── effects/
│   ├── transitions/
│   ├── scenes/
│   ├── templates/
│   ├── brands/
│   ├── assets/
│   └── tests/
├── workspace/                   # Proyectos y composiciones particulares
│   ├── SIMU/
│   ├── MachineLearning/
│   └── Publicidad/
├── laboratory/
│   ├── remotion/
│   ├── gsap/
│   ├── animejs/
│   └── hyperframes/
└── docs/
    ├── research/
    ├── architecture/
    ├── decisions/
    └── benchmarks/
```

Estructura conceptual de un proyecto:

```text
SIMU/
├── package.json                 # Declara dependencias, incluida la biblioteca
├── remotion.config.ts
├── tsconfig.json
├── project.json                 # Metadatos
├── public/
│   ├── audio/
│   ├── images/
│   ├── videos/
│   └── fonts/
├── src/
│   ├── index.ts
│   ├── Root.tsx
│   ├── Compositions/
│   ├── Scenes/
│   ├── Components/              # Solo componentes específicos del proyecto
│   ├── Assets/
│   └── Styles/
└── out/
```

La ubicación de los lockfiles dependerá del mecanismo de dependencias elegido. Los componentes genéricos no deberán duplicarse en `Components/` de cada proyecto. También habrá que definir cómo se resuelven los medios compartidos durante la compilación y el renderizado.

## 13. Laboratorio técnico y aceptación

| ID | Prueba de concepto |
| --- | --- |
| LAB-01 | Crear y renderizar una composición vacía. |
| LAB-02 | Probar el inspector visual con componentes TSX propios y compartidos. |
| LAB-03 | Editar keyframes, curvas y comprobar persistencia en código. |
| LAB-04 | Probar el catálogo, Studio Protocol y la integración de Elements con la biblioteca compartida. |
| LAB-05 | Validar efectos nativos y personalizados. |
| LAB-06 | Validar transiciones estándar y avanzadas. |
| LAB-07 | Comparar Remotion nativo, GSAP y Anime.js. |
| LAB-08 | Integrar Shiki, KaTeX y D3. |
| LAB-09 | Procesar audio, generar subtítulos y sincronizarlos. |
| LAB-10 | Evaluar Three.js y gráficos avanzados. |
| LAB-11 | Validar reutilización entre proyectos, cambios compatibles, versionado y portabilidad. |
| LAB-12 | Comprobar edición y renderizado sin conexión. |

Las escenas experimentales incluirán tipografía cinética, partículas, composición 3D, audio y subtítulos, demostración de una aplicación y diseños adaptables. Cada prueba conservará código, documentación, resultados visuales y mediciones.

### 13.1. Métricas

Tiempo de renderizado, fotogramas por segundo, memoria RAM y VRAM, consumo de CPU, fluidez de previsualización, reproducibilidad visual de fotogramas, tamaño de salida y esfuerzo de implementación. Las comparaciones usarán condiciones equivalentes de hardware, resolución, FPS, duración y complejidad.

### 13.2. Criterios de aceptación propuestos

| ID | Resultado esperado |
| --- | --- |
| QA-01 | Editar y renderizar offline con los recursos previamente instalados. |
| QA-02 | Obtener resultados visuales consistentes al renderizar fotogramas repetidos y fuera de orden. |
| QA-03 | Conservar en TSX los cambios de propiedades compatibles realizados desde Studio. |
| QA-04 | Incorporar un elemento sin reescribir manualmente su implementación. |
| QA-05 | Mantener un diseño válido al cambiar la resolución en elementos adaptables. |
| QA-06 | Conservar cambios al cerrar y reabrir un proyecto. |
| QA-07 | Exportar un proyecto con código, recursos y dependencias compartidas resueltas. |
| QA-08 | Detectar errores de código generado antes del render definitivo. |
| QA-09 | Cancelar un render y gestionar procesos y salidas incompletas. |
| QA-10 | Evitar la ejecución automática de código externo no autorizado. |
| QA-11 | Utilizar un mismo recurso central desde dos proyectos sin duplicar su código. |
| QA-12 | Detectar regresiones por cambios en componentes compartidos y preservar una estrategia de recuperación. |

No se han ejecutado estas pruebas ni obtenido métricas todavía.

## 14. Roadmap

| Fase | Actividad | Estado |
| --- | --- | --- |
| 0.1 | Visión y objetivos | Definidos |
| 0.2 | Flujo creativo y casos de uso | Definidos |
| 0.3 | Requisitos y arquitectura conceptual | Definición inicial; requisitos detallados propuestos |
| 0.4 | Investigación de Remotion | Revisión documental inicial realizada; auditoría exhaustiva pendiente |
| 0.5 | Tecnologías complementarias | Candidatas identificadas; evaluación pendiente |
| 0.6 | Licencias, seguridad y rendimiento | Investigación parcial |
| 1.0 | Laboratorio de pruebas de concepto | Pendiente |
| 2.0 | Motion Design System y taxonomía audiovisual | Pendiente |
| 3.0 | Biblioteca audiovisual compartida | Pendiente |
| 4.0 | Implementación de FrameCode Studio | Pendiente |
| 5.0 | Integración agéntica | Pendiente |
| 6.0 | Optimización y consolidación | Pendiente |

El orden podrá ajustarse según los resultados del laboratorio. Antes de implementar el catálogo completo, se priorizarán las pruebas de integración entre Studio, TSX y la biblioteca compartida.

## 15. Documentación y decisiones pendientes

Se recomienda conservar la investigación en archivos Markdown y utilizar ADR (*Architecture Decision Records*) para documentar contexto, alternativas, decisión, justificación y consecuencias.

```text
docs/
├── 00-VISION.md
├── 01-REQUIREMENTS.md
├── research/
│   ├── REMOTION-API.md
│   ├── REMOTION-LIMITATIONS.md
│   ├── GSAP.md
│   ├── ANIMEJS.md
│   ├── HYPERFRAMES.md
│   ├── ALTERNATIVES.md
│   └── LICENSES.md
├── architecture/
│   ├── SYSTEM-DESIGN.md
│   └── COMPONENT-STANDARD.md
├── decisions/
│   └── ADR-001-RENDER-ENGINE.md
└── benchmarks/
    └── METHODOLOGY.md
```

Estos archivos adicionales constituyen una propuesta de organización, no documentos ya creados.

Puntos pendientes de resolución:

- Filosofía de biblioteca: piezas atómicas, elementos prediseñados o modelo híbrido.
- Taxonomía definitiva de elementos, animaciones, efectos, transiciones, presets, escenas y plantillas.
- Mecanismo de distribución y versionado de la biblioteca central.
- Compatibilidad de las importaciones compartidas con el inspector y Studio Protocol.
- Gestión de recursos compartidos, cambios incompatibles y exportaciones portables.
- Versiones concretas de Remotion y tecnologías complementarias.
- Ratificación de las prioridades del MVP, arquitectura física y contratos de componentes.
- Auditoría de licencias y resultados de pruebas experimentales.

## 16. Referencias técnicas para la investigación

Fuentes oficiales identificadas en la planificación anterior. Se incluyen como punto de consulta; no se ha realizado una nueva verificación exhaustiva de su contenido al consolidar este documento.

### Remotion

- [API de Remotion](https://www.remotion.dev/docs/api)
- [Elements](https://www.remotion.dev/docs/elements)
- [Creación de Elements](https://www.remotion.dev/docs/elements/creating)
- [Studio e interactividad](https://www.remotion.dev/docs/studio/interactivity)
- [Buenas prácticas de interactividad](https://www.remotion.dev/docs/studio/interactivity-best-practices)
- [Studio Protocol](https://www.remotion.dev/docs/studio-protocol)
- [Player](https://www.remotion.dev/docs/player)
- [Efectos](https://www.remotion.dev/docs/effects)
- [Catálogo de efectos](https://www.remotion.dev/effects/)
- [Plantillas](https://www.remotion.dev/templates)
- [Agent Skills](https://www.remotion.dev/docs/agents/)
- [Licencias](https://www.remotion.dev/license)

### Tecnologías complementarias

- [GSAP](https://gsap.com/docs/v3/)
- [Anime.js](https://animejs.com/)
- [HyperFrames](https://github.com/heygen-com/hyperframes)
- [Shiki](https://shiki.style/)
- [KaTeX](https://katex.org/)
- [D3.js](https://d3js.org/)
- [Mediabunny](https://mediabunny.dev/)
- [Lucide](https://lucide.dev/)
- [Three.js](https://threejs.org/)
- [PixiJS](https://pixijs.com/)
- [FFmpeg](https://ffmpeg.org/)
- [Whisper.cpp](https://github.com/ggml-org/whisper.cpp)
- [Piper](https://github.com/OHF-Voice/piper1-gpl)
- [Motion Canvas](https://motioncanvas.io/)
- [Playwright](https://playwright.dev/)
- [Monaco Editor](https://microsoft.github.io/monaco-editor/)

---

**Principio rector:** FrameCode debe facilitar la creación audiovisual original y la reutilización de una biblioteca común, preservando la libertad de TSX y aprovechando Remotion Studio antes de reinventar sus funcionalidades.
