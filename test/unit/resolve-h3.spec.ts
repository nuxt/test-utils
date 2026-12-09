import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'pathe'
import { describe, expect, it, onTestFinished } from 'vitest'
import type { Nuxt, ViteConfig } from '@nuxt/schema'

import { getVitestConfigFromNuxt } from '../../src/config.ts'
import { resolveH3Package } from '../../src/utils.ts'

interface FixtureOptions {
  nitroServerPkg?: Record<string, unknown> | null
  nitroServerInSeparateStore?: boolean
  nitropackServerPkg?: Record<string, unknown> | null
  installNitro?: boolean
  installNitropack?: boolean
  rootH3Version?: string
}

function writePackage(baseNodeModules: string, name: string, pkg: Record<string, unknown>, files: Record<string, string> = {}) {
  const dir = join(baseNodeModules, name)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, ...pkg }))
  for (const [rel, content] of Object.entries(files)) {
    const filePath = join(dir, rel)
    mkdirSync(join(filePath, '..'), { recursive: true })
    writeFileSync(filePath, content)
  }
  return dir
}

function createFixture(options: FixtureOptions = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'nuxt-test-utils-h3-')))
  onTestFinished(() => rmSync(base, { recursive: true, force: true }))

  const rootDir = join(base, 'project')
  const projectNodeModules = join(rootDir, 'node_modules')
  const appDir = options.nitroServerInSeparateStore
    ? join(base, 'store/nuxt/node_modules/nuxt/dist/app')
    : join(projectNodeModules, 'nuxt/dist/app')
  const serverStoreNodeModules = options.nitroServerInSeparateStore
    ? join(base, 'store/nuxt/node_modules')
    : projectNodeModules

  mkdirSync(appDir, { recursive: true })
  mkdirSync(projectNodeModules, { recursive: true })

  if (options.nitroServerPkg !== null) {
    writePackage(serverStoreNodeModules, '@nuxt/nitro-server', {
      version: '5.0.0',
      ...options.nitroServerPkg,
    })
  }

  if (options.nitropackServerPkg) {
    writePackage(projectNodeModules, '@nuxt/nitropack-server', {
      version: '5.0.0',
      ...options.nitropackServerPkg,
    })
  }

  let h3V2Path: string | undefined
  if (options.installNitro !== false) {
    const nitroDir = writePackage(projectNodeModules, 'nitro', {
      version: '3.0.261103-rc',
      exports: {
        '.': './index.mjs',
        './package.json': './package.json',
      },
    }, { 'index.mjs': 'export default {}\n' })
    h3V2Path = writePackage(join(nitroDir, 'node_modules'), 'h3', {
      version: '2.0.8',
      exports: {
        '.': './index.mjs',
        './generic': './generic.mjs',
        './package.json': './package.json',
      },
    }, {
      'index.mjs': 'export class H3 {}\n',
      'generic.mjs': 'export class H3 {}\n',
    })
  }

  let h3V1Path: string | undefined
  if (options.installNitropack !== false) {
    const nitropackDir = writePackage(projectNodeModules, 'nitropack', {
      version: '2.14.0',
      exports: {
        '.': './index.mjs',
        './package.json': './package.json',
      },
    }, { 'index.mjs': 'export default {}\n' })
    h3V1Path = writePackage(join(nitropackDir, 'node_modules'), 'h3', {
      version: '1.15.11',
      exports: {
        '.': './index.mjs',
        './package.json': './package.json',
      },
    }, {
      'index.mjs': 'export function createApp() {}\n',
    })
  }

  let rootH3Path: string | undefined
  if (options.rootH3Version) {
    rootH3Path = writePackage(projectNodeModules, 'h3', {
      version: options.rootH3Version,
      exports: {
        '.': './index.mjs',
        ...(options.rootH3Version.startsWith('2.') ? { './generic': './generic.mjs' } : {}),
        './package.json': './package.json',
      },
    }, {
      'index.mjs': 'export default {}\n',
      ...(options.rootH3Version.startsWith('2.') ? { 'generic.mjs': 'export default {}\n' } : {}),
    })
  }

  return {
    rootDir,
    appDir,
    modulesDir: [projectNodeModules],
    h3V1Path,
    h3V2Path,
    rootH3Path,
  }
}

