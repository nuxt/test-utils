import { defineConfig } from 'tsdown'

const NEVER_BUNDLE = [
  '#dirs',
  '#nuxt-test-utils/h3',
  'vite',
  'bun:test',
  /^#app(\/|$)/,
  /^#build(\/|$)/,
  '#imports',
  '@nuxt/schema',
  'vue-router',
  'nitropack',
  /^playwright(\/|$)/,
  /^@nuxt\/test-utils(\/|$)/,
]

export default defineConfig([
  {
    dts: true,
    exports: false,
    entry: [
      'src/e2e.ts',
      'src/e2e/dev-server.ts',
      'src/playwright.ts',
      'src/experimental.ts',
      'src/config.ts',
      'src/module.ts',
      'src/vitest-environment.ts',
      'src/vitest-wrapper/cli.ts',
      'src/runtime-utils/index.ts',
      'src/browser/index.ts',
      'src/browser/pure.ts',
    ],
    deps: {
      onlyBundle: [],
      neverBundle: NEVER_BUNDLE,
    },
  },
  {
    unbundle: true,
    dts: false,
    entry: ['src/runtime/**/*.ts', '!src/runtime/**/*.d.ts'],
    outDir: 'dist/runtime',
    deps: {
      neverBundle: NEVER_BUNDLE,
    },
  },
])
