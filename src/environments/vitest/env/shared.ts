import { runInContext } from 'node:vm'

/**
 * Node.js globals to use even if the window has its own, same as in the other pools.
 */
const NODE_GLOBALS = [
  'AbortController',
  'AbortSignal',
  'MessagePort',
  'Response',
  'TextDecoder',
  'TextEncoder',
  'TransformStream',
  'WritableStream',
  'crypto',
  'fetch',
  'performance',
]

/**
 * In the `vmThreads` and `vmForks` pools the window is the global object of test files,
 * so Node.js globals have to be added to it.
 */
export function populateNodeGlobals(window: object) {
  const existing = new Set<string>(runInContext('Object.getOwnPropertyNames(globalThis)', window))
  const missing = Object.getOwnPropertyNames(globalThis).filter(name => !existing.has(name))

  for (const name of [...NODE_GLOBALS, ...missing]) {
    Object.defineProperty(window, name, {
      value: Reflect.get(globalThis, name),
      configurable: true,
      enumerable: true,
      writable: true,
    })
  }
}

export function createCompatRequest(
  {
    window,
    toBlobBytes,
  }: {
    window: typeof globalThis
    toBlobBytes: (blob: Blob | File) => Uint8Array<ArrayBuffer>
  },
) {
  const {
    Blob: NodeBlob,
    File: NodeFile,
    FormData: NodeFormData,
    Request: NativeRequest,
  } = globalThis

  const toNodeBlobLike = (blob: Blob | File) => {
    const bytes = toBlobBytes(blob)
    if (blob instanceof window.File) {
      const { name: filename, type, lastModified } = blob
      return new NodeFile([bytes], filename, { type, lastModified })
    }
    return new NodeBlob([bytes], { type: blob.type })
  }

  const toNodePayload = (init?: RequestInit) => {
    if (init?.body) {
      if (init.body instanceof window.FormData) {
        const form = new NodeFormData()
        init.body.forEach((val, key) => {
          form.append(key, val instanceof window.Blob ? toNodeBlobLike(val) : val)
        })
        return { ...init, body: form }
      }
      else if (init.body instanceof window.Blob) {
        return { ...init, body: toNodeBlobLike(init.body) }
      }
    }
    return init
  }

  return class Request extends NativeRequest {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      if (typeof input === 'string') {
        super(new URL(input, window.location.href), toNodePayload(init))
      }
      else {
        super(input, toNodePayload(init))
      }
    }

    override clone() {
      const Constructor = this.constructor as typeof Request
      return new Constructor(super.clone())
    }

    static override [Symbol.hasInstance](value: unknown): boolean {
      return value instanceof NativeRequest
    }
  }
}