describe('resolveH3Package', () => {
  it('should resolve h3 v2 when @nuxt/nitro-server declares nitro as a dependency', () => {
    const fixture = createFixture({
      nitroServerPkg: { dependencies: { nitro: '^3.0.0' } },
    })

    const h3 = resolveH3Package(fixture.rootDir, fixture.appDir, fixture.modulesDir)
    expect(h3?.version).toBe(2)
    expect(h3?.rootPath).toBe(fixture.h3V2Path)
  })

  it('should resolve h3 v2 when @nuxt/nitro-server declares nitro as an optional peer dependency and nitropack is also installed', () => {
    const fixture = createFixture({
      nitroServerPkg: {
        peerDependencies: { nitro: '^3.0.0' },
        peerDependenciesMeta: { nitro: { optional: true } },
      },
    })

    const h3 = resolveH3Package(fixture.rootDir, fixture.appDir, fixture.modulesDir)
    expect(h3?.version).toBe(2)
    expect(h3?.rootPath).toBe(fixture.h3V2Path)
  })

  it('should resolve nitro from rootDir when @nuxt/nitro-server lives in a separate store directory', () => {
    const fixture = createFixture({
      nitroServerInSeparateStore: true,
      nitroServerPkg: {
        peerDependencies: { nitro: '^3.0.0' },
        peerDependenciesMeta: { nitro: { optional: true } },
      },
    })

    const h3 = resolveH3Package(fixture.rootDir, fixture.appDir, fixture.modulesDir)
    expect(h3?.version).toBe(2)
    expect(h3?.rootPath).toBe(fixture.h3V2Path)
  })

  it('should resolve h3 v1 for Nuxt 4 where server.builder is @nuxt/nitro-server depending on nitropack', () => {
    const fixture = createFixture({
      nitroServerInSeparateStore: true,
      nitroServerPkg: {
        version: '4.6.4',
        dependencies: { nitropack: '^2.13.6' },
      },
    })

    const h3 = resolveH3Package(fixture.rootDir, fixture.appDir, fixture.modulesDir, {
      options: { server: { builder: '@nuxt/nitro-server' } },
    })
    expect(h3?.version).toBe(1)
    expect(h3?.rootPath).toBe(fixture.h3V1Path)
  })

  it('should resolve h3 v1 when server.builder is @nuxt/nitropack-server even if @nuxt/nitro-server declares nitro', () => {
    const fixture = createFixture({
      nitroServerPkg: { dependencies: { nitro: '^3.0.0' } },
      nitropackServerPkg: { peerDependencies: { nitropack: '^2.14.0' } },
    })

    const h3 = resolveH3Package(fixture.rootDir, fixture.appDir, fixture.modulesDir, {
      options: { server: { builder: '@nuxt/nitropack-server' } },
    })
    expect(h3?.version).toBe(1)
    expect(h3?.rootPath).toBe(fixture.h3V1Path)
  })

  it('should prefer loaded _serverBuilder engine metadata over package.json inspection', () => {
    const nitropackFixture = createFixture({
      nitroServerPkg: { dependencies: { nitropack: '^2.14.0' } },
    })

    const h3V2 = resolveH3Package(nitropackFixture.rootDir, nitropackFixture.appDir, nitropackFixture.modulesDir, {
      _serverBuilder: { meta: { engine: { name: 'nitro', major: 3 } } },
    })
    expect(h3V2?.version).toBe(2)
    expect(h3V2?.rootPath).toBe(nitropackFixture.h3V2Path)

    const nitroFixture = createFixture({
      nitroServerPkg: { dependencies: { nitro: '^3.0.0' } },
    })

    const h3V1 = resolveH3Package(nitroFixture.rootDir, nitroFixture.appDir, nitroFixture.modulesDir, {
      _serverBuilder: { meta: { engine: { name: 'nitro', major: 2 } } },
    })
    expect(h3V1?.version).toBe(1)
    expect(h3V1?.rootPath).toBe(nitroFixture.h3V1Path)
  })

  it('should fall back to package declarations when _serverBuilder metadata omits engine', () => {
    const fixture = createFixture({
      nitroServerPkg: { dependencies: { nitro: '^3.0.0' } },
    })

    const h3 = resolveH3Package(fixture.rootDir, fixture.appDir, fixture.modulesDir, {
      options: { server: { builder: '@nuxt/nitro-server' } },
      _serverBuilder: { meta: {} },
    })
    expect(h3?.version).toBe(2)
    expect(h3?.rootPath).toBe(fixture.h3V2Path)
  })

  it('should skip nitro resolution when _serverBuilder declares a non-Nitro engine', () => {
    const fixture = createFixture({
      nitroServerPkg: { dependencies: { nitro: '^3.0.0' } },
      rootH3Version: '1.15.11',
    })

    const h3 = resolveH3Package(fixture.rootDir, fixture.appDir, fixture.modulesDir, {
      _serverBuilder: { meta: { engine: { name: 'custom', major: 1 } } },
    })
    expect(h3?.version).toBe(1)
    expect(h3?.rootPath).toBe(fixture.rootH3Path)
  })

  it('should prefer project h3 for @nuxt/vite-server and fall back to transitive h3 when none is installed directly', () => {
    const fixture = createFixture({
      nitroServerPkg: { peerDependencies: { nitro: '^3.0.0' } },
      rootH3Version: '1.15.11',
    })

    const h3 = resolveH3Package(fixture.rootDir, fixture.appDir, fixture.modulesDir, {
      options: { server: { builder: '@nuxt/vite-server' } },
    })
    expect(h3?.version).toBe(1)
    expect(h3?.rootPath).toBe(fixture.rootH3Path)

    const withoutRootH3 = createFixture({
      nitroServerPkg: { version: '4.6.4', dependencies: { nitropack: '^2.13.6' } },
      installNitro: false,
    })
    const fallbackH3 = resolveH3Package(withoutRootH3.rootDir, withoutRootH3.appDir, withoutRootH3.modulesDir, {
      options: { server: { builder: '@nuxt/vite-server' } },
    })
    expect(fallbackH3?.version).toBe(1)
    expect(fallbackH3?.rootPath).toBe(withoutRootH3.h3V1Path)

    const withoutAnyH3 = createFixture({
      nitroServerPkg: { peerDependencies: { nitro: '^3.0.0' } },
      installNitro: false,
      installNitropack: false,
    })
    expect(resolveH3Package(withoutAnyH3.rootDir, withoutAnyH3.appDir, withoutAnyH3.modulesDir, {
      options: { server: { builder: '@nuxt/vite-server' } },
    })).toBeUndefined()
  })

  it('should not fall back to process.cwd() when modulesDir is empty', () => {
    const fixture = createFixture({
      nitroServerPkg: null,
      installNitro: false,
      installNitropack: false,
    })

    expect(resolveH3Package(fixture.rootDir, fixture.appDir, [])).toBeUndefined()
  })

  it('should configure h3Version and #nuxt-test-utils/h3 alias from the Nuxt server builder in getVitestConfigFromNuxt', async () => {
    const fixture = createFixture({
      nitroServerPkg: {
        peerDependencies: { nitro: '^3.0.0' },
        peerDependenciesMeta: { nitro: { optional: true } },
      },
      nitropackServerPkg: {
        peerDependencies: { nitropack: '^2.14.0' },
        peerDependenciesMeta: { nitropack: { optional: true } },
      },
    })

    const makeNuxt = (builder: string) => ({
      options: {
        appDir: fixture.appDir,
        modulesDir: fixture.modulesDir,
        rootDir: fixture.rootDir,
        server: { builder },
        _layers: [],
        runtimeConfig: {},
        routeRules: {},
        app: {},
        build: { transpile: [] },
      },
    }) as unknown as Nuxt

    const nitroV3Config = await getVitestConfigFromNuxt({
      nuxt: makeNuxt('@nuxt/nitro-server'),
      viteConfig: { plugins: [] } as unknown as ViteConfig,
    })
    expect(nitroV3Config.test.environmentOptions?.nuxt?.h3Version).toBe(2)
    expect((nitroV3Config.resolve?.alias as Record<string, string>)['#nuxt-test-utils/h3']).toBe(join(fixture.h3V2Path!, 'generic.mjs'))

    const nitroV2Config = await getVitestConfigFromNuxt({
      nuxt: makeNuxt('@nuxt/nitropack-server'),
      viteConfig: { plugins: [] } as unknown as ViteConfig,
    })
    expect(nitroV2Config.test.environmentOptions?.nuxt?.h3Version).toBe(1)
    expect((nitroV2Config.resolve?.alias as Record<string, string>)['#nuxt-test-utils/h3']).toBe(join(fixture.h3V1Path!, 'index.mjs'))
  })
})
