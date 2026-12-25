import type { Plugin } from 'vite'
import type {} from 'vitest/node'

const PLUGIN_NAME = 'nuxt:vitest:vm-pools'

/**
 * In the `vmThreads` and `vmForks` pools the window is set up by a setup file, which has to finish
 * before other setup files use the window. By default, vitest runs them in parallel.
 */
export function NuxtVitestVMPoolsPlugin(vmEntryPath: string): Plugin {
  return {
    name: PLUGIN_NAME,
    configureVitest({ project: { config } }) {
      if (config.pool === 'vmThreads' || config.pool === 'vmForks') {
        config.sequence.setupFiles = 'list'
        config.setupFiles.unshift(vmEntryPath)
      }
    },
  }
}
