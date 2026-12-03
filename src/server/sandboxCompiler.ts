import fs from 'fs';
import path from 'path';
import esbuild from 'esbuild';
import { validateTsxDeterminism } from '../engine/tsxSync';
import type { TsxValidationResult } from '../types/studio';
import { WORKSPACE_DIR, resolveConfinedPath, sanitizeSlug } from './storage';

const ALLOWED_EXTERNAL_PACKAGES = new Set([
  'react',
  'remotion',
  '@framecode/elements',
]);

export const ALLOWED_LOCAL_EXTENSIONS = new Set([
  '.tsx',
  '.ts',
  '.jsx',
  '.js',
  '.json',
]);

const RESOLUTION_SUFFIXES = [
  '',
  '.tsx',
  '.ts',
  '.jsx',
  '.js',
  '.json',
  `${path.sep}index.tsx`,
  `${path.sep}index.ts`,
  `${path.sep}index.jsx`,
  `${path.sep}index.js`,
];

export interface ProjectSourceFileInfo {
  path: string; // Relative to project root, e.g. "src/Compositions/Escena2.tsx"
  relativeToSrc: string; // Relative to src/, e.g. "Compositions/Escena2.tsx"
  extension: string;
  sizeBytes: number;
}

export interface CompileSandboxResult {
  ok: boolean;
  validation: TsxValidationResult;
  compiledJs: string | null;
  resolvedImports: string[];
}

export function isAllowedLocalExtension(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return ALLOWED_LOCAL_EXTENSIONS.has(ext);
}

/**
 * Resolves a project-relative path strictly inside workspace/<projectId>/src/.
 * Accepts paths with or without leading "src/".
 */
export function resolveProjectSrcFile(
  projectId: string,
  relPath: string,
  baseWorkspaceDir = WORKSPACE_DIR
): { srcDir: string; absPath: string; projectRelPath: string; srcRelPath: string } {
  const safeId = sanitizeSlug(projectId);
  if (!safeId) {
    throw new Error('ID de proyecto inválido.');
  }

  const normalizedInput = relPath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/^src\//, '');

  if (!normalizedInput || normalizedInput.includes('\0')) {
    throw new Error('Ruta de archivo local inválida.');
  }

  const srcDir = resolveConfinedPath(baseWorkspaceDir, safeId, 'src');
  const absPath = resolveConfinedPath(srcDir, normalizedInput);
  if (absPath === srcDir) {
    throw new Error('Debes especificar un archivo dentro de src/.');
  }
  if (!isAllowedLocalExtension(absPath)) {
    throw new Error(
      'Extensión no permitida. Solo se aceptan .tsx, .ts, .jsx, .js y .json.'
    );
  }

  const srcRelPath = path.relative(srcDir, absPath).replace(/\\/g, '/');
  return {
    srcDir,
    absPath,
    projectRelPath: `src/${srcRelPath}`,
    srcRelPath,
  };
}

export function listProjectSourceFiles(
  projectId: string,
  baseWorkspaceDir = WORKSPACE_DIR
): ProjectSourceFileInfo[] {
  const safeId = sanitizeSlug(projectId);
  if (!safeId) return [];
  const srcDir = resolveConfinedPath(baseWorkspaceDir, safeId, 'src');
  if (!fs.existsSync(srcDir)) return [];

  const results: ProjectSourceFileInfo[] = [];

  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      if (entry.isSymbolicLink()) continue;
      const fullPath = resolveConfinedPath(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && isAllowedLocalExtension(fullPath)) {
        const stat = fs.statSync(fullPath);
        const rel = path.relative(srcDir, fullPath).replace(/\\/g, '/');
        results.push({
          path: `src/${rel}`,
          relativeToSrc: rel,
          extension: path.extname(fullPath).toLowerCase(),
          sizeBytes: stat.size,
        });
      }
    }
  }

  walk(srcDir);
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

function getEsbuildLoader(filePath: string): esbuild.Loader {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.json') return 'json';
  if (ext === '.ts') return 'ts';
  if (ext === '.jsx') return 'jsx';
  if (ext === '.js') return 'js';
  return 'tsx';
}

function resolveConfinedModuleImport(
  importSpecifier: string,
  fromDir: string,
  srcDir: string
): string | null {
  const srcReal = fs.existsSync(srcDir) ? fs.realpathSync(srcDir) : srcDir;
  const normalizedBase = path.resolve(fromDir);
  if (
    normalizedBase !== srcDir &&
    !normalizedBase.startsWith(srcDir + path.sep)
  ) {
    return null;
  }

  for (const suffix of RESOLUTION_SUFFIXES) {
    const candidate = path.resolve(normalizedBase, importSpecifier + suffix);
    if (!candidate.startsWith(srcDir + path.sep)) {
      continue;
    }
    if (!isAllowedLocalExtension(candidate)) {
      continue;
    }
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const realCandidate = fs.realpathSync(candidate);
      if (!realCandidate.startsWith(srcReal + path.sep)) {
        continue;
      }
      return candidate;
    }
  }
  return null;
}

/**
 * Compiles a TSX entry composition together with relative imports (.tsx/.ts/.jsx/.js/.json)
 * strictly confined to workspace/<projectId>/src/ using esbuild.build.
 */
