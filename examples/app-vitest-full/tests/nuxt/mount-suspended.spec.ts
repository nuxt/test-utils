import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { satisfies } from 'verkit/range'
import { version as nuxtVersion } from 'nuxt/package.json'

import type { VueWrapper } from '@vue/test-utils'
import { config, mount } from '@vue/test-utils'
import App from '~/app.vue'
import OptionsComponent from '~/components/OptionsComponent.vue'
import WrapperTests from '~/components/WrapperTests.vue'
import LinkTests from '~/components/LinkTests.vue'
import NuxtLinkWithIsActive from '~/components/NuxtLinkWithIsActive.vue'

import ExportDefaultComponent from '~/components/ExportDefaultComponent.vue'
import ExportDefineComponent from '~/components/ExportDefineComponent.vue'
import ExportDefaultWithRenderComponent from '~/components/ExportDefaultWithRenderComponent.vue'
import ExportDefaultReturnsRenderComponent from '~/components/ExportDefaultReturnsRenderComponent.vue'
import ScriptSetupEmits from '~/components/ScriptSetupEmits.vue'
import ScriptSetupWatch from '~/components/ScriptSetupWatch.vue'
import OptionsApiPage from '~/pages/other/options-api.vue'
import OptionsApiComputed from '~/components/OptionsApiComputed.vue'
import OptionsApiEmits from '~/components/OptionsApiEmits.vue'
import OptionsApiWatch from '~/components/OptionsApiWatch.vue'
import ComponentWithAttrs from '~/components/ComponentWithAttrs.vue'
import ComponentWithReservedProp from '~/components/ComponentWithReservedProp.vue'
import ComponentWithReservedState from '~/components/ComponentWithReservedState.vue'
import ComponentWithImports from '~/components/ComponentWithImports.vue'
import ComponentWithCssVar from '~/components/ComponentWithCssVar.vue'
import ComponentWithPluginProvidedValue from '~/components/ComponentWithPluginProvidedValue.vue'
import GenericStateComponent from '~/components/GenericStateComponent.vue'

import { BoundAttrs, TestTeleport, CustomRandom } from '#components'
import DirectiveComponent from '~/components/DirectiveComponent.vue'
import CustomComponent from '~/components/CustomComponent.vue'
import WrapperElement from '~/components/WrapperElement.vue'
import WatcherComponent from '~/components/WatcherComponent.vue'

const formats = {
  ExportDefaultComponent,
  ExportDefineComponent,
  ExportDefaultWithRenderComponent,
  ExportDefaultReturnsRenderComponent,
}

