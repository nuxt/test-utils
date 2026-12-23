import type { VueWrapper } from '@vue/test-utils'

interface Options {
  hasNuxtPage(): boolean
}

const PLUGIN_NAME = 'nuxt-test-utils'

// @vue/test-utils is optional
// If import fails, hasNuxtPage always returns false
const config = await import('@vue/test-utils')
  .then(r => r.config)
  .catch(() => undefined)

export function getVueWrapperPlugin(): Options {
  if (!config) {
    return {
      hasNuxtPage: () => false,
    }
  }

  const installed = config.plugins.VueWrapper.installedPlugins
    .find(({ options }) => options?._name === PLUGIN_NAME)

  if (installed) return installed.options

  const options = createPluginOptions()

  config.plugins.VueWrapper.install((instance, options) => {
    options.addInstance(instance)
    return {}
  }, options)

  return options
}

function createPluginOptions() {
  const refs = new Set<WeakRef<VueWrapper>>()
  const instances = new WeakSet<VueWrapper>()
  const finalizer = new FinalizationRegistry<WeakRef<VueWrapper>>((ref) => {
    refs.delete(ref)
  })

  function addInstance(instance: VueWrapper) {
    if (instances.has(instance)) return
    instances.add(instance)
    const ref = new WeakRef(instance)
    refs.add(ref)
    finalizer.register(instance, ref, ref)
  }

  function* enumerateInstances() {
    for (const ref of refs) {
      const instance = ref.deref()
      if (!instance || !instance.exists()) {
        refs.delete(ref)
        finalizer.unregister(ref)
        continue
      }
      yield instance
    }
  }

  function hasComponent(name: string) {
    for (const instance of enumerateInstances()) {
      if (instance.findComponent({ name }).exists()) {
        return true
      }
    }
    return false
  }

  return {
    _name: PLUGIN_NAME,
    addInstance,
    hasNuxtPage() {
      return hasComponent('NuxtPage')
    },
  }
}
