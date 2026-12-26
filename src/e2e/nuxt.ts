import { existsSync, promises as fsp } from 'node:fs'
import { resolve } from 'node:path'
import { defu } from 'defu'
import { useTestContext } from './context.ts'
import { loadKit } from '../utils.ts'
import type { TestContext } from './types.ts'

const isNuxtApp = (dir: string) => {
  return existsSync(dir) && (
    existsSync(resolve(dir, 'pages'))
    || existsSync(resolve(dir, 'nuxt.config.js'))
    || existsSync(resolve(dir, 'nuxt.config.mjs'))
    || existsSync(resolve(dir, 'nuxt.config.cjs'))
    || existsSync(resolve(dir, 'nuxt.config.ts'))
    || existsSync(resolve(dir, '.config', 'nuxt.js'))
    || existsSync(resolve(dir, '.config', 'nuxt.mjs'))
    || existsSync(resolve(dir, '.config', 'nuxt.cjs'))
    || existsSync(resolve(dir, '.config', 'nuxt.ts'))
  )
}

const resolveRootDir = ({ options }: TestContext) => {
  const dirs = [
    options.rootDir,
    resolve(options.testDir, options.fixture),
    process.cwd(),
  ]

  for (const dir of dirs) {
    if (dir && isNuxtApp(dir)) {
      return dir
    }
  }

  throw new Error('Invalid nuxt app. (Please explicitly set `options.rootDir` pointing to a valid nuxt app)')
}

export async function loadFixtureForContext(ctx: TestContext) {
  ctx.options.rootDir = resolveRootDir(ctx)

  const randomId = Math.random().toString(36).slice(2, 8)
  const buildDir = ctx.options.buildDir || resolve(ctx.options.rootDir, '.nuxt', 'test', randomId)
  ctx.options.nuxtConfig = defu(ctx.options.nuxtConfig, { buildDir })
  ctx.options.nuxtConfig.typesDir ??= ctx.options.nuxtConfig.buildDir
  if (!ctx.options.dev) {
    ctx.options.nuxtConfig = defu(ctx.options.nuxtConfig, {
      nitro: {
        output: {
          dir: resolve(buildDir, 'output'),
        },
      },
    })
  }

  // TODO: share Nuxt instance with running Nuxt if possible
  if (ctx.options.build) {
    // avoid creating / deleting build dirs that already exist - avoids misconfiguration deletes
    const buildDir = resolve(ctx.options.rootDir, ctx.options.nuxtConfig.buildDir!)
    const buildDirExists = existsSync(buildDir)
    const { loadNuxt, logger } = await loadKit(ctx.options.rootDir)
    ctx.nuxt = await loadNuxt({
      cwd: ctx.options.rootDir,
      dev: ctx.options.dev,
      envName: ctx.options.envName,
      overrides: ctx.options.nuxtConfig,
      configFile: ctx.options.configFile,
    }).finally(() => {
      logger.restoreAll()
    })

    const resolvedBuildDir = resolve(ctx.options.rootDir, ctx.nuxt.options.buildDir)
    if (!buildDirExists && buildDir === resolvedBuildDir) {
      await fsp.mkdir(buildDir, { recursive: true })
      ctx.teardown = ctx.teardown || []
      ctx.teardown.push(() => fsp.rm(buildDir, { recursive: true, force: true }))
    }
  }
  else if (ctx.options.dev && ctx.options.server) {
    const buildDir = resolve(ctx.options.rootDir, ctx.options.nuxtConfig.buildDir!)
    const buildDirExists = existsSync(buildDir)
    if (!buildDirExists) {
      ctx.teardown = ctx.teardown || []
      ctx.teardown.push(() => fsp.rm(buildDir, { recursive: true, force: true }))
    }
  }
}

export async function loadFixture() {
  return loadFixtureForContext(useTestContext())
}

export async function buildFixtureForContext(ctx: TestContext) {
  const { buildNuxt, logger } = await loadKit(ctx.options.rootDir)

  // Hide build info for test
  const prevLevel = logger.level
  logger.level = ctx.options.logLevel
  await buildNuxt(ctx.nuxt!).finally(() => {
    logger.level = prevLevel
    logger.restoreAll()
  })
}

export async function buildFixture() {
  return buildFixtureForContext(useTestContext())
}
