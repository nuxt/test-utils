import { loadNuxtConfig } from '@nuxt/kit'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineVitestConfig, defineVitestProject } from '../../src/config.ts'
import { loadKit } from '../../src/utils.ts'

vi.mock('../../src/utils.ts', { spy: true })

type VitestConfig = Parameters<typeof defineVitestConfig>[0]

async function resolveVitestConfig(config: VitestConfig) {
  const configFn = defineVitestConfig(config)
  return await configFn({ command: 'serve', mode: 'test' })
}

function formatSetupFiles(setupFiles: string | string[] | undefined) {
  const list = Array.isArray(setupFiles) ? setupFiles : setupFiles ? [setupFiles] : []
  return list.map((file) => {
    const match = file.match(/runtime[/\\](entry|browser-entry)\.(?:ts|mjs|js)$/)
    return match ? `runtime/${match[1]}` : file
  })
}

describe('setupFiles', () => {
  let vitestConfig: VitestConfig = {}

  beforeAll(async () => {
    const nuxtOptions = await loadNuxtConfig({
      cwd: import.meta.dirname,
      rcFile: false,
      globalRc: false,
      dotenv: false,
    })

    type Hook = (...args: unknown[]) => unknown
    let hooks: Record<string, Hook[]> = {}

    vi.mocked(loadKit).mockResolvedValue({
      loadNuxt: () => {
        hooks = {}
        return Promise.resolve({
          hook: (name: string, fn: Hook) => (hooks[name] ||= []).push(fn),
          close: () => Promise.resolve(),
          options: {
            ...nuxtOptions,
            _installedModules: [{ meta: { name: '@nuxt/test-utils' } }],
          },
        })
      },
      buildNuxt: async () => {
        for (const hook of hooks['vite:configResolved'] || []) {
          await hook(vitestConfig, { isClient: true })
        }
      },
    } as unknown as typeof import('@nuxt/kit'))
  })

  beforeEach(() => {
    vitestConfig = { plugins: [] }
  })

  describe('uses browser-entry instead of runtime/entry', () => {
    it('in defineVitestConfig', async () => {
      const resolved = await resolveVitestConfig({
        test: {
          browser: { enabled: true },
          environment: 'nuxt',
          setupFiles: ['./test/setup.ts'],
        },
      })

      expect(formatSetupFiles(resolved.test!.setupFiles)).toEqual([
        'runtime/browser-entry',
        './test/setup.ts',
      ])
    })

    it('in defineVitestProject', async () => {
      const project = await defineVitestProject({
        test: {
          browser: { enabled: true },
          setupFiles: './test/setup.ts',
        },
      })

      expect(formatSetupFiles(project.test!.setupFiles)).toEqual([
        'runtime/browser-entry',
        './test/setup.ts',
      ])
    })

    it('when enabled via vite config in defineVitestConfig', async () => {
      vitestConfig = {
        plugins: [],
        test: {
          browser: { enabled: true },
          environment: 'nuxt',
        },
      }

      const resolved = await resolveVitestConfig({
        test: {
          setupFiles: ['./test/setup.ts'],
        },
      })

      expect(formatSetupFiles(resolved.test!.setupFiles)).toEqual([
        'runtime/browser-entry',
        './test/setup.ts',
      ])
    })

    it('when enabled via vite config in defineVitestProject', async () => {
      vitestConfig = {
        plugins: [],
        test: {
          browser: { enabled: true },
        },
      }

      const project = await defineVitestProject({
        test: {
          setupFiles: ['./test/setup.ts'],
        },
      })

      expect(formatSetupFiles(project.test!.setupFiles)).toEqual([
        'runtime/browser-entry',
        './test/setup.ts',
      ])
    })
  })

  describe('keeps runtime/entry', () => {
    it('in DOM mode', async () => {
      const project = await defineVitestProject({
        test: {
          setupFiles: './test/setup.ts',
        },
      })

      expect(formatSetupFiles(project.test!.setupFiles)).toEqual([
        './test/setup.ts',
        'runtime/entry',
      ])
    })

    it('in non-nuxt browser mode', async () => {
      const resolved = await resolveVitestConfig({
        test: {
          browser: { enabled: true },
          setupFiles: ['./test/setup.ts'],
        },
      })

      expect(formatSetupFiles(resolved.test!.setupFiles)).toEqual([
        './test/setup.ts',
        'runtime/entry',
      ])
    })

    it('when browser mode is disabled in user config', async () => {
      vitestConfig = {
        plugins: [],
        test: {
          browser: { enabled: true },
        },
      }

      const project = await defineVitestProject({
        test: {
          browser: { enabled: false },
          setupFiles: ['./test/setup.ts'],
        },
      })

      expect(formatSetupFiles(project.test!.setupFiles)).toEqual([
        './test/setup.ts',
        'runtime/entry',
      ])
    })
  })

  it('handles omitted setupFiles', async () => {
    const project = await defineVitestProject({
      test: {
        browser: { enabled: true },
      },
    })

    expect(formatSetupFiles(project.test!.setupFiles)).toEqual([
      'runtime/browser-entry',
    ])
  })

  it('filters out empty setupFiles entries', async () => {
    const project = await defineVitestProject({
      test: {
        setupFiles: ['', './test/setup.ts'],
      },
    })

    expect(formatSetupFiles(project.test!.setupFiles)).toEqual([
      './test/setup.ts',
      'runtime/entry',
    ])
  })
})