describe('mountSuspended', () => {
  it('can mount components within nuxt suspense', async () => {
    const component = await mountSuspended(App)
    expect(component.html()).toMatchInlineSnapshot(`
      "<div>This is an auto-imported component</div>
      <div> I am a global component </div>
      <div>Index page</div>
      <a href="/test"> Test link </a>"
    `)
  })

  it('should work with #imports', async () => {
    const comp = await mountSuspended(ComponentWithImports)
    const span = comp.find('span')
    expect(span.text()).toBe('should work with #imports')
  })

  it('should handle passing setup state and props to template', async () => {
    const wrappedComponent = await mountSuspended(BoundAttrs)
    const component = mount(BoundAttrs)

    expect(component.html()).toEqual(wrappedComponent.html())
  })

  it('should work with shallow mounting within suspense', async () => {
    const component = await mountSuspended(App, { shallow: true })
    const stubName = satisfies(nuxtVersion, '^3') ? 'anonymous-stub' : 'global-component-stub'
    expect(component.html()).toMatchInlineSnapshot(`
      "<async-component-wrapper-stub></async-component-wrapper-stub>
      <${stubName}></${stubName}>
      <nuxt-page-stub></nuxt-page-stub>
      <nuxt-link-stub to="/test"></nuxt-link-stub>"
    `)
  })

  it('should render default props within nuxt suspense', async () => {
    const component = await mountSuspended(OptionsComponent)
    expect(component.find('h2').html()).toMatchInlineSnapshot(
      '"<h2>The original</h2>"',
    )
  })

  it('should render passed props within nuxt suspense', async () => {
    const component = await mountSuspended(OptionsComponent, {
      props: {
        title: 'title from mount suspense props',
      },
    })
    expect(component.find('h2').html()).toMatchInlineSnapshot(
      '"<h2>title from mount suspense props</h2>"',
    )
  })

  it('can pass slots to mounted components within nuxt suspense', async () => {
    const component = await mountSuspended(OptionsComponent, {
      slots: {
        default: () => 'slot from mount suspense',
      },
    })
    expect(component.find('div').html()).toMatchInlineSnapshot(
      '"<div>slot from mount suspense</div>"',
    )
  })

  it('can receive emitted events from components mounted within nuxt suspense', async () => {
    const onCustomEvent = vi.fn()
    const component = await mountSuspended(WrapperTests, {
      props: { onCustomEvent },
    })
    component.find('button#emitCustomEvent').trigger('click')
    expect(component.emitted()).toMatchInlineSnapshot(`
      {
        "customEvent": [
          [
            "foo",
          ],
        ],
        "otherEvent": [
          [],
        ],
      }
    `)
    expect(onCustomEvent).toHaveBeenCalledTimes(1)
    expect(onCustomEvent).toHaveBeenCalledWith('foo')
  })

  it('can receive emitted events from components using defineModel', () => {
    const onUpdateModelValue = vi.fn()
    const component = mount(WrapperTests, {
      props: { 'onUpdate:modelValue': onUpdateModelValue },
    })
    component.find('button#changeModelValue').trigger('click')
    expect(component.emitted()).toHaveProperty('update:modelValue')
    expect(onUpdateModelValue).toHaveBeenCalledTimes(1)
    expect(onUpdateModelValue).toHaveBeenCalledWith(true)
  })

  it('can receive emitted events from components mounted within nuxt suspense using defineModel', async () => {
    const onUpdateModelValue = vi.fn()
    const component = await mountSuspended(WrapperTests, {
      props: { 'onUpdate:modelValue': onUpdateModelValue },
    })
    await component.find('button#changeModelValue').trigger('click')
    expect(component.emitted()).toHaveProperty('update:modelValue')
    expect(onUpdateModelValue).toHaveBeenCalledTimes(1)
    expect(onUpdateModelValue).toHaveBeenCalledWith(true)
  })

  it('can receive emitted events from components mounted within nuxt suspense using defineModel after prop changes and multiple interactions', async () => {
    const onUpdateModelValue = vi.fn()
    const component = await mountSuspended(WrapperTests, {
      props: { 'onUpdate:modelValue': onUpdateModelValue },
    })

    await component.find('button#changeModelValue').trigger('click')
    expect(component.emitted()).toMatchInlineSnapshot(`
      {
        "update:modelValue": [
          [
            true,
          ],
        ],
      }
    `)
    expect(onUpdateModelValue).toHaveBeenCalledTimes(1)
    expect(onUpdateModelValue).toHaveBeenCalledWith(true)

    await component.setProps({ modelValue: true })

    await component.find('button#changeModelValue').trigger('click')
    expect(component.emitted()).toMatchInlineSnapshot(`
      {
        "update:modelValue": [
          [
            true,
          ],
        ],
      }
    `)
    expect(onUpdateModelValue).toHaveBeenCalledTimes(1)

    await component.setProps({ modelValue: false })

    await component.find('button#changeModelValue').trigger('click')
    expect(component.emitted()).toMatchInlineSnapshot(`
      {
        "update:modelValue": [
          [
            true,
          ],
          [
            true,
          ],
        ],
      }
    `)
    expect(onUpdateModelValue).toHaveBeenCalledTimes(2)
    expect(onUpdateModelValue).toHaveBeenCalledWith(true)
  })

  it('can pass onUpdate event to components using defineModel', async () => {
    const component = await mountSuspended(WrapperTests, {
      props: {
        'onUpdate:modelValue': async e => component.setProps({ modelValue: e }),
      },
    })

    component.find('button#changeModelValue').trigger('click')
    expect(component.emitted()).toHaveProperty('update:modelValue')
    await nextTick()
    expect(component.props('modelValue')).toBe(true)
  })

  it('can access exposed methods/refs from components mounted within nuxt suspense', async () => {
    const component = await mountSuspended(WrapperTests)
    expect(component.vm.testExpose?.()).toBe('expose was successful')
    expect(component.vm.someRef).toBe('thing')
  })

  it('can modify exposed refs from components', async () => {
    const component = await mountSuspended(WrapperTests)
    expect(component.vm.someRef).toBe('thing')
    component.vm.someRef = 'modified thing'
    expect(component.vm.someRef).toBe('modified thing')
  })

  it('respects directives registered in nuxt plugins', async () => {
    const component = await mountSuspended(DirectiveComponent)
    expect(component.html()).toMatchInlineSnapshot(`"<div data-directive="true"></div>"`)
  })

  it('respects custom component registered in nuxt plugins', async () => {
    const component = await mountSuspended(CustomComponent)
    expect(component.html()).toMatchInlineSnapshot(`"<button data-testid="test-button"> Button in TestButton component </button>"`)
  })

  it('can handle reserved words in component props', async () => {
    const comp = await mountSuspended(ComponentWithReservedProp, {
      props: {
        error: '404',
      },
    })
    const span = comp.find('span')
    expect(span.text()).toBe('404')

    await comp.setProps({
      error: '500',
    })
    expect(span.text()).toBe('500')
  })

  it('can handle reserved words in setup state', async () => {
    const comp = await mountSuspended(ComponentWithReservedState)
    const span = comp.find('span')
    expect(span.text()).toBe('false')
  })

  it('should define $attrs', async () => {
    const component = await mountSuspended(ComponentWithAttrs, { attrs: { foo: 'bar' } })
    expect(component.find('[foo="bar"]').exists()).toBe(true)
  })

  it('should capture emits from script setup and early hooks', async () => {
    const onEventFromSetup = vi.fn()
    const onEventBeforeMount = vi.fn()
    const onEventFromMounted = vi.fn()
    const component = await mountSuspended(ScriptSetupEmits, {
      props: {
        'onEvent-from-setup': onEventFromSetup,
        'onEvent-from-before-mount': onEventBeforeMount,
        'onEvent-from-mounted': onEventFromMounted,
      },
    })
    await expect.poll(() => component.emitted()).toEqual({
      'event-from-setup': [[1], [2]],
      'event-from-before-mount': [[1], [2]],
      'event-from-mounted': [[1], [2]],
    })
    expect(onEventFromSetup.mock.calls).toEqual([[1], [2]])
    expect(onEventBeforeMount.mock.calls).toEqual([[1], [2]])
    expect(onEventFromMounted.mock.calls).toEqual([[1], [2]])
  })

  it('should handle data set from immediate watches', async () => {
    const component = await mountSuspended(ScriptSetupWatch)
    await expect.poll(
      () =>
        JSON.parse(component.find('[data-testid="set-by-watches"]').text()),
    ).toEqual({
      dataFromWatchEffectOnComputedFromReactiveObject: 'data-from-reactive-object',
      dataFromWatchEffectOnReactiveObject: 'data-from-reactive-object',
      dataFromWatchEffectOnReactiveString: 'data-from-reactive-string',
      dataFromWatchOnComputedFromReactiveObject: 'data-from-reactive-object',
      dataFromWatchOnReactiveObject: 'data-from-reactive-object',
      dataFromWatchOnReactiveString: 'data-from-reactive-string',
    })
  })

  it('should handle events emitted from immediate watches', async () => {
    const component = await mountSuspended(ScriptSetupWatch)
    await expect.poll(() => component.emitted()).toEqual({
      'event-from-watch-effect-on-computed-from-reactive-object': [[1]],
      'event-from-watch-effect-on-reactive-object': [[1]],
      'event-from-watch-effect-on-reactive-string': [[1]],
      'event-from-watch-on-computed-from-reactive-object': [[1]],
      'event-from-watch-on-reactive-object': [[1]],
      'event-from-watch-on-reactive-string': [[1]],
    })
  })

  it('can mount components with use css modules', async () => {
    const component = await mountSuspended(ComponentWithCssVar)
    expect(component.text()).toBe('Css Module')
    expect(component.find('#s1').classes()).toHaveLength(1)
    expect(component.find('#s2').classes()).toHaveLength(1)
    expect(component.find('#s3').classes()).toHaveLength(0)
  })

  it('can mount components with use plugin provided value in template', async () => {
    const component = await mountSuspended(ComponentWithPluginProvidedValue)
    expect(component.find('#s1').text()).toBe('pluginProvided.value')
    expect(component.find('#s2').text()).toBe('pluginProvided.func(value)')
    expect(component.find('#s3').text()).toBe('pluginProvided.object.value')
  })

  describe('Options API', () => {
    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation((message) => {
        console.log('[spy] console.error has been called', message)
      })
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('should render asyncData and other options api properties within nuxt suspense', async () => {
      const component = await mountSuspended(OptionsApiPage)
      expect(component.find('[data-testid="greeting-in-setup"]').text()).toBe('Hello, setup')
      expect(component.find('[data-testid="greeting-in-data1"]').text()).toBe('Hello, data1')
      expect(component.find('[data-testid="greeting-in-data2"]').text()).toBe('Hello, overwritten by asyncData')
      expect(component.find('[data-testid="greeting-in-data3"]').text()).toBe('Hello, world')
      expect(component.find('[data-testid="greeting-in-data4"]').text()).toBe('Hello, default')
      expect(component.find('[data-testid="greeting-in-computed"]').text()).toBe('Hello, computed property')
      expect(component.find('[data-testid="computed-data1"]').text()).toBe('Hello, data1')
      expect(component.find('[data-testid="computed-data2"]').text()).toBe('Hello')
      expect(component.find('[data-testid="computed-with-methods"]').text()).toBe('Hello, method')
      expect(component.find('[data-testid="computed-with-config"]').text()).toBe('Hello, world')
      expect(component.find('[data-testid="computed-with-setup-ref"]').text()).toBe('Hello')
      expect(component.find('[data-testid="greeting-in-methods"]').text()).toBe('Hello, method')
      expect(component.find('[data-testid="return-data1"]').text()).toBe('Hello, data1')
      expect(component.find('[data-testid="return-computed-data1"]').text()).toBe('Hello, data1')
      expect(component.find('[data-testid="return-computed-data2"]').text()).toBe('Hello')
      expect(component.find('[data-testid="return-config-data"]').text()).toBe('Hello, world')
      expect(component.find('[data-testid="return-ref-in-setup-data"]').text()).toBe('Hello')
      expect(component.find('[data-testid="return-props-data"]').text()).toBe('Hello')
    })

    it('should not output error when button in page is clicked', async () => {
      const component = await mountSuspended(OptionsApiPage)
      await component.find('[data-testid="button-in-page"]').trigger('click')
      expect(console.error).not.toHaveBeenCalled()
    })

    it('should not output error when button in component is clicked', async () => {
      const component = await mountSuspended(OptionsApiPage)
      await component.find('[data-testid="test-button"]').trigger('click')
      expect(console.error).not.toHaveBeenCalled()
    })

    it('should handle computed defined as functions and as objects', async () => {
      const component = await mountSuspended(OptionsApiComputed)
      expect(component.find('[data-testid="simple-function"]').text()).toBe('simple-function')
      expect(component.find('[data-testid="object-with-get"]').text()).toBe('object-with-get')
      expect(component.find('[data-testid="object-with-get-and-set"]').text()).toBe('object-with-get-and-set')
      expect(console.error).not.toHaveBeenCalled()
    })

    it('should handle computed defined with setter can set value', async () => {
      const component = await mountSuspended(OptionsApiComputed)
      await component.find('[data-testid="hanlde-change-object-with-get-and-set"]').trigger('click')
      expect(component.find('[data-testid="object-with-get-and-set"]').text()).toBe('object-with-get-and-set (changed)')
      expect(console.error).not.toHaveBeenCalled()
    })

    it('should capture emits from setup and early hooks', async () => {
      const onEventFromSetup = vi.fn()
      const onEventBeforeMount = vi.fn()
      const onEventFromMounted = vi.fn()
      const component = await mountSuspended(OptionsApiEmits, {
        props: {
          'onEvent-from-setup': onEventFromSetup,
          'onEvent-from-before-mount': onEventBeforeMount,
          'onEvent-from-mounted': onEventFromMounted,
        },
      })
      await expect.poll(() => component.emitted()).toEqual({
        'event-from-setup': [[1], [2]],
        'event-from-before-mount': [[1], [2]],
        'event-from-mounted': [[1], [2]],
      })
      expect(console.error).not.toHaveBeenCalled()
      expect(onEventFromSetup.mock.calls).toEqual([[1], [2]])
      expect(onEventBeforeMount.mock.calls).toEqual([[1], [2]])
      expect(onEventFromMounted.mock.calls).toEqual([[1], [2]])
    })

    it('should handle data set from immediate watches', async () => {
      const component = await mountSuspended(OptionsApiWatch)
      await expect.poll(
        () =>
          JSON.parse(component.find('[data-testid="set-by-watches"]').text()),
      ).toEqual({
        dataFromInternalDataObject: 'data-from-internal-data-object',
        dataMappedFromExternalReactiveStore: 'data-from-external-reactive-store',
      })
      expect(console.error).not.toHaveBeenCalled()
    })

    it('should handle events emitted from immediate watches', async () => {
      const onEventfromInternalDataObject = vi.fn()
      const onEventMappedFromExternalReactiveStore = vi.fn()
      const component = await mountSuspended(OptionsApiWatch, {
        props: {
          'onEvent-from-internal-data-object': onEventfromInternalDataObject,
          'onEvent-mapped-from-external-reactive-store': onEventMappedFromExternalReactiveStore,
        },
      })
      await expect.poll(() => component.emitted()).toEqual({
        'event-from-internal-data-object': [[1]],
        'event-mapped-from-external-reactive-store': [[1]],
      })
      expect(console.error).not.toHaveBeenCalled()
      expect(onEventfromInternalDataObject.mock.calls).toEqual([[1]])
      expect(onEventMappedFromExternalReactiveStore.mock.calls).toEqual([[1]])
    })
  })
})

