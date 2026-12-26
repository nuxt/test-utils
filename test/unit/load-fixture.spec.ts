import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { createTestContext, setTestContext } from '../../src/e2e/context.ts'
import type { TestContext } from '../../src/e2e.ts'
import { loadFixture } from '../../src/e2e/nuxt.ts'

const fixtureRootDir = resolve(import.meta.dirname, '../fixtures/env-name')

describe('loadFixture', () => {
  const tempDirs: string[] = []

  function createBuildDir(prefix: string) {
    const nuxtDir = join(fixtureRootDir, '.nuxt')
    mkdirSync(nuxtDir, { recursive: true })
    const dir = mkdtempSync(join(nuxtDir, prefix))
    tempDirs.push(dir)
    return dir
  }

  async function teardownTestContext(ctx: TestContext) {
    await Promise.all((ctx?.teardown || []).map(fn => fn()))
  }

  afterEach(async () => {
    setTestContext(undefined)
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('does not delete an existing buildDir resolved via $env and envName', async ({ onTestFinished }) => {
    const buildDir = createBuildDir('staging-')
    const existsFile = join(buildDir, 'keep.txt')
    writeFileSync(existsFile, 'keep-me')

    const ctx = createTestContext({
      rootDir: fixtureRootDir,
      build: true,
      envName: 'staging',
      nuxtConfig: {
        $env: { staging: { buildDir } },
      } as Record<string, unknown>,
    })
    onTestFinished(() => teardownTestContext(ctx))

    await loadFixture()
    expect(resolve(ctx.nuxt!.options.buildDir)).toBe(buildDir)

    await teardownTestContext(ctx)

    expect(existsSync(buildDir)).toBe(true)
    expect(existsSync(existsFile)).toBe(true)
  }, 30_000)

  it('creates and removes the generated random buildDir on teardown', async ({ onTestFinished }) => {
    const ctx = createTestContext({
      rootDir: fixtureRootDir,
      build: true,
    })
    onTestFinished(() => teardownTestContext(ctx))

    await loadFixture()
    const buildDir = ctx.nuxt!.options.buildDir
    expect(existsSync(buildDir)).toBe(true)

    await teardownTestContext(ctx)

    expect(existsSync(buildDir)).toBe(false)
  }, 30_000)

  describe('dev mode with build: false', () => {
    it('removes the generated buildDir on teardown', async ({ onTestFinished }) => {
      const ctx = createTestContext({
        rootDir: fixtureRootDir,
        dev: true,
        build: false,
      })
      onTestFinished(() => teardownTestContext(ctx))

      await loadFixture()
      const buildDir = ctx.options.nuxtConfig.buildDir!
      expect(ctx.nuxt).toBeUndefined()
      expect(existsSync(buildDir)).toBe(false)

      mkdirSync(buildDir, { recursive: true })
      tempDirs.push(buildDir)

      await teardownTestContext(ctx)

      expect(existsSync(buildDir)).toBe(false)
    })

    it('does not delete an existing buildDir', async ({ onTestFinished }) => {
      const buildDir = createBuildDir('existing-dev-')
      const existsFile = join(buildDir, 'keep.txt')
      writeFileSync(existsFile, 'keep-me')

      const ctx = createTestContext({
        rootDir: fixtureRootDir,
        dev: true,
        build: false,
        buildDir,
      })
      onTestFinished(() => teardownTestContext(ctx))

      await loadFixture()
      expect(ctx.nuxt).toBeUndefined()

      await teardownTestContext(ctx)

      expect(existsSync(buildDir)).toBe(true)
      expect(existsSync(existsFile)).toBe(true)
    })

    it('does not register teardown when server is disabled', async () => {
      const ctx = createTestContext({
        rootDir: fixtureRootDir,
        dev: true,
        host: 'http://localhost:3000',
      })

      await loadFixture()

      expect(ctx.teardown).toBeUndefined()
    })
  })
})
