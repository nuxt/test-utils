import { beforeEach, describe, expect, it } from 'vitest'
import Module from 'node:module'
import { rollup } from 'rollup'
import type { InputPluginOption } from 'rollup'
import { createMockPlugin } from '../../src/module/plugins/mock'
import type { MockPluginContext } from '../../src/module/plugins/mock'

describe('mocking', () => {
  const pluginContext: MockPluginContext = { imports: [], components: [] }
  const plugin = createMockPlugin(pluginContext)
  const getTransformResult = (code: string) => new Promise<{ code: string, sourcemap: Module.SourceMap }>((resolve, reject) => {
    const input = '/some/file.ts'
    rollup({
      input,
      plugins: [
        {
          name: 'virtual',
          resolveId: id => id === input ? input : { id, external: true },
          load: () => code,
        },
        plugin.vite() as InputPluginOption,
        {
          name: 'resolve',
          transform: {
            order: 'post',
            handler(code, _) {
              const sourcemap = this.getCombinedSourcemap()
              resolve({
                code,
                sourcemap: new Module.SourceMap(sourcemap as unknown as Module.SourceMapPayload),
              })
              // suppress any errors from rollup itself
              return 'export default 42'
            },
          },
        },
      ],
    }).catch(reject)
  })

  const getResult = (code: string) => getTransformResult(code).then(r => r.code)

  beforeEach(() => {
    pluginContext.components = []
    pluginContext.imports = []
  })

  describe('import mocking', () => {
    it('should transform code with mocked imports', async () => {
      pluginContext.imports = [{
        name: 'useSomeExport',
        from: 'bob',
      }]
      const expected = `
        "import {vi} from "vitest";

        vi.hoisted(() => {
          if(!globalThis.__NUXT_VITEST_MOCKS){
            vi.stubGlobal("__NUXT_VITEST_MOCKS", {})
          }
        });

        vi.mock("bob", async (importOriginal) => {
          if (!globalThis.__NUXT_VITEST_MOCKS["bob"] || false) {
            const original = await importOriginal()
            const previous = (globalThis.__NUXT_VITEST_MOCKS["bob"] ?? {}).__NUXT_VITEST_MOCKS_PREVIOUS ?? {}
            globalThis.__NUXT_VITEST_MOCKS["bob"] = { ...original, ...previous }
            globalThis.__NUXT_VITEST_MOCKS["bob"].__NUXT_VITEST_MOCKS_ORIGINAL = { ...original }
            globalThis.__NUXT_VITEST_MOCKS["bob"].__NUXT_VITEST_MOCKS_PREVIOUS = { ...previous }
          }
          globalThis.__NUXT_VITEST_MOCKS["bob"]["useSomeExport"] = await (() => {
                  return () => 'mocked'
                })(globalThis.__NUXT_VITEST_MOCKS["bob"].__NUXT_VITEST_MOCKS_ORIGINAL["useSomeExport"])
          globalThis.__NUXT_VITEST_MOCKS["bob"].__NUXT_VITEST_MOCKS_PREVIOUS["useSomeExport"] = globalThis.__NUXT_VITEST_MOCKS["bob"]["useSomeExport"]
          return globalThis.__NUXT_VITEST_MOCKS["bob"]
        });

                import { mockNuxtImport } from '@nuxt/test-utils/runtime'
                
              
         import "bob";"
      `
      expect(await getResult(`
        import { mockNuxtImport } from '@nuxt/test-utils/runtime'
        mockNuxtImport('useSomeExport', () => {
          return () => 'mocked'
        })
      `)).toMatchInlineSnapshot(expected)

      expect(await getResult(`
        import { mockNuxtImport } from '@nuxt/test-utils/runtime'
        mockNuxtImport(useSomeExport, () => {
          return () => 'mocked'
        })
      `)).toMatchInlineSnapshot(expected)
    })

    it('should replace the call with the mock when its return value is used', async () => {
      pluginContext.imports = [{
        name: 'useSomeExport',
        from: 'bob',
      }]
      const code = await getResult(`
        import { mockNuxtImport } from '@nuxt/test-utils/runtime'
        const useSomeExportMock = mockNuxtImport('useSomeExport', () => vi.fn())
      `)
      expect(code).toContain('const useSomeExportMock = globalThis.__NUXT_VITEST_MOCKS["bob"]["useSomeExport"]')
      expect(code).toContain('globalThis.__NUXT_VITEST_MOCKS["bob"]["useSomeExport"] = await (() => vi.fn())(')
      expect(code).not.toContain('mockNuxtImport(')
    })

    it('should not add `vi` import if it already exists', async () => {
      pluginContext.imports = [{
        name: 'useSomeExport',
        from: 'bob',
      }]
      const source = `
        import { expect, vi, it } from 'vitest'
        mockNuxtImport('useSomeExport', () => 'bob')
        
        it('test', () => {
          const a = vi.fn()
          expect(1).toBe(1)
        })
      `
      const { code, sourcemap } = await getTransformResult(source)
      expect(code).toMatchInlineSnapshot(`
        "
                import { expect, vi, it } from 'vitest'
        vi.hoisted(() => {
          if(!globalThis.__NUXT_VITEST_MOCKS){
            vi.stubGlobal("__NUXT_VITEST_MOCKS", {})
          }
        });

        vi.mock("bob", async (importOriginal) => {
          if (!globalThis.__NUXT_VITEST_MOCKS["bob"] || false) {
            const original = await importOriginal()
            const previous = (globalThis.__NUXT_VITEST_MOCKS["bob"] ?? {}).__NUXT_VITEST_MOCKS_PREVIOUS ?? {}
            globalThis.__NUXT_VITEST_MOCKS["bob"] = { ...original, ...previous }
            globalThis.__NUXT_VITEST_MOCKS["bob"].__NUXT_VITEST_MOCKS_ORIGINAL = { ...original }
            globalThis.__NUXT_VITEST_MOCKS["bob"].__NUXT_VITEST_MOCKS_PREVIOUS = { ...previous }
          }
          globalThis.__NUXT_VITEST_MOCKS["bob"]["useSomeExport"] = await (() => 'bob')(globalThis.__NUXT_VITEST_MOCKS["bob"].__NUXT_VITEST_MOCKS_ORIGINAL["useSomeExport"])
          globalThis.__NUXT_VITEST_MOCKS["bob"].__NUXT_VITEST_MOCKS_PREVIOUS["useSomeExport"] = globalThis.__NUXT_VITEST_MOCKS["bob"]["useSomeExport"]
          return globalThis.__NUXT_VITEST_MOCKS["bob"]
        });

                
                
                it('test', () => {
                  const a = vi.fn()
                  expect(1).toBe(1)
                })
              
         import "bob";"
      `)
      expect(code).not.toContain('import {vi} from "vitest";')

      expect(code.split('\n')[25]?.substring(10)).toBe('expect(1).toBe(1)')
      expect(source.split('\n')[6]?.substring(10)).toBe('expect(1).toBe(1)')
      expect(sourcemap.findEntry(25, 10)).toMatchObject({
        generatedLine: 25,
        generatedColumn: 10,
        originalLine: 6,
        originalColumn: 10,
        originalSource: '/some/file.ts',
      })
    })

    it('should not add `vi` import if it is imported from `vite-plus/test`', async () => {
      pluginContext.imports = [{
        name: 'useSomeExport',
        from: 'bob',
      }]
      const code = await getResult(`
        import { expect, vi, it } from 'vite-plus/test'
        mockNuxtImport('useSomeExport', () => 'bob')
      `)
      expect(code).not.toContain('import {vi} from')
      expect(code).toMatch(/^\s*import \{ expect, vi, it \} from 'vite-plus\/test'\nvi\.hoisted\(/)
    })

    it('should add `vi` import from the vitest specifier already used in the file', async () => {
      pluginContext.imports = [{
        name: 'useSomeExport',
        from: 'bob',
      }]
      const code = await getResult(`
        import { expect, it } from 'vite-plus/test'
        mockNuxtImport('useSomeExport', () => 'bob')
      `)
      expect(code).toMatch(/^import \{vi\} from "vite-plus\/test";\n/)
      expect(code).not.toContain('"vitest"')
    })

    it.each(['vitest', 'vite-plus/test'])('should add `vi` import if `vi` from `%s` is aliased', async (source) => {
      pluginContext.imports = [{
        name: 'useSomeExport',
        from: 'bob',
      }]
      const code = await getResult(`
        import { vi as testVi } from '${source}'
        mockNuxtImport('useSomeExport', () => 'bob')
      `)
      expect(code.startsWith(`import {vi} from ${JSON.stringify(source)};\n`)).toBe(true)
    })

    it('should transform code with unmock imports', async () => {
      pluginContext.imports = [{
        name: 'useParent1',
        from: 'parent',
      }, {
        name: 'useParent2',
        from: 'parent',
      }, {
        name: 'useChild',
        from: 'child',
      }]
      const source = `
        import { mockNuxtImport, unmockNuxtImport } from '@nuxt/test-utils/runtime'
        unmockNuxtImport(useParent1)
        mockNuxtImport(useChild, () => 'child')
        mockNuxtImport(useParent2, () => 'parent2')
        
        it('test', () => {
          const a = vi.fn()
          expect(1).toBe(1)
        })
      `
      const { code, sourcemap } = await getTransformResult(source)
      expect(code).toMatchInlineSnapshot(`
        "import {vi} from "vitest";

        vi.hoisted(() => {
          if(!globalThis.__NUXT_VITEST_MOCKS){
            vi.stubGlobal("__NUXT_VITEST_MOCKS", {})
          }
        });

        vi.unmock("parent");
        vi.mock("parent", async (importOriginal) => {
          if (!globalThis.__NUXT_VITEST_MOCKS["parent"] || true) {
            const original = await importOriginal()
            const previous = (globalThis.__NUXT_VITEST_MOCKS["parent"] ?? {}).__NUXT_VITEST_MOCKS_PREVIOUS ?? {}
            globalThis.__NUXT_VITEST_MOCKS["parent"] = { ...original, ...previous }
            globalThis.__NUXT_VITEST_MOCKS["parent"].__NUXT_VITEST_MOCKS_ORIGINAL = { ...original }
            globalThis.__NUXT_VITEST_MOCKS["parent"].__NUXT_VITEST_MOCKS_PREVIOUS = { ...previous }
          }
          globalThis.__NUXT_VITEST_MOCKS["parent"]["useParent1"] = globalThis.__NUXT_VITEST_MOCKS["parent"].__NUXT_VITEST_MOCKS_ORIGINAL["useParent1"]
          delete globalThis.__NUXT_VITEST_MOCKS["parent"].__NUXT_VITEST_MOCKS_PREVIOUS["useParent1"]
          globalThis.__NUXT_VITEST_MOCKS["parent"]["useParent2"] = await (() => 'parent2')(globalThis.__NUXT_VITEST_MOCKS["parent"].__NUXT_VITEST_MOCKS_ORIGINAL["useParent2"])
          globalThis.__NUXT_VITEST_MOCKS["parent"].__NUXT_VITEST_MOCKS_PREVIOUS["useParent2"] = globalThis.__NUXT_VITEST_MOCKS["parent"]["useParent2"]
          return globalThis.__NUXT_VITEST_MOCKS["parent"]
        });
        vi.mock("child", async (importOriginal) => {
          if (!globalThis.__NUXT_VITEST_MOCKS["child"] || false) {
            const original = await importOriginal()
            const previous = (globalThis.__NUXT_VITEST_MOCKS["child"] ?? {}).__NUXT_VITEST_MOCKS_PREVIOUS ?? {}
            globalThis.__NUXT_VITEST_MOCKS["child"] = { ...original, ...previous }
            globalThis.__NUXT_VITEST_MOCKS["child"].__NUXT_VITEST_MOCKS_ORIGINAL = { ...original }
            globalThis.__NUXT_VITEST_MOCKS["child"].__NUXT_VITEST_MOCKS_PREVIOUS = { ...previous }
          }
          globalThis.__NUXT_VITEST_MOCKS["child"]["useChild"] = await (() => 'child')(globalThis.__NUXT_VITEST_MOCKS["child"].__NUXT_VITEST_MOCKS_ORIGINAL["useChild"])
          globalThis.__NUXT_VITEST_MOCKS["child"].__NUXT_VITEST_MOCKS_PREVIOUS["useChild"] = globalThis.__NUXT_VITEST_MOCKS["child"]["useChild"]
          return globalThis.__NUXT_VITEST_MOCKS["child"]
        });

                import { mockNuxtImport, unmockNuxtImport } from '@nuxt/test-utils/runtime'
                
                
                
                
                it('test', () => {
                  const a = vi.fn()
                  expect(1).toBe(1)
                })
              
         import "parent";
         import "child";"
      `)

      expect(code.split('\n')[43]?.substring(10)).toBe('expect(1).toBe(1)')
      expect(source.split('\n')[8]?.substring(10)).toBe('expect(1).toBe(1)')
      expect(sourcemap.findEntry(43, 10)).toMatchObject({
        generatedLine: 43,
        generatedColumn: 10,
        originalLine: 8,
        originalColumn: 10,
        originalSource: '/some/file.ts',
      })
    })
  })

  describe('component mocking', () => {
    it('should work', async () => {
      pluginContext.components = [{
        chunkName: 'Thing',
        export: 'default',
        kebabName: 'thing',
        pascalName: 'Thing',
        prefetch: false,
        preload: false,
        shortPath: 'thing.vue',
        filePath: '/test/thing.vue',
      }]
      const source = `
        import { mockComponent } from '@nuxt/test-utils/runtime'
        mockComponent('MyComponent', () => import('./MockComponent.vue'))

        it('test', () => {
          const a = vi.fn()
          expect(1).toBe(1)
        })
      `
      const { code, sourcemap } = await getTransformResult(source)
      expect(code).toMatchInlineSnapshot(`
        "import {vi} from "vitest";

        vi.hoisted(() => {
          if(!globalThis.__NUXT_VITEST_MOCKS){
            vi.stubGlobal("__NUXT_VITEST_MOCKS", {})
          }
        });

        vi.mock("MyComponent", async () => {
          const factory = (() => import('./MockComponent.vue'));
          const result = typeof factory === 'function' ? await factory() : await factory
          return 'default' in result ? result : { default: result }
        });

                import { mockComponent } from '@nuxt/test-utils/runtime'
                

                it('test', () => {
                  const a = vi.fn()
                  expect(1).toBe(1)
                })
              "
      `)

      expect(code.split('\n')[19]?.substring(10)).toBe('expect(1).toBe(1)')
      expect(source.split('\n')[6]?.substring(10)).toBe('expect(1).toBe(1)')
      expect(sourcemap.findEntry(19, 10)).toMatchObject({
        generatedLine: 19,
        generatedColumn: 10,
        originalLine: 6,
        originalColumn: 10,
        originalSource: '/some/file.ts',
      })
    })

    it('should resolve Lazy-prefixed component names', async () => {
      pluginContext.components = [{
        chunkName: 'SomeComponent',
        export: 'default',
        kebabName: 'some-component',
        pascalName: 'SomeComponent',
        prefetch: false,
        preload: false,
        shortPath: 'SomeComponent.vue',
        filePath: '/test/SomeComponent.vue',
      }]

      const pascalResult = await getResult(`
        import { mockComponent } from '@nuxt/test-utils/runtime'
        mockComponent('LazySomeComponent', () => import('./MockComponent.vue'))
      `)
      expect(pascalResult).toContain('vi.mock("/test/SomeComponent.vue",')

      const kebabResult = await getResult(`
        import { mockComponent } from '@nuxt/test-utils/runtime'
        mockComponent('lazy-some-component', () => import('./MockComponent.vue'))
      `)
      expect(kebabResult).toContain('vi.mock("/test/SomeComponent.vue",')
    })

    it('should prefer an exact component match over stripping the Lazy prefix', async () => {
      pluginContext.components = [
        {
          chunkName: 'Foo',
          export: 'default',
          kebabName: 'foo',
          pascalName: 'Foo',
          prefetch: false,
          preload: false,
          shortPath: 'Foo.vue',
          filePath: '/test/Foo.vue',
        },
        {
          chunkName: 'LazyFoo',
          export: 'default',
          kebabName: 'lazy-foo',
          pascalName: 'LazyFoo',
          prefetch: false,
          preload: false,
          shortPath: 'LazyFoo.vue',
          filePath: '/test/LazyFoo.vue',
        },
      ]

      const pascalResult = await getResult(`
        import { mockComponent } from '@nuxt/test-utils/runtime'
        mockComponent('LazyFoo', () => import('./MockComponent.vue'))
      `)
      expect(pascalResult).toContain('vi.mock("/test/LazyFoo.vue",')

      const kebabResult = await getResult(`
        import { mockComponent } from '@nuxt/test-utils/runtime'
        mockComponent('lazy-foo', () => import('./MockComponent.vue'))
      `)
      expect(kebabResult).toContain('vi.mock("/test/LazyFoo.vue",')
    })
  })
})