describe.each(Object.entries(formats))(`%s`, (name, component) => {
  let wrapper: VueWrapper<InstanceType<typeof component>>

  beforeEach(async () => {
    wrapper = await mountSuspended(component, {
      props: {
        myProp: 'Hello nuxt-vitest',
        myArrayProp: ['hello', 'nuxt', 'vitest'],
        myObjProp: { title: 'Hello nuxt/test-utils' },
      },
    })
  })

  it('mounts with props', () => {
    expect(wrapper.html()).toEqual(`
<div>
  <h1>${name}</h1><pre>Hello nuxt-vitest</pre><pre>XHello nuxt-vitest</pre><span>hello</span><span>nuxt</span><span>vitest</span><span>myObjProp: {"title":"Hello nuxt/test-utils"}</span>
</div>
    `.trim())

    expect(wrapper.props()).toEqual({
      myProp: 'Hello nuxt-vitest',
      myArrayProp: ['hello', 'nuxt', 'vitest'],
      myObjProp: { title: 'Hello nuxt/test-utils' },
    })

    expect(wrapper.props('myProp')).toBe('Hello nuxt-vitest')
  })

  it('can be updated with setProps', async () => {
    await wrapper.setProps({
      myProp: 'updated title',
    })
    expect(wrapper.html()).toEqual(`
<div>
  <h1>${name}</h1><pre>updated title</pre><pre>XHello nuxt-vitest</pre><span>hello</span><span>nuxt</span><span>vitest</span><span>myObjProp: {"title":"Hello nuxt/test-utils"}</span>
</div>
    `.trim())

    expect(wrapper.props()).toEqual({
      myProp: 'updated title',
      myArrayProp: ['hello', 'nuxt', 'vitest'],
      myObjProp: { title: 'Hello nuxt/test-utils' },
    })
  })

  it('can be updated array with setProps', async () => {
    await wrapper.setProps({
      myProp: 'updated title',
      myArrayProp: ['updated', 'prop'],
    })
    expect(wrapper.html()).toEqual(`
<div>
  <h1>${name}</h1><pre>updated title</pre><pre>XHello nuxt-vitest</pre><span>updated</span><span>prop</span><span>myObjProp: {"title":"Hello nuxt/test-utils"}</span>
</div>
    `.trim())
  })

  it('can be updated object with setProps', async () => {
    await wrapper.setProps({
      myProp: 'updated title',
      myObjProp: {},
    })
    expect(wrapper.html()).toEqual(`
<div>
  <h1>${name}</h1><pre>updated title</pre><pre>XHello nuxt-vitest</pre><span>hello</span><span>nuxt</span><span>vitest</span><span>myObjProp: {}</span>
</div>
    `.trim())
  })

  it('can be updated to null with setProps', async () => {
    await wrapper.setProps({
      myProp: 'updated title',
      myObjProp: null,
    })
    expect(wrapper.html()).toEqual(`
<div>
  <h1>${name}</h1><pre>updated title</pre><pre>XHello nuxt-vitest</pre><span>hello</span><span>nuxt</span><span>vitest</span><span>myObjProp: null</span>
</div>
    `.trim())
  })

  it('can be updated to undefined with setProps', async () => {
    await wrapper.setProps({
      myProp: 'updated title',
      myObjProp: undefined,
    })
    expect(wrapper.html()).toEqual(`
<div>
  <h1>${name}</h1><pre>updated title</pre><pre>XHello nuxt-vitest</pre><span>hello</span><span>nuxt</span><span>vitest</span><span>myObjProp: {}</span>
</div>
    `.trim())
  })
})

