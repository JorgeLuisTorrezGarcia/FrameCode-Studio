import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  compileSandboxComposition,
  listProjectSourceFiles,
  resolveProjectSrcFile,
} from './sandboxCompiler';
import { buildExecutableComponentFromJs } from '../engine/compositionEvaluator';

function setupTempWorkspace(): {
  workspaceDir: string;
  projectId: string;
  cleanup: () => void;
} {
  const workspaceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framecode-sandbox-'));
  const projectId = 'demo-multifile';
  const compDir = path.join(workspaceDir, projectId, 'src', 'Compositions');
  const utilsDir = path.join(workspaceDir, projectId, 'src', 'utils');
  const dataDir = path.join(workspaceDir, projectId, 'src', 'data');
  fs.mkdirSync(compDir, { recursive: true });
  fs.mkdirSync(utilsDir, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });

  fs.writeFileSync(
    path.join(workspaceDir, projectId, 'project.json'),
    JSON.stringify({ secret: 'must-not-escape' }),
    'utf-8'
  );

  fs.writeFileSync(
    path.join(utilsDir, 'colores.ts'),
    `export const ACCENT = '#10B981';\nexport function makeLabel(name: string) { return 'Escena: ' + name; }\n`,
    'utf-8'
  );

  fs.writeFileSync(
    path.join(dataDir, 'datos.json'),
    JSON.stringify({ title: 'Producto Determinista', count: 3 }),
    'utf-8'
  );

  fs.writeFileSync(
    path.join(compDir, 'Escena2.tsx'),
    `import React from 'react';
import { Sequence } from 'remotion';
import { AnimatedTitle } from '@framecode/elements';
import { ACCENT, makeLabel } from '../utils/colores';
import datos from '../data/datos.json';

export const Escena2: React.FC = () => {
  return (
    <Sequence from={0} durationInFrames={60}>
      <AnimatedTitle
        title={datos.title}
        subtitle={makeLabel(String(datos.count))}
        accentColor={ACCENT}
      />
    </Sequence>
  );
};
`,
    'utf-8'
  );

  return {
    workspaceDir,
    projectId,
    cleanup: () => fs.rmSync(workspaceDir, { recursive: true, force: true }),
  };
}

test('compileSandboxComposition bundles relative TSX, TS utils, and JSON inside src/', async () => {
  const env = setupTempWorkspace();
  try {
    const entryCode = `import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Escena2 } from './Escena2';

export const MainComposition: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>
      <Escena2 />
    </AbsoluteFill>
  );
};
`;

    const result = await compileSandboxComposition({
      code: entryCode,
      projectId: env.projectId,
      entryFile: 'src/Compositions/MainComposition.tsx',
      baseWorkspaceDir: env.workspaceDir,
    });

    assert.equal(result.ok, true, result.validation.errors.join('; '));
    assert.ok(result.compiledJs && result.compiledJs.length > 0);
    assert.deepEqual(
      result.resolvedImports.sort(),
      [
        'src/Compositions/Escena2.tsx',
        'src/data/datos.json',
        'src/utils/colores.ts',
      ].sort()
    );

    const component = buildExecutableComponentFromJs(
      result.compiledJs,
      'MainComposition'
    );
    assert.equal(typeof component, 'function');
  } finally {
    env.cleanup();
  }
});

test('compileSandboxComposition blocks relative path traversal outside src/', async () => {
  const env = setupTempWorkspace();
  try {
    const entryCode = `import React from 'react';
import secret from '../../project.json';
export const MainComposition: React.FC = () => <div>{String(secret)}</div>;
`;
    const result = await compileSandboxComposition({
      code: entryCode,
      projectId: env.projectId,
      entryFile: 'src/Compositions/MainComposition.tsx',
      baseWorkspaceDir: env.workspaceDir,
    });
    assert.equal(result.ok, false);
    assert.ok(result.validation.errors.some((e) => e.includes('fuera de workspace')));
  } finally {
    env.cleanup();
  }
});

test('compileSandboxComposition blocks disallowed bare packages and non-deterministic imported modules', async () => {
  const env = setupTempWorkspace();
  try {
    fs.writeFileSync(
      path.join(env.workspaceDir, env.projectId, 'src', 'Compositions', 'BadScene.tsx'),
      `import React from 'react';\nexport const BadScene = () => <div>{Math.random()}</div>;\n`,
      'utf-8'
    );

    const badImportRes = await compileSandboxComposition({
      code: `import React from 'react';\nimport { BadScene } from './BadScene';\nexport const MainComposition = () => <BadScene />;\n`,
      projectId: env.projectId,
      entryFile: 'src/Compositions/MainComposition.tsx',
      baseWorkspaceDir: env.workspaceDir,
    });
    assert.equal(badImportRes.ok, false);
    assert.ok(
      badImportRes.validation.errors.some((e) => e.includes('Math.random'))
    );

    const barePkgRes = await compileSandboxComposition({
      code: `import React from 'react';\nimport fs from 'node:fs';\nexport const MainComposition = () => <div>{String(Boolean(fs))}</div>;\n`,
      projectId: env.projectId,
      entryFile: 'src/Compositions/MainComposition.tsx',
      baseWorkspaceDir: env.workspaceDir,
    });
    assert.equal(barePkgRes.ok, false);
    assert.ok(
      barePkgRes.validation.errors.some((e) => e.includes('no permitida'))
    );
  } finally {
    env.cleanup();
  }
});

test('resolveProjectSrcFile and listProjectSourceFiles enforce src/ confinement and extensions', () => {
  const env = setupTempWorkspace();
  try {
    const resolved = resolveProjectSrcFile(
      env.projectId,
      'Compositions/Escena2.tsx',
      env.workspaceDir
    );
    assert.equal(resolved.projectRelPath, 'src/Compositions/Escena2.tsx');

    assert.throws(() =>
      resolveProjectSrcFile(env.projectId, '../project.json', env.workspaceDir)
    );
    assert.throws(() =>
      resolveProjectSrcFile(env.projectId, 'secrets.env', env.workspaceDir)
    );

    const files = listProjectSourceFiles(env.projectId, env.workspaceDir);
    assert.equal(files.length, 3);
    assert.deepEqual(
      files.map((f) => f.path),
      [
        'src/Compositions/Escena2.tsx',
        'src/data/datos.json',
        'src/utils/colores.ts',
      ]
    );
  } finally {
    env.cleanup();
  }
});
