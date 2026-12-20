import { isBun } from 'std-env'
import type { TestRunner } from './types.ts'

export function detectTestRunner(): TestRunner | undefined {
  if (process.env.VITEST === 'true') {
    return 'vitest'
  }
  if (process.env.JEST_WORKER_ID) {
    return 'jest'
  }
  if (isBun) {
    return 'bun'
  }
  return undefined
}

declare const __NUXT_VITEST_RESOLVED__: boolean | undefined

export function warnIfVitestNuxtEnv() {
  if (typeof __NUXT_VITEST_RESOLVED__ === 'boolean' && __NUXT_VITEST_RESOLVED__) {
    console.warn(
      'Do not use defineVitestConfig or defineVitestProject for end-to-end tests, as they only work with nuxt client-environment tests.\n'
      + 'Please refer to the setup section: https://nuxt.com/docs/4.x/getting-started/testing#setup')
  }
}

export async function waitWithTimeout(promise: Promise<unknown>, ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise.then(() => false),
      new Promise<true>((resolve) => {
        timer = setTimeout(() => resolve(true), ms)
      }),
    ])
  }
  finally {
    clearTimeout(timer)
  }
}