it('renders links correctly', async () => {
  const component = await mountSuspended(LinkTests)

  expect(component.html()).toMatchInlineSnapshot(`"<div><a href="/test"> Link with string to prop </a><a href="/test"> Link with object to prop </a></div>"`)
})

it('receives correct isActive and isExactActive values in custom slot', async () => {
  const component = await mountSuspended(NuxtLinkWithIsActive, {
    route: '/about',
  })

  const aboutLink = component.find('a[href="/about"]')
  expect(aboutLink.classes()).toContain('active')
  expect(aboutLink.attributes('data-is-active')).toBe('true')
  expect(aboutLink.attributes('data-is-exact-active')).toBe('true')
})

it('does not apply isActive when route does not match', async () => {
  const component = await mountSuspended(NuxtLinkWithIsActive, {
    route: '/',
  })

  const aboutLink = component.find('a[href="/about"]')
  expect(aboutLink.classes()).not.toContain('active')
  expect(aboutLink.attributes('data-is-active')).toBe('false')
  expect(aboutLink.attributes('data-is-exact-active')).toBe('false')
})

it('keeps parent link active without exact match on nested routes', async () => {
  const component = await mountSuspended(NuxtLinkWithIsActive, {
    route: '/about/team',
  })

  const aboutLink = component.find('a[href="/about"]')
  const teamLink = component.find('a[href="/about/team"]')

  expect(aboutLink.classes()).toContain('active')
  expect(aboutLink.attributes('data-is-active')).toBe('true')
  expect(aboutLink.attributes('data-is-exact-active')).toBe('false')

  expect(teamLink.classes()).toContain('active')
  expect(teamLink.attributes('data-is-active')).toBe('true')
  expect(teamLink.attributes('data-is-exact-active')).toBe('true')
})

