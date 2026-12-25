import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { x } from 'tinyexec'
import { afterAll, describe, expect, it } from 'vitest'

const TEST_TIMEOUT = process.env.CI ? 60_000 : 30_000

const fixtureDir = fileURLToPath(new URL('../fixtures/vm-pools', import.meta.url))

describe.each([
  ['vmForks', 'happy-dom'],
  ['vmForks', 'jsdom'],
  ['vmThreads', 'happy-dom'],
  ['vmThreads', 'jsdom'],
])('nuxt environment in %s with %s', (pool, domEnvironment) => {
  afterAll(async () => {
    await rm(join(fixtureDir, '.nuxt'), { recursive: true, force: true })
  })

  it('should set up the window before other setup files', async () => {
    const result = await runVitest('setup-file')

    expect.assert(result.exitCode === 0, result.stderr)
  }, TEST_TIMEOUT)

  it('should not share indexedDB between test files', async () => {
    const result = await runVitest('indexeddb')

    expect.assert(result.exitCode === 0, result.stderr)
    expect(result.stdout).toMatch(/Test Files\s+2 passed/)
  }, TEST_TIMEOUT)

  it.each(['timer', 'listener'])('should report errors thrown in a %s', async (source) => {
    const result = await runVitest(`${source}-error`)

    expect(result.exitCode).toBe(1)
    expect(result.stderr).toContain(`#### ${source} error ####`)
  }, TEST_TIMEOUT)

  it.runIf(domEnvironment === 'jsdom')('should support jsdom options', async () => {
    const result = await runVitest('jsdom-options')

    expect.assert(result.exitCode === 0, result.stderr)
  }, TEST_TIMEOUT)

  // happy-dom doesn't dispatch `error` events when vitest reports the errors
  it.runIf(domEnvironment === 'jsdom')('should not report errors handled by a test', async () => {
    const result = await runVitest('handled-error')

    expect.assert(result.exitCode === 0, result.stderr)
  }, TEST_TIMEOUT)

  function runVitest(filter: string) {
    return x('vitest', ['run', `--pool=${pool}`, '--no-color', filter], {
      nodeOptions: {
        cwd: fixtureDir,
        env: { VITEST_DOM_ENV: domEnvironment },
      },
    })
  }
})
