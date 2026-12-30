import { x } from 'tinyexec'
import { join } from 'node:path'
import { rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

const TEST_TIMEOUT = process.env.CI ? 60_000 : 30_000

const fixtureDir = fileURLToPath(new URL('../fixtures/suspense-warning', import.meta.url))

describe('suspense warning', () => {
  afterAll(async () => {
    await rm(join(fixtureDir, '.nuxt'), { recursive: true, force: true })
  })

  it('should only filter the experimental <Suspense> message', async () => {
    const result = await x('vitest', ['run', '--no-color'], {
      nodeOptions: { cwd: fixtureDir },
    })

    expect.assert(result.exitCode === 0, result.stderr)

    expect(result.stdout).toContain('=== console.info ===')
    expect(result.stdout + result.stderr).not.toContain('<Suspense> is an experimental feature')
  }, TEST_TIMEOUT)
})