export async function compileSandboxComposition(params: {
  code: string;
  projectId?: string;
  entryFile?: string;
  baseWorkspaceDir?: string;
}): Promise<CompileSandboxResult> {
  const baseWorkspaceDir = params.baseWorkspaceDir ?? WORKSPACE_DIR;
  const entryValidation = validateTsxDeterminism(params.code);
  if (!entryValidation.valid) {
    return {
      ok: false,
      validation: entryValidation,
      compiledJs: null,
      resolvedImports: [],
    };
  }

  let srcDir: string | null = null;
  let entryAbsPath = '/virtual/src/Compositions/MainComposition.tsx';

  if (params.projectId) {
    const safeId = sanitizeSlug(params.projectId);
    if (safeId) {
      srcDir = resolveConfinedPath(baseWorkspaceDir, safeId, 'src');
      const requestedEntry = (
        params.entryFile || 'src/Compositions/MainComposition.tsx'
      )
        .replace(/\\/g, '/')
        .replace(/^\/+/, '');
      try {
        const resolvedEntry = resolveProjectSrcFile(
          safeId,
          requestedEntry,
          baseWorkspaceDir
        );
        entryAbsPath = resolvedEntry.absPath;
      } catch {
        entryAbsPath = resolveConfinedPath(
          srcDir,
          'Compositions',
          'MainComposition.tsx'
        );
      }
    }
  }

  const resolvedImports = new Set<string>();
  const aggregatedWarnings = [...entryValidation.warnings];

  const sandboxPlugin: esbuild.Plugin = {
    name: 'framecode-confined-sandbox',
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.kind === 'entry-point') {
          return {
            path: entryAbsPath,
            namespace: 'framecode-entry',
          };
        }

        if (ALLOWED_EXTERNAL_PACKAGES.has(args.path)) {
          return {
            path: args.path,
            external: true,
          };
        }

        if (args.path.startsWith('./') || args.path.startsWith('../')) {
          if (!srcDir) {
            return {
              errors: [
                {
                  text: `No se puede resolver "${args.path}" sin un proyecto activo con carpeta src/.`,
                },
              ],
            };
          }

          const fromDir = args.resolveDir || path.dirname(entryAbsPath);
          const resolved = resolveConfinedModuleImport(
            args.path,
            fromDir,
            srcDir
          );
          if (!resolved) {
            return {
              errors: [
                {
                  text: `Módulo local no encontrado o fuera de workspace/${sanitizeSlug(params.projectId || '')}/src/: "${args.path}"`,
                },
              ],
            };
          }

          const relToSrc = path.relative(srcDir, resolved).replace(/\\/g, '/');
          resolvedImports.add(`src/${relToSrc}`);
          return {
            path: resolved,
            namespace: 'framecode-local',
          };
        }

        return {
          errors: [
            {
              text: `Importación externa no permitida en sandbox: "${args.path}". Usa 'react', 'remotion', '@framecode/elements' o rutas relativas dentro de src/.`,
            },
          ],
        };
      });

      build.onLoad({ filter: /.*/, namespace: 'framecode-entry' }, () => ({
        contents: params.code,
        loader: 'tsx',
        resolveDir: path.dirname(entryAbsPath),
      }));

      build.onLoad({ filter: /.*/, namespace: 'framecode-local' }, (args) => {
        const fileContents = fs.readFileSync(args.path, 'utf-8');
        const loader = getEsbuildLoader(args.path);
        const relName = srcDir
          ? `src/${path.relative(srcDir, args.path).replace(/\\/g, '/')}`
          : path.basename(args.path);

        if (loader === 'json') {
          try {
            JSON.parse(fileContents);
          } catch (err) {
            return {
              errors: [
                {
                  text: `JSON inválido en ${relName}: ${err instanceof Error ? err.message : 'error de sintaxis'}`,
                },
              ],
            };
          }
          return {
            contents: fileContents,
            loader: 'json',
          };
        }

        const modValidation = validateTsxDeterminism(fileContents);
        if (!modValidation.valid) {
          return {
            errors: modValidation.errors.map((e) => ({
              text: `[${relName}] ${e}`,
            })),
          };
        }

        return {
          contents: fileContents,
          loader,
          resolveDir: path.dirname(args.path),
        };
      });
    },
  };

  try {
    const result = await esbuild.build({
      entryPoints: [entryAbsPath],
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'neutral',
      mainFields: ['module', 'main'],
      jsx: 'transform',
      jsxFactory: 'React.createElement',
      jsxFragment: 'React.Fragment',
      target: 'es2022',
      logLevel: 'silent',
      plugins: [sandboxPlugin],
    });

    const output = result.outputFiles?.[0]?.text ?? null;
    if (!output) {
      return {
        ok: false,
        validation: {
          valid: false,
          errors: ['esbuild no generó salida compilada.'],
          warnings: aggregatedWarnings,
        },
        compiledJs: null,
        resolvedImports: Array.from(resolvedImports),
      };
    }

    return {
      ok: true,
      validation: {
        valid: true,
        errors: [],
        warnings: aggregatedWarnings,
      },
      compiledJs: output,
      resolvedImports: Array.from(resolvedImports),
    };
  } catch (err) {
    const errors: string[] = [];
    if (
      err &&
      typeof err === 'object' &&
      'errors' in err &&
      Array.isArray((err as { errors: Array<{ text: string }> }).errors)
    ) {
      for (const e of (err as { errors: Array<{ text: string }> }).errors) {
        errors.push(e.text);
      }
    } else {
      errors.push(
        err instanceof Error ? err.message : 'Error de compilación TSX multi-archivo'
      );
    }

    return {
      ok: false,
      validation: {
        valid: false,
        errors,
        warnings: aggregatedWarnings,
      },
      compiledJs: null,
      resolvedImports: Array.from(resolvedImports),
    };
  }
}
