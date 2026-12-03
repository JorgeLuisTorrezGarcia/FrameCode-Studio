import type { BrandIdentity } from '../types/studio';

export const SEED_BRANDS: BrandIdentity[] = [
  {
    id: 'simu-brand',
    name: 'SIMU Movilidad Urbana',
    description:
      'Identidad institucional para demostraciones de software cívico, mapas de rutas y paneles de movilidad.',
    palette: {
      background: '#0B1120',
      surface: '#131C31',
      primary: '#2563EB',
      secondary: '#0EA5E9',
      accent: '#10B981',
      text: '#F8FAFC',
      muted: '#94A3B8',
    },
    typography: {
      displayFont: 'Plus Jakarta Sans',
      bodyFont: 'Plus Jakarta Sans',
      monoFont: 'JetBrains Mono',
    },
    motion: {
      defaultEasing: 'spring',
      springDamping: 14,
      springStiffness: 120,
    },
    radiusScale: 12,
  },
  {
    id: 'edu-tech-brand',
    name: 'Academia Código & IA',
    description:
      'Sistema visual de alto contraste para cápsulas educativas de programación, matemáticas y ciencia de datos.',
    palette: {
      background: '#090D16',
      surface: '#111827',
      primary: '#3B82F6',
      secondary: '#6366F1',
      accent: '#F59E0B',
      text: '#F1F5F9',
      muted: '#94A3B8',
    },
    typography: {
      displayFont: 'Plus Jakarta Sans',
      bodyFont: 'Plus Jakarta Sans',
      monoFont: 'JetBrains Mono',
    },
    motion: {
      defaultEasing: 'easeOut',
      springDamping: 16,
      springStiffness: 140,
    },
    radiusScale: 10,
  },
  {
    id: 'editorial-light-brand',
    name: 'Estudio Editorial Claro',
    description:
      'Estética limpia sobre fondo claro para presentaciones de producto, lanzamientos y piezas comerciales.',
    palette: {
      background: '#F8FAFC',
      surface: '#FFFFFF',
      primary: '#0F172A',
      secondary: '#334155',
      accent: '#2563EB',
      text: '#0F172A',
      muted: '#64748B',
    },
    typography: {
      displayFont: 'Plus Jakarta Sans',
      bodyFont: 'Plus Jakarta Sans',
      monoFont: 'JetBrains Mono',
    },
    motion: {
      defaultEasing: 'easeInOut',
      springDamping: 18,
      springStiffness: 110,
    },
    radiusScale: 8,
  },
];
