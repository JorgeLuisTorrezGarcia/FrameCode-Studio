import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  compileSandboxComposition,
  listProjectSourceFiles,
  resolveProjectSrcFile,
} from './src/server/sandboxCompiler';
import {
  WORKSPACE_DIR,
  initLocalStorage,
  listBrandsFromDisk,
  listLabExperimentsFromDisk,
  listLibraryElementsFromDisk,
  listProjectsFromDisk,
  listSceneTemplatesFromDisk,
  readProjectFromDisk,
  resolveConfinedPath,
  sanitizeSlug,
  saveBrandsToDisk,
  saveLabExperimentsToDisk,
  saveLibraryElementToDisk,
  saveProjectToDisk,
  saveSceneTemplatesToDisk,
} from './src/server/storage';
import { SEED_LAB_EXPERIMENTS } from './laboratory/seedLabExperiments';
import {
  createEmptyCompositionTsx,
  extractExplicitElements,
  extractImportedLibrarySymbols,
  replaceAssetUrlInTsx,
  validateTsxDeterminism,
} from './src/engine/tsxSync';
import {
  generateStoryboardWithAI,
  generateTsxCompositionWithAI,
  generateUnifiedTsxAndScriptWithAI,
  synthesizeSpeechWithGemini,
} from './src/server/geminiAgent';
import {
  getConfiguredPiperUrl,
  synthesizeSpeechWithPiper,
} from './src/server/piperTtsClient';
import {
  inferAssetTypeFromFilename,
  parseGlbHeaderMetadata,
  retimeTsxWithMeasuredAudio,
  syncCaptionsWithTtsAudio,
} from './src/engine/audioTiming';
import {
  extractAudioWaveform,
  probeMediaFile,
  sanitizeUploadFilename,
} from './src/server/mediaProbe';
import {
  createStreamingMp4Session,
  getStreamingMp4Session,
  renderMp4WithFfmpeg,
} from './src/server/mp4Renderer';
import type {
  BrandIdentity,
  LabExperiment,
  LibraryElement,
  ProjectAsset,
  SceneTemplate,
  StudioProject,
  UnifiedSceneItem,
} from './src/types/studio';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  initLocalStorage();

  const app = express();

  // Serve local Three.js Draco WASM decoders so compressed .glb models work offline
  const dracoDir = path.resolve(
    process.cwd(),
    'node_modules/three/examples/jsm/libs/draco/gltf'
  );
  if (fs.existsSync(dracoDir)) {
    app.use('/vendor/draco', express.static(dracoDir, { dotfiles: 'deny' }));
  }

  // Serve per-project public media assets with byte-range & glTF MIME support
  app.use('/workspace/:projectId/public', (req, res, next) => {
    try {
      const safeId = sanitizeSlug(req.params.projectId);
      if (!safeId) return res.status(400).end();
      const publicDir = resolveConfinedPath(WORKSPACE_DIR, safeId, 'public');
      if (!fs.existsSync(publicDir)) return res.status(404).end();
      return express.static(publicDir, {
        dotfiles: 'deny',
        setHeaders: (staticRes, filePath) => {
          if (filePath.endsWith('.glb')) {
            staticRes.setHeader('Content-Type', 'model/gltf-binary');
          } else if (filePath.endsWith('.gltf')) {
            staticRes.setHeader('Content-Type', 'model/gltf+json');
          } else if (filePath.endsWith('.vtt')) {
            staticRes.setHeader('Content-Type', 'text/vtt; charset=utf-8');
          } else if (filePath.endsWith('.srt')) {
            staticRes.setHeader('Content-Type', 'text/plain; charset=utf-8');
          }
        },
      })(req, res, next);
    } catch {
      return res.status(400).end();
    }
  });

  // Real binary asset upload + FFprobe inspection + FFmpeg waveform extraction
  app.post(
    '/api/projects/:projectId/assets/upload',
    express.raw({ limit: '45mb', type: () => true }),
    async (req, res) => {
      try {
        const project = readProjectFromDisk(req.params.projectId);
        if (!project) {
          return res.status(404).json({ error: 'Proyecto no encontrado' });
        }

        const rawHeaderName = req.headers['x-filename'];
        const rawQueryName =
          typeof req.query.filename === 'string' ? req.query.filename : '';
        const rawName = decodeURIComponent(
          (Array.isArray(rawHeaderName) ? rawHeaderName[0] : rawHeaderName) ||
            rawQueryName
        );
        const safeFilename = sanitizeUploadFilename(rawName);
        const fileBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (fileBuffer.length === 0) {
          return res.status(400).json({ error: 'El archivo subido está vacío.' });
        }

        const publicDir = resolveConfinedPath(
          WORKSPACE_DIR,
          project.meta.id,
          'public'
        );
        fs.mkdirSync(publicDir, { recursive: true });

        const targetPath = resolveConfinedPath(publicDir, safeFilename);
        fs.writeFileSync(targetPath, fileBuffer);

        const mimeType = String(
          req.headers['content-type'] || 'application/octet-stream'
        ).split(';')[0];
        const assetType = inferAssetTypeFromFilename(safeFilename, mimeType);

        if (
          assetType === 'model3d' &&
          safeFilename.toLowerCase().endsWith('.glb')
        ) {
          const glbCheck = parseGlbHeaderMetadata(fileBuffer);
          if (!glbCheck.valid) {
            fs.unlinkSync(targetPath);
            return res.status(400).json({
              error: glbCheck.error || 'El archivo .glb no es válido.',
            });
          }
          const glbParts: string[] = [
            `GLB v${glbCheck.version ?? 2}`,
            `${glbCheck.meshCount} malla(s)`,
          ];
          if (glbCheck.hasMouthMorphs) glbParts.push('morphs de voz');
          else if (glbCheck.hasMorphTargets) glbParts.push('morph targets');
          if (glbCheck.hasSkeleton) glbParts.push('esqueleto');
          if (glbCheck.animationCount > 0) {
            glbParts.push(`${glbCheck.animationCount} anim.`);
          }

          const assetUrl = `/workspace/${project.meta.id}/public/${safeFilename}`;
          const newAsset: ProjectAsset = {
            id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: safeFilename,
            type: 'model3d',
            url: assetUrl,
            mimeType: 'model/gltf-binary',
            sizeBytes: fileBuffer.length,
            note: glbParts.join(' · '),
          };

          const filteredAssets = project.assets.filter(
            (a) => a.url !== assetUrl && a.name !== safeFilename
          );
          const updatedProject: StudioProject = {
            ...project,
            assets: [...filteredAssets, newAsset],
          };
          saveProjectToDisk(updatedProject);
          return res.status(201).json({ asset: newAsset, project: updatedProject });
        }

        const probed =
          assetType === 'model3d'
            ? { hasAudio: false, hasVideo: false }
            : await probeMediaFile(targetPath);
        const waveformPeaks =
          assetType === 'audio' || probed.hasAudio
            ? await extractAudioWaveform(targetPath, 48)
            : undefined;

        const assetUrl = `/workspace/${project.meta.id}/public/${safeFilename}`;
        const noteParts: string[] = [];
        if (probed.durationSec) noteParts.push(`${probed.durationSec.toFixed(2)}s`);
        if (probed.width && probed.height) {
          noteParts.push(`${probed.width}×${probed.height}`);
        }
        if (probed.sampleRate) {
          noteParts.push(`${Math.round(probed.sampleRate / 1000)}kHz`);
        }
        if (probed.codec) noteParts.push(probed.codec);

        const newAsset: ProjectAsset = {
          id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: safeFilename,
          type: assetType,
          url: assetUrl,
          mimeType,
          sizeBytes: fileBuffer.length,
          durationSec: probed.durationSec,
          width: probed.width,
          height: probed.height,
          fps: probed.fps,
          codec: probed.codec,
          sampleRate: probed.sampleRate,
          waveformPeaks:
            waveformPeaks && waveformPeaks.length > 0 ? waveformPeaks : undefined,
          note:
            noteParts.length > 0
              ? `ffprobe: ${noteParts.join(' · ')}`
              : assetType === 'model3d'
                ? 'Modelo 3D glTF local'
                : 'Archivo local subido al proyecto',
        };

        const filteredAssets = project.assets.filter(
          (a) => a.url !== assetUrl && a.name !== safeFilename
        );
        const updatedProject: StudioProject = {
          ...project,
          assets: [...filteredAssets, newAsset],
        };
        saveProjectToDisk(updatedProject);

        return res.status(201).json({ asset: newAsset, project: updatedProject });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Error procesando recurso multimedia';
        return res.status(400).json({ error: msg });
      }
    }
  );

  const mp4RenderMetaSchema = z.object({
    fps: z.number().int().min(12).max(60).default(30),
    totalFrames: z.number().int().min(1).max(18000).optional(),
    filename: z.string().max(100).optional(),
    audioTracks: z
      .array(
        z.object({
          src: z.string().min(1).max(300),
          from: z.number().min(0).max(36000),
          durationInFrames: z.number().min(1).max(36000),
          startFrom: z.number().min(0).max(36000).optional(),
          volume: z.number().min(0).max(2).optional(),
          playbackRate: z.number().min(0.5).max(2).optional(),
          muted: z.boolean().optional(),
          role: z.enum(['narration', 'music']).optional(),
          ducking: z.boolean().optional(),
          duckVolume: z.number().min(0.05).max(1).optional(),
        })
      )
      .max(24)
      .default([]),
  });

  // Server-side FFmpeg MP4 renderer (H.264 + multi-track AAC audio with ducking)
  app.post(
    '/api/projects/:projectId/render-mp4',
    express.raw({ limit: '250mb', type: () => true }),
    async (req, res) => {
      try {
        const project = readProjectFromDisk(req.params.projectId);
        if (!project) {
          return res.status(404).json({ error: 'Proyecto no encontrado' });
        }

        const rawMetaHeader = req.headers['x-render-meta'];
        const rawMetaStr = Array.isArray(rawMetaHeader)
          ? rawMetaHeader[0]
          : rawMetaHeader;
        if (!rawMetaStr) {
          return res
            .status(400)
            .json({ error: 'Faltan metadatos de renderizado x-render-meta.' });
        }

        let decodedMeta: unknown;
        try {
          decodedMeta = JSON.parse(decodeURIComponent(rawMetaStr));
        } catch {
          return res
            .status(400)
            .json({ error: 'Cabecera x-render-meta inválida.' });
        }

        const parsedMeta = mp4RenderMetaSchema.safeParse(decodedMeta);
        if (!parsedMeta.success) {
          return res
            .status(400)
            .json({ error: 'Parámetros de render MP4 inválidos.' });
        }

        const packedFrames = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.alloc(0);
        if (packedFrames.length === 0) {
          return res
            .status(400)
            .json({ error: 'No se recibieron datos de fotogramas.' });
        }

        const mp4Buffer = await renderMp4WithFfmpeg({
          projectId: project.meta.id,
          packedFrames,
          fps: parsedMeta.data.fps,
          audioTracks: parsedMeta.data.audioTracks,
        });

        const safeOutName = `${sanitizeSlug(parsedMeta.data.filename || project.meta.id) || 'video'}.mp4`;
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${safeOutName}"`
        );
        return res.status(200).send(mp4Buffer);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Error codificando MP4 en FFmpeg.';
        return res.status(500).json({ error: msg });
      }
    }
  );

  // Streaming FFmpeg MP4 chunk upload (low-RAM parallel capture + encoding)
  app.post(
    '/api/projects/:projectId/render-mp4/:sessionId/chunk',
    express.raw({ limit: '50mb', type: () => true }),
    async (req, res) => {
      try {
        const session = getStreamingMp4Session(req.params.sessionId);
        if (!session || session.projectId !== req.params.projectId) {
          return res
            .status(404)
            .json({ error: 'Sesión de renderizado streaming no encontrada.' });
        }
        const chunkBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (chunkBuf.length === 0) {
          return res
            .status(400)
            .json({ error: 'Bloque de fotogramas vacío.' });
        }
        const framesWritten = await session.writeChunk(chunkBuf);
        return res.status(200).json({ ok: true, framesWritten });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Error escribiendo fotogramas al stream FFmpeg.';
        return res.status(500).json({ error: msg });
      }
    }
  );

  app.use(express.json({ limit: '4mb' }));

  app.post('/api/projects/:projectId/render-mp4/start', (req, res) => {
    try {
      const project = readProjectFromDisk(req.params.projectId);
      if (!project) {
        return res.status(404).json({ error: 'Proyecto no encontrado' });
      }
      const parsed = mp4RenderMetaSchema.safeParse(req.body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: 'Parámetros iniciales de streaming MP4 inválidos.' });
      }
      const session = createStreamingMp4Session({
        projectId: project.meta.id,
        fps: parsed.data.fps,
        totalFrames: parsed.data.totalFrames,
        audioTracks: parsed.data.audioTracks,
      });
      return res.status(201).json({ sessionId: session.id });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar la sesión de streaming FFmpeg.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/projects/:projectId/render-mp4/:sessionId/finish', async (req, res) => {
    const session = getStreamingMp4Session(req.params.sessionId);
    if (!session || session.projectId !== req.params.projectId) {
      return res
        .status(404)
        .json({ error: 'Sesión de renderizado streaming no encontrada.' });
    }
    try {
      const mp4Buffer = await session.finish();
      const filenameHint =
        typeof req.body?.filename === 'string' && req.body.filename.trim()
          ? req.body.filename.trim()
          : projectSlugFallback(req.params.projectId);
      const safeOutName = `${sanitizeSlug(filenameHint) || 'video'}.mp4`;
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeOutName}"`
      );
      return res.status(200).send(mp4Buffer);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error finalizando MP4 en FFmpeg.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/projects/:projectId/render-mp4/:sessionId/cancel', (req, res) => {
    const session = getStreamingMp4Session(req.params.sessionId);
    if (session && session.projectId === req.params.projectId) {
      session.abort();
    }
    return res.status(200).json({ ok: true });
  });

  function projectSlugFallback(id: string): string {
    return sanitizeSlug(id) || 'video';
  }

  // Rename local project asset safely inside public/ and sync TSX references
  app.patch('/api/projects/:projectId/assets/:assetId', (req, res) => {
    const project = readProjectFromDisk(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }
    const schema = z.object({
      name: z.string().min(1).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Nombre de archivo inválido.' });
    }

    const assetIdx = project.assets.findIndex(
      (a) => a.id === req.params.assetId
    );
    if (assetIdx === -1) {
      return res.status(404).json({ error: 'Recurso no encontrado' });
    }

    const targetAsset = project.assets[assetIdx];
    const oldExt = path.extname(targetAsset.name).toLowerCase();
    const incomingRaw = parsed.data.name.trim();
    const candidateName = path.extname(incomingRaw)
      ? incomingRaw
      : `${incomingRaw}${oldExt}`;

    let safeNewName: string;
    try {
      safeNewName = sanitizeUploadFilename(candidateName);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Nombre no válido',
      });
    }

    const prefix = `/workspace/${project.meta.id}/public/`;
    const publicDir = resolveConfinedPath(
      WORKSPACE_DIR,
      project.meta.id,
      'public'
    );
    const oldUrl = targetAsset.url;
    const newUrl = `${prefix}${safeNewName}`;

    if (oldUrl.startsWith(prefix)) {
      const oldRel = oldUrl.slice(prefix.length);
      const oldAbs = resolveConfinedPath(publicDir, oldRel);
      const newAbs = resolveConfinedPath(publicDir, safeNewName);
      if (oldAbs !== newAbs && fs.existsSync(oldAbs)) {
        if (fs.existsSync(newAbs)) {
          return res.status(409).json({
            error: `Ya existe un archivo llamado "${safeNewName}" en public/.`,
          });
        }
        fs.renameSync(oldAbs, newAbs);
      }
    }

    const nextAssets = project.assets.map((a, idx) =>
      idx === assetIdx ? { ...a, name: safeNewName, url: newUrl } : a
    );
    const nextCompositions = project.compositions.map((c) => ({
      ...c,
      tsxCode: replaceAssetUrlInTsx(c.tsxCode, oldUrl, newUrl),
    }));
    const updatedProject: StudioProject = {
      ...project,
      assets: nextAssets,
      compositions: nextCompositions,
    };
    saveProjectToDisk(updatedProject);
    return res.json({ project: updatedProject, asset: nextAssets[assetIdx] });
  });

  // Delete project asset safely inside public/
  app.delete('/api/projects/:projectId/assets/:assetId', (req, res) => {
    const project = readProjectFromDisk(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }
    const targetAsset = project.assets.find(
      (a) => a.id === req.params.assetId
    );
    if (!targetAsset) {
      return res.status(404).json({ error: 'Recurso no encontrado' });
    }

    const remaining = project.assets.filter((a) => a.id !== targetAsset.id);
    const prefix = `/workspace/${project.meta.id}/public/`;
    const stillReferenced = remaining.some((a) => a.url === targetAsset.url);
    if (!stillReferenced && targetAsset.url.startsWith(prefix)) {
      try {
        const publicDir = resolveConfinedPath(
          WORKSPACE_DIR,
          project.meta.id,
          'public'
        );
        const rel = targetAsset.url.slice(prefix.length);
        const absPath = resolveConfinedPath(publicDir, rel);
        if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
          fs.unlinkSync(absPath);
        }
      } catch {
        // Ignore confined cleanup error if file was virtual
      }
    }

    const updatedProject: StudioProject = {
      ...project,
      assets: remaining,
    };
    saveProjectToDisk(updatedProject);
    return res.json({ project: updatedProject });
  });

  // Reusable Scene Templates API
  app.get('/api/templates', (_req, res) => {
    res.json({ templates: listSceneTemplatesFromDisk() });
  });

  app.post('/api/templates', (req, res) => {
    const schema = z.object({
      id: z.string().min(1).max(80).optional(),
      name: z.string().min(2).max(80),
      description: z.string().max(240).default(''),
      category: z.string().min(1).max(60).default('Personalizada'),
      durationInFrames: z.number().int().min(15).max(18000),
      elements: z
        .array(
          z.object({
            componentName: z.string().min(1).max(80),
            fromOffset: z.number().min(0).max(18000),
            durationInFrames: z.number().min(1).max(18000),
            props: z.record(
              z.string(),
              z.union([z.string(), z.number(), z.boolean()])
            ),
          })
        )
        .min(1)
        .max(30),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Datos de plantilla inválidos.' });
    }

    const current = listSceneTemplatesFromDisk();
    const newTpl: SceneTemplate = {
      id:
        sanitizeSlug(parsed.data.id || parsed.data.name) ||
        `tpl-${Date.now().toString(36)}`,
      name: parsed.data.name.trim(),
      description:
        parsed.data.description.trim() || 'Plantilla de escena reutilizable.',
      category: parsed.data.category.trim(),
      durationInFrames: parsed.data.durationInFrames,
      elements: parsed.data.elements,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    const filtered = current.filter((t) => t.id !== newTpl.id);
    const next = [newTpl, ...filtered];
    saveSceneTemplatesToDisk(next);
    return res.status(201).json({ template: newTpl, templates: next });
  });

  app.delete('/api/templates/:id', (req, res) => {
    const current = listSceneTemplatesFromDisk();
    const next = current.filter((t) => t.id !== req.params.id);
    if (next.length === current.length) {
      return res.status(404).json({ error: 'Plantilla no encontrada' });
    }
    saveSceneTemplatesToDisk(next);
    return res.json({ templates: next });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      hasPiperTts: Boolean(getConfiguredPiperUrl()),
    });
  });

  // Workspace projects
  app.get('/api/projects', (_req, res) => {
    res.json({ projects: listProjectsFromDisk() });
  });

  app.post('/api/projects', (req, res) => {
    const schema = z.object({
      name: z.string().min(2).max(80),
      description: z.string().max(300).optional(),
      category: z.string().max(60).optional(),
      brandId: z.string().min(1),
      width: z.number().int().min(320).max(3840).default(1920),
      height: z.number().int().min(320).max(3840).default(1080),
      fps: z.number().int().min(12).max(120).default(30),
      durationInFrames: z.number().int().min(30).max(18000).default(180),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Datos de proyecto inválidos', details: parsed.error.issues });
    }

    const baseSlug = sanitizeSlug(parsed.data.name) || `proyecto-${Date.now()}`;
    let id = baseSlug;
    let counter = 2;
    while (readProjectFromDisk(id)) {
      id = `${baseSlug}-${counter++}`;
    }

    const compName = 'MainComposition';
    const project: StudioProject = {
      meta: {
        id,
        name: parsed.data.name.trim(),
        description:
          parsed.data.description?.trim() ||
          'Proyecto audiovisual creado desde composición vacía.',
        category: parsed.data.category?.trim() || 'Personalizado',
        brandId: parsed.data.brandId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        dependencies: {
          remotion: '^4.0.0',
          '@framecode/elements': '^1.2.0',
        },
      },
      assets: [],
      compositions: [
        {
          id: `${id}-main`,
          name: 'Composición Principal',
          width: parsed.data.width,
          height: parsed.data.height,
          fps: parsed.data.fps,
          durationInFrames: parsed.data.durationInFrames,
          entryFile: `src/Compositions/${compName}.tsx`,
          backgroundColor: '#0B0F17',
          tsxCode: createEmptyCompositionTsx(compName),
        },
      ],
    };

    saveProjectToDisk(project);
    res.status(201).json({ project });
  });

  app.put('/api/projects/:projectId', (req, res) => {
    const existing = readProjectFromDisk(req.params.projectId);
    if (!existing) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }
    const body = req.body as StudioProject;
    if (!body?.meta || !Array.isArray(body.compositions)) {
      return res.status(400).json({ error: 'Estructura de proyecto inválida' });
    }
    const updated: StudioProject = {
      ...body,
      meta: {
        ...body.meta,
        id: existing.meta.id,
        updatedAt: new Date().toISOString(),
      },
    };
    saveProjectToDisk(updated);
    res.json({ project: updated });
  });

  app.post('/api/projects/:projectId/export', (req, res) => {
    const project = readProjectFromDisk(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }
    const mode = req.body?.mode === 'workspace' ? 'workspace' : 'self-contained';
    const allLibrary = listLibraryElementsFromDisk();
    const usedSymbols = new Set<string>();

    for (const comp of project.compositions) {
      for (const sym of extractImportedLibrarySymbols(comp.tsxCode)) {
        usedSymbols.add(sym);
      }
    }

    const resolvedElements = allLibrary.filter((el) =>
      usedSymbols.has(el.importName)
    );

    const files: Record<string, string> = {
      'package.json': JSON.stringify(
        {
          name: `framecode-${project.meta.id}`,
          private: true,
          version: '1.0.0',
          dependencies:
            mode === 'self-contained'
              ? { remotion: '^4.0.0', react: '^19.0.1' }
              : project.meta.dependencies,
        },
        null,
        2
      ),
      'project.json': JSON.stringify(project.meta, null, 2),
      'remotion.config.ts': `import { Config } from '@remotion/cli/config';\nConfig.setVideoImageFormat('jpeg');\n`,
    };

    for (const comp of project.compositions) {
      const rewrittenCode =
        mode === 'self-contained'
          ? comp.tsxCode.replace(
              /from\s+['"]@framecode\/elements['"]/g,
              "from '../shared-resolved/elements'"
            )
          : comp.tsxCode;
      files[comp.entryFile] = rewrittenCode;
    }

    // Include auxiliary local modules (scenes, utils, JSON) inside src/
    for (const srcFile of listProjectSourceFiles(project.meta.id)) {
      if (files[srcFile.path]) continue;
      try {
        const resolved = resolveProjectSrcFile(project.meta.id, srcFile.path);
        const rawContent = fs.readFileSync(resolved.absPath, 'utf-8');
        files[srcFile.path] =
          mode === 'self-contained' && srcFile.extension !== '.json'
            ? rawContent.replace(
                /from\s+['"]@framecode\/elements['"]/g,
                "from '../shared-resolved/elements'"
              )
            : rawContent;
      } catch {
        // Skip unreadable entry safely
      }
    }

    if (mode === 'self-contained') {
      const barrelExports = resolvedElements
        .map((el) => `export { ${el.importName} } from './${el.id}';`)
        .join('\n');
      files['src/shared-resolved/elements/index.ts'] = barrelExports;
      for (const el of resolvedElements) {
        files[`src/shared-resolved/elements/${el.id}.tsx`] = el.code;
      }
    }

    res.json({
      mode,
      projectId: project.meta.id,
      resolvedSymbolCount: resolvedElements.length,
      resolvedSymbols: Array.from(usedSymbols),
      files,
    });
  });

  // Confined local source files inside workspace/<projectId>/src/
  app.get('/api/projects/:projectId/files', (req, res) => {
    const project = readProjectFromDisk(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }
    const files = listProjectSourceFiles(project.meta.id);
    return res.json({ files });
  });

  app.get('/api/projects/:projectId/files/content', (req, res) => {
    const project = readProjectFromDisk(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }
    const reqPath = typeof req.query.path === 'string' ? req.query.path : '';
    try {
      const resolved = resolveProjectSrcFile(project.meta.id, reqPath);
      if (!fs.existsSync(resolved.absPath)) {
        return res.status(404).json({ error: 'Archivo local no encontrado' });
      }
      const content = fs.readFileSync(resolved.absPath, 'utf-8');
      return res.json({ path: resolved.projectRelPath, content });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Ruta de archivo inválida',
      });
    }
  });

  app.put('/api/projects/:projectId/files/content', (req, res) => {
    const project = readProjectFromDisk(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }
    const schema = z.object({
      path: z.string().min(1).max(200),
      content: z.string().max(500000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Datos de archivo inválidos' });
    }

    try {
      const resolved = resolveProjectSrcFile(project.meta.id, parsed.data.path);
      if (path.extname(resolved.absPath).toLowerCase() === '.json') {
        JSON.parse(parsed.data.content);
      }
      fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });
      fs.writeFileSync(resolved.absPath, parsed.data.content, 'utf-8');

      // If this file matches an entryFile of a composition, keep project response coherent
      const files = listProjectSourceFiles(project.meta.id);
      return res.json({
        ok: true,
        path: resolved.projectRelPath,
        files,
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Error guardando archivo local',
      });
    }
  });

  app.delete('/api/projects/:projectId/files/content', (req, res) => {
    const project = readProjectFromDisk(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }
    const reqPath = typeof req.query.path === 'string' ? req.query.path : '';
    try {
      const resolved = resolveProjectSrcFile(project.meta.id, reqPath);
      const isEntry = project.compositions.some(
        (c) => c.entryFile.replace(/^\/+/, '') === resolved.projectRelPath
      );
      if (isEntry) {
        return res.status(400).json({
          error: 'No se puede eliminar un archivo principal de composición.',
        });
      }
      if (fs.existsSync(resolved.absPath)) {
        fs.unlinkSync(resolved.absPath);
      }
      return res.json({
        ok: true,
        files: listProjectSourceFiles(project.meta.id),
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Error eliminando archivo local',
      });
    }
  });

  // Compile & validate TSX deterministically using confined multi-file esbuild.build
  app.post('/api/compile-tsx', async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const projectId =
      typeof req.body?.projectId === 'string' ? req.body.projectId : undefined;
    const entryFile =
      typeof req.body?.entryFile === 'string' ? req.body.entryFile : undefined;

    const result = await compileSandboxComposition({
      code,
      projectId,
      entryFile,
    });
    res.json(result);
  });

  // Central Shared Library (@framecode/elements)
  app.get('/api/library', (_req, res) => {
    const elements = listLibraryElementsFromDisk();
    const projects = listProjectsFromDisk();

    const usageMap: Record<string, string[]> = {};
    for (const el of elements) {
      usageMap[el.importName] = [];
    }
    for (const proj of projects) {
      const projSymbols = new Set<string>();
      for (const comp of proj.compositions) {
        for (const sym of extractImportedLibrarySymbols(comp.tsxCode)) {
          projSymbols.add(sym);
        }
      }
      for (const sym of projSymbols) {
        if (usageMap[sym]) {
          usageMap[sym].push(proj.meta.name);
        }
      }
    }

    res.json({ elements, usageMap });
  });

  app.post('/api/library', (req, res) => {
    const el = req.body as LibraryElement;
    if (!el?.id || !el?.name || !el?.importName) {
      return res
        .status(400)
        .json({ error: 'Faltan campos obligatorios del elemento' });
    }
    saveLibraryElementToDisk({
      ...el,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    res.status(201).json({ elements: listLibraryElementsFromDisk() });
  });

  // Brand Identities (Motion Design System)
  app.get('/api/brands', (_req, res) => {
    res.json({ brands: listBrandsFromDisk() });
  });

  app.put('/api/brands', (req, res) => {
    const brands = req.body?.brands as BrandIdentity[] | undefined;
    if (!Array.isArray(brands) || brands.length === 0) {
      return res.status(400).json({ error: 'Lista de marcas inválida' });
    }
    saveBrandsToDisk(brands);
    res.json({ brands });
  });

  // Technical Laboratory (isolated from production workspace)
  const labExperimentUpdateSchema = z.object({
    status: z.enum(['pending', 'passed', 'failed']).optional(),
    durationMs: z.number().nonnegative().optional(),
    lastRunAt: z.string().max(64).optional(),
    evidence: z.array(z.string().max(500)).max(20).optional(),
    notes: z.string().max(2000).optional(),
  });

  app.get('/api/lab/experiments', (_req, res) => {
    res.json({
      experiments: listLabExperimentsFromDisk(),
      environmentPath: 'laboratory/experiments.json',
    });
  });

  app.put('/api/lab/experiments/:id', (req, res) => {
    const parsed = labExperimentUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Datos de experimento inválidos' });
    }
    const existing = listLabExperimentsFromDisk();
    const idx = existing.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Experimento no encontrado' });
    }
    const updated: LabExperiment = {
      ...existing[idx],
      ...parsed.data,
    };
    const nextList = existing.map((item, i) => (i === idx ? updated : item));
    saveLabExperimentsToDisk(nextList);
    res.json({ experiment: updated, experiments: nextList });
  });

  app.put('/api/lab/experiments', (req, res) => {
    const list = req.body?.experiments;
    if (!Array.isArray(list) || list.length === 0) {
      return res.status(400).json({ error: 'Lista de experimentos inválida' });
    }
    const existing = listLabExperimentsFromDisk();
    const byId = new Map<string, LabExperiment>();
    for (const item of existing) {
      byId.set(item.id, item);
    }
    for (const incoming of list) {
      if (typeof incoming?.id !== 'string' || !byId.has(incoming.id)) continue;
      const parsed = labExperimentUpdateSchema.safeParse(incoming);
      if (!parsed.success) continue;
      const base = byId.get(incoming.id)!;
      byId.set(incoming.id, { ...base, ...parsed.data });
    }
    const nextList = Array.from(byId.values());
    saveLabExperimentsToDisk(nextList);
    res.json({ experiments: nextList });
  });

  app.post('/api/lab/reset', (req, res) => {
    const clearNotes = req.body?.clearNotes === true;
    const current = listLabExperimentsFromDisk();
    const notesMap = new Map(current.map((e) => [e.id, e.notes ?? '']));
    const resetList: LabExperiment[] = SEED_LAB_EXPERIMENTS.map((seed) => ({
      ...seed,
      notes: clearNotes ? '' : (notesMap.get(seed.id) ?? ''),
    }));
    saveLabExperimentsToDisk(resetList);
    res.json({ experiments: resetList });
  });

  // Optional AI Agent Gateway (Gemini)
  app.post('/api/agent/generate-tsx', async (req, res) => {
    const schema = z.object({
      prompt: z.string().min(4).max(2000),
      compositionName: z.string().min(1).max(80),
      width: z.number().int().default(1920),
      height: z.number().int().default(1080),
      fps: z.number().int().default(30),
      durationInFrames: z.number().int().default(180),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Solicitud de agente inválida' });
    }
    try {
      const libraryElements = listLibraryElementsFromDisk();
      const result = await generateTsxCompositionWithAI({
        ...parsed.data,
        libraryElements,
      });
      const validation = validateTsxDeterminism(result.tsxCode);
      res.json({ ...result, validation });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Error consultando al agente IA';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/agent/storyboard', async (req, res) => {
    const schema = z.object({
      topic: z.string().min(3).max(500),
      durationSec: z.number().min(5).max(300).default(30),
      useCase: z.string().min(2).max(120).default('Demostración de software'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Datos de guion inválidos' });
    }
    try {
      const result = await generateStoryboardWithAI(parsed.data);
      res.json(result);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Error generando storyboard';
      res.status(502).json({ error: msg });
    }
  });

  // Standalone TTS synthesis (Gemini or local Piper FastAPI) saved to project public assets
  app.post('/api/agent/tts', async (req, res) => {
    const schema = z.object({
      projectId: z.string().min(1),
      text: z.string().min(2).max(4000),
      filename: z.string().min(1).max(80).optional(),
      ttsProvider: z.enum(['gemini', 'piper']).default('gemini'),
      voiceName: z
        .enum(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'])
        .default('Kore'),
      voiceStyle: z.string().max(240).optional(),
      lengthScale: z.number().min(0.5).max(2.0).default(1.0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Parámetros de síntesis TTS inválidos' });
    }

    const project = readProjectFromDisk(parsed.data.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }

    try {
      const isPiper = parsed.data.ttsProvider === 'piper';
      const { wavBuffer } = isPiper
        ? await synthesizeSpeechWithPiper({
            text: parsed.data.text,
            lengthScale: parsed.data.lengthScale,
          })
        : await synthesizeSpeechWithGemini({
            text: parsed.data.text,
            voiceName: parsed.data.voiceName,
            voiceStyle: parsed.data.voiceStyle,
          });

      const baseStem = sanitizeSlug(
        parsed.data.filename?.replace(/\.wav$/i, '') ||
          `${isPiper ? 'piper' : 'tts'}-${Date.now()}`
      );
      const safeFilename = `${baseStem || `tts-${Date.now()}`}.wav`;
      const publicDir = resolveConfinedPath(
        WORKSPACE_DIR,
        project.meta.id,
        'public'
      );
      fs.mkdirSync(publicDir, { recursive: true });
      const targetPath = resolveConfinedPath(publicDir, safeFilename);
      fs.writeFileSync(targetPath, wavBuffer);

      const probed = await probeMediaFile(targetPath);
      const waveformPeaks = await extractAudioWaveform(targetPath, 48);
      const assetUrl = `/workspace/${project.meta.id}/public/${safeFilename}`;
      const voiceLabel = isPiper ? 'Piper Local' : parsed.data.voiceName;

      const asset: ProjectAsset = {
        id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: safeFilename,
        type: 'audio',
        url: assetUrl,
        mimeType: 'audio/wav',
        sizeBytes: wavBuffer.length,
        durationSec: probed.durationSec,
        sampleRate: probed.sampleRate,
        codec: probed.codec,
        waveformPeaks: waveformPeaks.length > 0 ? waveformPeaks : undefined,
        note: probed.durationSec
          ? `TTS ${voiceLabel} · ${probed.durationSec.toFixed(2)}s`
          : `TTS ${voiceLabel}`,
      };

      const filtered = project.assets.filter((a) => a.url !== assetUrl);
      const updatedProject: StudioProject = {
        ...project,
        assets: [...filtered, asset],
      };
      saveProjectToDisk(updatedProject);

      return res.status(201).json({ asset, project: updatedProject });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Error generando audio TTS';
      return res.status(502).json({ error: msg });
    }
  });

  // Synthesize one or all <KineticCaptions> blocks in a composition to WAV, save assets, insert <Audio> sequences, and bind <Avatar3D>
  app.post('/api/projects/:projectId/captions-to-audio', async (req, res) => {
    const schema = z.object({
      compositionId: z.string().min(1).optional(),
      captionElementIndex: z.number().int().min(0).optional(),
      ttsProvider: z.enum(['gemini', 'piper']).optional(),
      voiceName: z
        .enum(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'])
        .default('Kore'),
      voiceStyle: z.string().max(240).optional(),
      lengthScale: z.number().min(0.5).max(2.0).default(1.0),
      autoBindAvatar: z.boolean().default(true),
      tsxCode: z.string().min(1).max(300000).optional(),
    });

    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Parámetros inválidos para convertir subtítulos a audio.' });
    }

    const project = readProjectFromDisk(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }

    const targetComp =
      (parsed.data.compositionId
        ? project.compositions.find((c) => c.id === parsed.data.compositionId)
        : project.compositions[0]) ?? null;
    if (!targetComp) {
      return res.status(404).json({ error: 'Composición no encontrada' });
    }

    const activeProvider: 'gemini' | 'piper' =
      parsed.data.ttsProvider ?? (getConfiguredPiperUrl() ? 'piper' : 'gemini');

    if (activeProvider === 'piper' && !getConfiguredPiperUrl()) {
      return res.status(400).json({
        error:
          'PIPER_TTS_URL no está configurada en .env. Inicia tu servidor Piper local (tts-service) y define PIPER_TTS_URL=http://127.0.0.1:8001, o selecciona Gemini TTS.',
      });
    }
    if (activeProvider === 'gemini' && !process.env.GEMINI_API_KEY?.trim()) {
      return res.status(400).json({
        error:
          'GEMINI_API_KEY no está configurada en el servidor. Configura tu clave o selecciona Piper Local ONNX.',
      });
    }

    const baseTsx = parsed.data.tsxCode ?? targetComp.tsxCode;
    const elements = extractExplicitElements(baseTsx);
    const allCaptionNodes = elements
      .filter(
        (el) =>
          el.componentName === 'KineticCaptions' &&
          typeof el.props.transcript === 'string' &&
          String(el.props.transcript).trim().length > 0
      )
      .sort((a, b) => a.from - b.from || a.index - b.index);

    if (allCaptionNodes.length === 0) {
      return res.status(400).json({
        error:
          'No se detectaron bloques <KineticCaptions> con texto en la composición activa.',
      });
    }

    const isSingle = parsed.data.captionElementIndex !== undefined;
    let targetNodes = allCaptionNodes;
    if (isSingle) {
      const match = allCaptionNodes.find(
        (n) => n.index === parsed.data.captionElementIndex
      );
      if (!match) {
        return res.status(400).json({
          error:
            'El subtítulo <KineticCaptions> seleccionado está vacío o no existe en la composición.',
        });
      }
      targetNodes = [match];
    }

    if (activeProvider === 'piper') {
      const tooLong = targetNodes.find(
        (n) => String(n.props.transcript).trim().length > 2000
      );
      if (tooLong) {
        return res.status(400).json({
          error:
            'Uno de los bloques de subtítulos supera el límite de 2,000 caracteres de Piper Local.',
        });
      }
    }

    const publicDir = resolveConfinedPath(
      WORKSPACE_DIR,
      project.meta.id,
      'public'
    );
    fs.mkdirSync(publicDir, { recursive: true });

    const batchTag = Date.now().toString(36);
    const generatedAssets: ProjectAsset[] = [];
    const syncItems: Array<{
      elementIndex: number;
      audioUrl: string;
      measuredDurationSec?: number;
    }> = [];

    try {
      for (const node of targetNodes) {
        const transcript = String(node.props.transcript).trim();
        const ordinal =
          allCaptionNodes.findIndex((c) => c.index === node.index) + 1;

        const { wavBuffer } =
          activeProvider === 'piper'
            ? await synthesizeSpeechWithPiper({
                text: transcript,
                lengthScale: parsed.data.lengthScale,
              })
            : await synthesizeSpeechWithGemini({
                text: transcript,
                voiceName: parsed.data.voiceName,
                voiceStyle: parsed.data.voiceStyle,
              });

        const fileName = `voz-caption-${ordinal}-${batchTag}.wav`;
        const filePath = resolveConfinedPath(publicDir, fileName);
        fs.writeFileSync(filePath, wavBuffer);

        const probed = await probeMediaFile(filePath);
        const waveformPeaks = await extractAudioWaveform(filePath, 48);
        const assetUrl = `/workspace/${project.meta.id}/public/${fileName}`;
        const voiceLabel =
          activeProvider === 'piper' ? 'Piper Local' : parsed.data.voiceName;

        const asset: ProjectAsset = {
          id: `asset-cap-${batchTag}-${ordinal}`,
          name: fileName,
          type: 'audio',
          url: assetUrl,
          mimeType: 'audio/wav',
          sizeBytes: wavBuffer.length,
          durationSec: probed.durationSec,
          sampleRate: probed.sampleRate,
          codec: probed.codec,
          waveformPeaks: waveformPeaks.length > 0 ? waveformPeaks : undefined,
          note: probed.durationSec
            ? `Subtítulo #${ordinal} (${voiceLabel}) · ${probed.durationSec.toFixed(2)}s`
            : `Subtítulo #${ordinal} (${voiceLabel})`,
        };
        generatedAssets.push(asset);
        syncItems.push({
          elementIndex: node.index,
          audioUrl: assetUrl,
          measuredDurationSec: probed.durationSec,
        });
      }

      const synced = syncCaptionsWithTtsAudio({
        tsxCode: baseTsx,
        fps: targetComp.fps,
        initialTotalFrames: targetComp.durationInFrames,
        captions: syncItems,
        mode: isSingle ? 'single' : 'all',
        autoBindAvatar: parsed.data.autoBindAvatar,
      });

      // Clean up stale auto-generated voz-caption-* files that were replaced in TSX
      const stillReferencedUrls = new Set(
        extractExplicitElements(synced.tsxCode)
          .filter((el) => el.componentName === 'Audio')
          .map((el) => String(el.props.src ?? ''))
      );
      const removedUrls = new Set<string>();
      for (const a of project.assets) {
        if (
          a.type === 'audio' &&
          a.url.includes('/voz-caption-') &&
          !stillReferencedUrls.has(a.url)
        ) {
          removedUrls.add(a.url);
          const prefix = `/workspace/${project.meta.id}/public/`;
          if (a.url.startsWith(prefix)) {
            try {
              const oldPath = resolveConfinedPath(
                publicDir,
                a.url.slice(prefix.length)
              );
              if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
            } catch {
              // Ignore cleanup errors for orphaned audio files
            }
          }
        }
      }

      const updatedComp = {
        ...targetComp,
        durationInFrames: synced.totalDurationInFrames,
        tsxCode: synced.tsxCode,
      };
      const updatedProject: StudioProject = {
        ...project,
        assets: [
          ...project.assets.filter((a) => !removedUrls.has(a.url)),
          ...generatedAssets,
        ],
        compositions: project.compositions.map((c) =>
          c.id === updatedComp.id ? updatedComp : c
        ),
      };
      saveProjectToDisk(updatedProject);

      return res.status(201).json({
        project: updatedProject,
        composition: updatedComp,
        generatedAssets,
        generatedCount: generatedAssets.length,
        boundAvatarCount: synced.boundAvatarCount,
        totalDurationInFrames: synced.totalDurationInFrames,
        retimedSegments: synced.retimedSegments,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error sintetizando subtítulos KineticCaptions a audio.';
      return res.status(502).json({ error: msg });
    }
  });

  // Unified AI generator: TSX + Script + (Gemini or Piper) TTS + FFprobe auto frame retiming
  app.post('/api/agent/generate-unified', async (req, res) => {
    const schema = z.object({
      projectId: z.string().min(1),
      prompt: z.string().min(4).max(2000),
      compositionName: z.string().min(1).max(80),
      width: z.number().int().default(1920),
      height: z.number().int().default(1080),
      fps: z.number().int().default(30),
      targetDurationSec: z.number().min(4).max(180).default(15),
      ttsProvider: z.enum(['gemini', 'piper']).default('gemini'),
      voiceName: z
        .enum(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'])
        .default('Kore'),
      voiceStyle: z.string().max(240).optional(),
      lengthScale: z.number().min(0.5).max(2.0).default(1.0),
      generateTts: z.boolean().default(true),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Solicitud unificada inválida' });
    }

    const project = readProjectFromDisk(parsed.data.projectId);
    if (!project) {
      return res.status(404).json({ error: 'Proyecto no encontrado' });
    }

    try {
      const libraryElements = listLibraryElementsFromDisk();
      const generated = await generateUnifiedTsxAndScriptWithAI({
        prompt: parsed.data.prompt,
        compositionName: parsed.data.compositionName,
        width: parsed.data.width,
        height: parsed.data.height,
        fps: parsed.data.fps,
        targetDurationSec: parsed.data.targetDurationSec,
        libraryElements,
      });

      const initialDurationInFrames = Math.max(
        30,
        generated.scenes.reduce(
          (sum, s) =>
            sum + Math.max(30, Math.round(s.estimatedDurationSec * parsed.data.fps)),
          0
        )
      );

      const publicDir = resolveConfinedPath(
        WORKSPACE_DIR,
        project.meta.id,
        'public'
      );
      fs.mkdirSync(publicDir, { recursive: true });

      const batchTag = Date.now().toString(36);
      const sceneAssets: Map<number, ProjectAsset> = new Map();
      const measuredDurations: Map<number, number> = new Map();
      let ttsError: string | undefined;

      if (parsed.data.generateTts) {
        const usePiper = parsed.data.ttsProvider === 'piper';
        for (const scene of generated.scenes) {
          if (!scene.narration.trim()) continue;
          try {
            const { wavBuffer } = usePiper
              ? await synthesizeSpeechWithPiper({
                  text: scene.narration,
                  lengthScale: parsed.data.lengthScale,
                })
              : await synthesizeSpeechWithGemini({
                  text: scene.narration,
                  voiceName: parsed.data.voiceName,
                  voiceStyle: parsed.data.voiceStyle,
                });
            const fileName = `tts-escena-${scene.order}-${batchTag}.wav`;
            const filePath = resolveConfinedPath(publicDir, fileName);
            fs.writeFileSync(filePath, wavBuffer);

            const probed = await probeMediaFile(filePath);
            const waveformPeaks = await extractAudioWaveform(filePath, 48);
            const assetUrl = `/workspace/${project.meta.id}/public/${fileName}`;

            if (probed.durationSec && probed.durationSec > 0) {
              measuredDurations.set(scene.order, probed.durationSec);
            }

            const voiceLabel = usePiper ? 'Piper Local' : parsed.data.voiceName;
            sceneAssets.set(scene.order, {
              id: `asset-tts-${batchTag}-${scene.order}`,
              name: fileName,
              type: 'audio',
              url: assetUrl,
              mimeType: 'audio/wav',
              sizeBytes: wavBuffer.length,
              durationSec: probed.durationSec,
              sampleRate: probed.sampleRate,
              codec: probed.codec,
              waveformPeaks: waveformPeaks.length > 0 ? waveformPeaks : undefined,
              note: probed.durationSec
                ? `TTS Escena ${scene.order} (${voiceLabel}) · ${probed.durationSec.toFixed(2)}s`
                : `TTS Escena ${scene.order}`,
            });
          } catch (err) {
            ttsError =
              err instanceof Error
                ? err.message
                : 'No se pudo sintetizar alguna locución TTS.';
            break;
          }
        }
      }

      const retimed = retimeTsxWithMeasuredAudio({
        tsxCode: generated.tsxCode,
        fps: parsed.data.fps,
        initialTotalFrames: initialDurationInFrames,
        scenes: generated.scenes.map((s) => ({
          order: s.order,
          name: s.name,
          estimatedDurationSec: s.estimatedDurationSec,
          measuredDurationSec: measuredDurations.get(s.order),
          narration: s.narration,
          audioUrl: sceneAssets.get(s.order)?.url,
        })),
      });

      const scenes: UnifiedSceneItem[] = generated.scenes.map((s, idx) => {
        const timing = retimed.retimedScenes[idx];
        const asset = sceneAssets.get(s.order);
        return {
          order: s.order,
          name: s.name,
          estimatedDurationSec: s.estimatedDurationSec,
          measuredDurationSec: measuredDurations.get(s.order),
          fromFrame: timing?.fromFrame ?? 0,
          durationInFrames: timing?.durationInFrames ?? 90,
          narration: s.narration,
          visualNote: s.visualNote,
          audioUrl: asset?.url,
          audioAsset: asset,
        };
      });

      const validation = validateTsxDeterminism(retimed.tsxCode);
      return res.json({
        scriptTitle: generated.scriptTitle,
        summary: generated.summary,
        initialDurationInFrames,
        adjustedDurationInFrames: retimed.totalDurationInFrames,
        fps: parsed.data.fps,
        scenes,
        tsxCode: retimed.tsxCode,
        validation,
        ttsError,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error en generación unificada TSX + Guion + TTS';
      return res.status(502).json({ error: msg });
    }
  });

  // Mount Vite or static dist
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FrameCode Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FrameCode Studio server:', err);
  process.exit(1);
});
