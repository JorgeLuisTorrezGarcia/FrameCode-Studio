import fs from 'fs';
import path from 'path';
import { SEED_BRANDS } from '../library/seedBrands';
import { SEED_LAB_EXPERIMENTS } from '../../laboratory/seedLabExperiments';
import { SEED_LIBRARY_ELEMENTS } from '../library/seedLibrary';
import { SEED_PROJECTS } from '../library/seedProjects';
import { SEED_SCENE_TEMPLATES } from '../engine/sceneTemplates';
import type {
  BrandIdentity,
  CompositionConfig,
  LabExperiment,
  LibraryElement,
  SceneTemplate,
  StudioProject,
} from '../types/studio';

const ROOT_DIR = process.cwd();
export const WORKSPACE_DIR = path.resolve(ROOT_DIR, 'workspace');
export const LIBRARY_DIR = path.resolve(ROOT_DIR, 'library');
export const LABORATORY_DIR = path.resolve(ROOT_DIR, 'laboratory');

export function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function resolveConfinedPath(baseDir: string, ...segments: string[]): string {
  const target = path.resolve(baseDir, ...segments);
  const normalizedBase = baseDir.endsWith(path.sep) ? baseDir : baseDir + path.sep;
  if (!target.startsWith(normalizedBase) && target !== baseDir) {
    throw new Error('Acceso fuera del directorio permitido.');
  }
  return target;
}

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function initLocalStorage() {
  ensureDir(WORKSPACE_DIR);
  ensureDir(LIBRARY_DIR);
  ensureDir(LABORATORY_DIR);
  ensureDir(resolveConfinedPath(LIBRARY_DIR, 'elements'));

  const brandsPath = resolveConfinedPath(LIBRARY_DIR, 'brands.json');
  if (!fs.existsSync(brandsPath)) {
    fs.writeFileSync(brandsPath, JSON.stringify(SEED_BRANDS, null, 2), 'utf-8');
  }

  const templatesPath = resolveConfinedPath(LIBRARY_DIR, 'scene-templates.json');
  if (!fs.existsSync(templatesPath)) {
    fs.writeFileSync(
      templatesPath,
      JSON.stringify(SEED_SCENE_TEMPLATES, null, 2),
      'utf-8'
    );
  }

  const labPath = resolveConfinedPath(LABORATORY_DIR, 'experiments.json');
  if (!fs.existsSync(labPath)) {
    fs.writeFileSync(
      labPath,
      JSON.stringify(SEED_LAB_EXPERIMENTS, null, 2),
      'utf-8'
    );
  }

  for (const el of SEED_LIBRARY_ELEMENTS) {
    const elDir = resolveConfinedPath(LIBRARY_DIR, 'elements', el.id);
    ensureDir(elDir);
    const metaPath = resolveConfinedPath(elDir, 'metadata.json');
    if (!fs.existsSync(metaPath)) {
      const { code, readme, ...meta } = el;
      fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
      fs.writeFileSync(resolveConfinedPath(elDir, 'index.tsx'), code, 'utf-8');
      fs.writeFileSync(resolveConfinedPath(elDir, 'README.md'), readme, 'utf-8');
    }
  }

  for (const project of SEED_PROJECTS) {
    const projDir = resolveConfinedPath(WORKSPACE_DIR, project.meta.id);
    const projectJsonPath = resolveConfinedPath(projDir, 'project.json');
    if (!fs.existsSync(projectJsonPath)) {
      saveProjectToDisk(project);
    }
  }
}

export function listBrandsFromDisk(): BrandIdentity[] {
  const brandsPath = resolveConfinedPath(LIBRARY_DIR, 'brands.json');
  if (!fs.existsSync(brandsPath)) return SEED_BRANDS;
  try {
    return JSON.parse(fs.readFileSync(brandsPath, 'utf-8')) as BrandIdentity[];
  } catch {
    return SEED_BRANDS;
  }
}

export function saveBrandsToDisk(brands: BrandIdentity[]) {
  const brandsPath = resolveConfinedPath(LIBRARY_DIR, 'brands.json');
  fs.writeFileSync(brandsPath, JSON.stringify(brands, null, 2), 'utf-8');
}