it('element should be changed', async () => {
  const component = await mountSuspended(WrapperElement, { props: { as: 'div' } })

  expect(component.element.tagName).toBe('DIV')

  await component.setProps({ as: 'span' })

  expect(component.element.tagName).toBe('SPAN')
})

it('teleport should work', async () => {
  expect(document.getElementById('teleport-title')).toBeFalsy()

  const wrapper = await mountSuspended(TestTeleport)
  expect(document.getElementById('teleport-title')).toBeTruthy()

  wrapper.unmount()
  expect(document.getElementById('teleport-title')).toBeFalsy()
})

const { useCounterMock } = vi.hoisted(() => {
  return {
    useCounterMock: vi.fn(() => {
      return {
        isPositive: (): boolean => false,
      }
    }),
  }
})

describe('composable state isolation', () => {
  mockNuxtImport('useCounter', () => {
    return useCounterMock
  })

  it('shows zero or negative state by default', async () => {
    const component = await mountSuspended(GenericStateComponent, { scoped: true })
    expect(component.text()).toMatchInlineSnapshot('"Zero or negative count"')
  })

  it('shows positive state when counter is positive', async () => {
    useCounterMock.mockRestore()
    useCounterMock.mockImplementation(() => ({
      isPositive: () => true,
    }))
    const component = await mountSuspended(GenericStateComponent, { scoped: true })
    expect(component.text()).toMatchInlineSnapshot('"Positive count"')
  })
})

