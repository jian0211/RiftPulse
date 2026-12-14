/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies are forbidden across all packages and apps.',
      from: {},
      to: {
        circular: true,
      },
    },
    {
      name: 'domain-no-outer-layers',
      severity: 'error',
      comment: 'Clean Architecture: packages/domain must not import apps or legacy src/server.',
      from: {
        path: '^packages/domain/',
      },
      to: {
        path: '^(apps/|src/|server/)',
      },
    },
    {
      name: 'domain-production-npm-allowlist',
      severity: 'error',
      comment: 'Clean Architecture: packages/domain production code may ONLY import zod (no Node built-ins or other npm packages).',
      from: {
        path: '^packages/domain/src/',
        pathNot: '\\.test\\.ts$',
      },
      to: {
        dependencyTypes: ['npm', 'npm-dev', 'npm-optional', 'npm-peer', 'npm-bundled', 'npm-no-pkg', 'npm-unknown', 'core'],
        pathNot: '^node_modules/zod(/|$)',
      },
    },
    {
      name: 'domain-test-npm-allowlist',
      severity: 'error',
      comment: 'Clean Architecture: packages/domain tests may ONLY import zod and vitest.',
      from: {
        path: '^packages/domain/src/.*\\.test\\.ts$',
      },
      to: {
        dependencyTypes: ['npm', 'npm-dev', 'npm-optional', 'npm-peer', 'npm-bundled', 'npm-no-pkg', 'npm-unknown', 'core'],
        pathNot: '^node_modules/(zod|vitest)(/|$)',
      },
    },
    {
      name: 'domain-entities-pure',
      severity: 'error',
      comment: 'Clean Architecture: domain entities must not depend on usecases or ports.',
      from: {
        path: '^packages/domain/src/entities/',
      },
      to: {
        path: '^packages/domain/src/(usecases|ports)/',
      },
    },
    {
      name: 'domain-ports-no-usecases',
      severity: 'error',
      comment: 'Clean Architecture: domain ports must not depend on usecases.',
      from: {
        path: '^packages/domain/src/ports/',
      },
      to: {
        path: '^packages/domain/src/usecases/',
      },
    },
    {
      name: 'web-boundary-strict',
      severity: 'error',
      comment: 'Frontend apps/web must not import server, legacy src/, or packages/domain internals.',
      from: {
        path: '^apps/web/',
      },
      to: {
        path: '^(apps/server/|server/|src/|packages/domain/src/)',
      },
    },
    {
      name: 'server-boundary-strict',
      severity: 'error',
      comment: 'Backend apps/server must not import apps/web, legacy src/, or packages/domain internals.',
      from: {
        path: '^apps/server/',
      },
      to: {
        path: '^(apps/web/|src/|packages/domain/src/)',
      },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: 'tsconfig.base.json',
    },
  },
};
