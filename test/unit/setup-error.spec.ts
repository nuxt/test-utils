import { x } from 'tinyexec'
import { join } from 'node:path'
import { rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

const TEST_TIMEOUT = process.env.CI ? 60_000 : 30_000

const fixtureDir = fileURLToPath(new URL('../fixtures/setup-error', import.meta.url))

describe('setup error', () => {
  afterAll(async () => {
    await rm(join(fixtureDir, '.nuxt'), { recursive: true, force: true })
  })

  it('should log the cause of an error thrown while nuxt is starting', async () => {
    const result = await x('vitest', ['run', '--no-color'], {
      nodeOptions: { cwd: fixtureDir },
    })

    expect.assert(result.exitCode === 0, result.stderr)

    expect(result.stderr).toContain('=== plugin error ===')
    expect(result.stderr).toContain('broken.client.ts')
  }, TEST_TIMEOUT)
})
