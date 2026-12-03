import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';

export const TOUR_SEEN_STORAGE_KEY = 'framecode.studio.tourSeen.v1';

export function hasSeenStudioTour(): boolean {
  try {
    return window.localStorage.getItem(TOUR_SEEN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markStudioTourSeen(): void {
  try {
    window.localStorage.setItem(TOUR_SEEN_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage unavailability
  }
}

export interface TourPanelControls {
  ensureStudioView: () => void;
  ensurePanelsVisible: (panels: {
    left?: boolean;
    bottom?: boolean;
    right?: boolean;
  }) => void;
  onComplete?: () => void;
}

export interface TourHandle {
  destroy: () => void;
}

export function startStudioTour(controls: TourPanelControls): TourHandle {
  controls.ensureStudioView();
  controls.ensurePanelsVisible({ left: true, bottom: true, right: true });

  const steps: DriveStep[] = [
    {
      element: '[data-tour="studio-explorer"]',
      popover: {
        title: 'Panel lateral izquierdo: Explorador',
        description:
          'Alterna entre proyectos locales, crea composiciones vacías, navega el árbol de nodos JSX y registra recursos multimedia. Usa el icono superior derecho del panel para retraerlo.',
        side: 'right',
        align: 'start',
      },
    },
    {
      element: '[data-tour="studio-preview"]',
      popover: {
        title: 'Área de previsualización determinista',
        description:
          'Reproduce la composición fotograma a fotograma a FPS exactos o cambia el formato entre 16:9, 9:16 y 1:1. Cuando ocultas paneles laterales o el inferior, el lienzo se adapta automáticamente.',
        side: 'bottom',
        align: 'center',
      },
    },
    {
      element: '[data-tour="studio-panel-toggles"]',
      popover: {
        title: 'Controles de paneles retráctiles',
        description:
          'Muestra u oculta el panel izquierdo, el panel inferior o el inspector derecho desde aquí en cualquier momento sin perder el código TSX ni el estado de edición.',
        side: 'bottom',
        align: 'end',
      },
    },
    {
      element: '[data-tour="studio-timeline"]',
      popover: {
        title: 'Panel inferior: Timeline y Código TSX',
        description:
          'Desplaza secuencias en el tiempo (-15f / +15f), inspecciona las pistas y formas de onda de audio y edita directamente la fuente de verdad en TSX con compilación esbuild.',
        side: 'top',
        align: 'center',
      },
    },
    {
      element: '[data-tour="studio-inspector"]',
      popover: {
        title: 'Panel lateral derecho: Inspector visual',
        description:
          'Modifica tiempos y propiedades tipadas (textos, tipografía, colores y transformación) sincronizadas bidireccionalmente con el TSX, inserta desde @framecode/elements o promueve variantes.',
        side: 'left',
        align: 'start',
      },
    },
    {
      element: '[data-tour="studio-header-actions"]',
      popover: {
        title: 'Guía rápida y Exportación',
        description:
          'Exporta un video WebM local o un paquete autocontenido cuando termines. Puedes repetir este recorrido en cualquier momento desde «Guía rápida».',
        side: 'bottom',
        align: 'end',
      },
    },
  ];

  const driverObj = driver({
    showProgress: true,
    animate: true,
    allowClose: true,
    overlayColor: '#020617',
    overlayOpacity: 0.72,
    stagePadding: 6,
    stageRadius: 10,
    popoverClass: 'framecode-tour-popover',
    nextBtnText: 'Siguiente',
    prevBtnText: 'Anterior',
    doneBtnText: 'Finalizar',
    progressText: '{{current}} de {{total}}',
    steps,
    onHighlightStarted: (_el, step) => {
      const selector = typeof step.element === 'string' ? step.element : '';
      if (selector.includes('studio-explorer')) {
        controls.ensurePanelsVisible({ left: true });
      } else if (selector.includes('studio-timeline')) {
        controls.ensurePanelsVisible({ bottom: true });
      } else if (selector.includes('studio-inspector')) {
        controls.ensurePanelsVisible({ right: true });
      }
    },
    onDestroyed: () => {
      markStudioTourSeen();
      controls.onComplete?.();
    },
  });

  // Give React one layout frame to expand panels and switch to Studio before highlighting
  const timerId = window.setTimeout(() => {
    driverObj.drive();
  }, 120);

  return {
    destroy: () => {
      window.clearTimeout(timerId);
      if (driverObj.isActive()) {
        driverObj.destroy();
      }
    },
  };
}