describe('watcher cleanup validation', () => {
  let watcherCallCount = 0
  beforeEach(() => {
    watcherCallCount = 0
    // Mock console.log to count watcher calls
    vi.spyOn(console, 'log').mockImplementation((message) => {
      if (typeof message === 'string' && message.includes('Test state has changed')) {
        watcherCallCount++
      }
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('mounts component in test 1', async () => {
    await mountSuspended(WatcherComponent, {
      props: {
        title: 'Component 1',
      },
      scoped: true,
    })

    expect(watcherCallCount).toBe(0)
  })

  it('mounts component in test 2 and validates watcher cleanup', async () => {
    await mountSuspended(WatcherComponent, {
      props: {
        title: 'Component 2',
      },
      scoped: true,
    })

    watcherCallCount = 0

    const state = useState('testState')
    state.value = 'new state'

    await nextTick()

    expect(watcherCallCount).toBe(1)
  })

  it('exposes an empty setupState for components without setup', async () => {
    const wrapper = await mountSuspended(defineComponent({
      render: () => h('h1', {}, 'Hello Nuxt!'),
    }))

    expect(wrapper.setupState).toEqual({})
  })

  it('can spy component setup state via setupState', async () => {
    const wrapper = await mountSuspended(CustomRandom, {
      spy: true,
    })

    vi.mocked(wrapper.setupState.getRandom).mockImplementation(() => 200)

    await wrapper.find('#random').trigger('click')

    expect(wrapper.setupState.getRandom).toHaveBeenCalled()
    expect(wrapper.setupState.random).toHaveBeenCalledWith(200)
    expect(wrapper.setupState.input.value).toBe(400)
  })

  it('can spy component exposed via setupState', async () => {
    const wrapper = await mountSuspended(CustomRandom, {
      spy: true,
    })

    vi.mocked(wrapper.setupState.getRandom2).mockImplementation(() => 200)

    await wrapper.find('#random2').trigger('click')

    expect(wrapper.setupState.getRandom2).toHaveBeenCalled()
    expect(wrapper.setupState.random2).toHaveBeenCalledWith(200)
    expect(wrapper.setupState.input.value).toBe(400)
  })
})

describe('NuxtLink and RouterLink stubbing', () => {
  it.each([
    [{ NuxtLink: true }],
    [['NuxtLink']],
    [{ 'nuxt-link': true }],
    [['nuxt-link']],
  ])('stubs NuxtLink via global.stubs %o', async (stubs) => {
    const wrapper = await mountSuspended(LinkTests, { global: { stubs } })
    expect(wrapper.html()).toContain('<nuxt-link-stub to="/test"></nuxt-link-stub>')
  })

  it.for([
    [{ NuxtLink: true }],
    [['NuxtLink']],
    [{ 'nuxt-link': true }],
    [['nuxt-link']],
  ])('stubs NuxtLink via config.global.stubs %o', async ([stubs], { onTestFinished }) => {
    const originalStubs = config.global.stubs
    onTestFinished(() => {
      config.global.stubs = originalStubs
    })
    config.global.stubs = stubs as typeof config.global.stubs
    const wrapper = await mountSuspended(LinkTests)
    expect(wrapper.html()).toContain('<nuxt-link-stub to="/test"></nuxt-link-stub>')
  })

  it('uses stubbed RouterLink by default', async () => {
    const wrapper = await mountSuspended(LinkTests, {
      route: '/test',
    })
    expect(wrapper.find('a[href="/test"]').attributes('aria-current')).toBeUndefined()
  })

  it('uses real RouterLink when provided in global.components', async () => {
    const wrapper = await mountSuspended(LinkTests, {
      route: '/test',
      global: {
        components: { RouterLink: useNuxtApp().vueApp.component('RouterLink')! },
      },
    })
    expect(wrapper.find('a[href="/test"]').attributes('aria-current')).toBeDefined()
  })

  it('uses custom RouterLink when provided in global.components', async () => {
    const wrapper = await mountSuspended(LinkTests, {
      global: {
        components: { RouterLink: { template: '<span class="test-custom-link"><slot /></span>' } },
      },
    })
    expect(wrapper.find('.test-custom-link').text()).toBe('Link with string to prop')
  })
})