export function listSceneTemplatesFromDisk(): SceneTemplate[] {
  const tplPath = resolveConfinedPath(LIBRARY_DIR, 'scene-templates.json');
  if (!fs.existsSync(tplPath)) return SEED_SCENE_TEMPLATES;
  try {
    const parsed = JSON.parse(fs.readFileSync(tplPath, 'utf-8')) as SceneTemplate[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : SEED_SCENE_TEMPLATES;
  } catch {
    return SEED_SCENE_TEMPLATES;
  }
}

export function saveSceneTemplatesToDisk(templates: SceneTemplate[]) {
  ensureDir(LIBRARY_DIR);
  const tplPath = resolveConfinedPath(LIBRARY_DIR, 'scene-templates.json');
  fs.writeFileSync(tplPath, JSON.stringify(templates, null, 2), 'utf-8');
}

export function listLibraryElementsFromDisk(): LibraryElement[] {
  const elementsRoot = resolveConfinedPath(LIBRARY_DIR, 'elements');
  if (!fs.existsSync(elementsRoot)) return SEED_LIBRARY_ELEMENTS;

  const dirs = fs
    .readdirSync(elementsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  const items: LibraryElement[] = [];
  for (const dir of dirs) {
    try {
      const elDir = resolveConfinedPath(elementsRoot, dir);
      const metaPath = resolveConfinedPath(elDir, 'metadata.json');
      if (!fs.existsSync(metaPath)) continue;
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
      const codePath = resolveConfinedPath(elDir, 'index.tsx');
      const readmePath = resolveConfinedPath(elDir, 'README.md');
      const code = fs.existsSync(codePath)
        ? fs.readFileSync(codePath, 'utf-8')
        : '';
      const readme = fs.existsSync(readmePath)
        ? fs.readFileSync(readmePath, 'utf-8')
        : '';
      items.push({ ...meta, code, readme });
    } catch {
      // Skip malformed entry safely
    }
  }
  return items;
}

export function saveLibraryElementToDisk(element: LibraryElement) {
  const safeId = sanitizeSlug(element.id);
  if (!safeId) throw new Error('ID de elemento inválido');
  const elDir = resolveConfinedPath(LIBRARY_DIR, 'elements', safeId);
  ensureDir(elDir);
  const { code, readme, ...meta } = { ...element, id: safeId };
  fs.writeFileSync(
    resolveConfinedPath(elDir, 'metadata.json'),
    JSON.stringify(meta, null, 2),
    'utf-8'
  );
  fs.writeFileSync(
    resolveConfinedPath(elDir, 'index.tsx'),
    code || '',
    'utf-8'
  );
  fs.writeFileSync(
    resolveConfinedPath(elDir, 'README.md'),
    readme || '',
    'utf-8'
  );
}

export function listProjectsFromDisk(): StudioProject[] {
  if (!fs.existsSync(WORKSPACE_DIR)) return [];
  const dirs = fs
    .readdirSync(WORKSPACE_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  const projects: StudioProject[] = [];
  for (const dir of dirs) {
    const p = readProjectFromDisk(dir);
    if (p) projects.push(p);
  }
  return projects.sort((a, b) =>
    b.meta.updatedAt.localeCompare(a.meta.updatedAt)
  );
}

export function readProjectFromDisk(projectId: string): StudioProject | null {
  const safeId = sanitizeSlug(projectId);
  if (!safeId) return null;
  try {
    const projDir = resolveConfinedPath(WORKSPACE_DIR, safeId);
    const projectJsonPath = resolveConfinedPath(projDir, 'project.json');
    if (!fs.existsSync(projectJsonPath)) return null;
    const raw = JSON.parse(fs.readFileSync(projectJsonPath, 'utf-8')) as {
      meta: StudioProject['meta'];
      assets: StudioProject['assets'];
      compositions: Array<Omit<CompositionConfig, 'tsxCode'>>;
    };

    const compositions: CompositionConfig[] = raw.compositions.map((comp) => {
      const safeEntry = comp.entryFile.replace(/^\/+/, '');
      const tsxPath = resolveConfinedPath(projDir, safeEntry);
      const tsxCode = fs.existsSync(tsxPath)
        ? fs.readFileSync(tsxPath, 'utf-8')
        : '';
      return { ...comp, tsxCode };
    });

    return {
      meta: raw.meta,
      assets: raw.assets ?? [],
      compositions,
    };
  } catch {
    return null;
  }
}

export function saveProjectToDisk(project: StudioProject) {
  const safeId = sanitizeSlug(project.meta.id);
  if (!safeId) throw new Error('ID de proyecto inválido');

  const projDir = resolveConfinedPath(WORKSPACE_DIR, safeId);
  ensureDir(projDir);
  ensureDir(resolveConfinedPath(projDir, 'src', 'Compositions'));
  ensureDir(resolveConfinedPath(projDir, 'public'));

  const pkgJson = {
    name: `framecode-project-${safeId}`,
    private: true,
    version: '1.0.0',
    dependencies: project.meta.dependencies,
  };
  fs.writeFileSync(
    resolveConfinedPath(projDir, 'package.json'),
    JSON.stringify(pkgJson, null, 2),
    'utf-8'
  );

  const compManifest = project.compositions.map(({ tsxCode, entryFile, ...rest }) => {
    const cleanEntry = entryFile.replace(/^\/+/, '');
    const tsxPath = resolveConfinedPath(projDir, cleanEntry);
    ensureDir(path.dirname(tsxPath));
    fs.writeFileSync(tsxPath, tsxCode, 'utf-8');
    return { ...rest, entryFile: cleanEntry };
  });

  const manifest = {
    meta: { ...project.meta, id: safeId, updatedAt: new Date().toISOString() },
    assets: project.assets,
    compositions: compManifest,
  };

  fs.writeFileSync(
    resolveConfinedPath(projDir, 'project.json'),
    JSON.stringify(manifest, null, 2),
    'utf-8'
  );
}

export function listLabExperimentsFromDisk(): LabExperiment[] {
  const labPath = resolveConfinedPath(LABORATORY_DIR, 'experiments.json');
  if (!fs.existsSync(labPath)) {
    return SEED_LAB_EXPERIMENTS;
  }
  try {
    const parsed = JSON.parse(
      fs.readFileSync(labPath, 'utf-8')
    ) as LabExperiment[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return SEED_LAB_EXPERIMENTS;
    }
    return parsed;
  } catch {
    return SEED_LAB_EXPERIMENTS;
  }
}

export function saveLabExperimentsToDisk(experiments: LabExperiment[]) {
  ensureDir(LABORATORY_DIR);
  const labPath = resolveConfinedPath(LABORATORY_DIR, 'experiments.json');
  fs.writeFileSync(labPath, JSON.stringify(experiments, null, 2), 'utf-8');
}


