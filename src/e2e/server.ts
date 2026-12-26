import { distDir } from '#dirs'
import { x, xSync } from 'tinyexec'
import { getRandomPort, waitForPort } from 'get-port-please'
import { isWindows } from 'std-env'
import type { $Fetch, FetchOptions } from 'ofetch'
import { fetch as _fetch, createFetch } from 'ofetch'
import { resolve } from 'pathe'
import { joinURL } from 'ufo'
import { getContext, useTestContext } from './context.ts'
import { waitWithTimeout } from './utils.ts'
import { resolveNuxtCli, toSerializable } from '../utils.ts'
import type { TestContext } from './types.ts'

const globalFetch = globalThis.fetch || _fetch

/**
 * Per-context promise that resolves once the server subprocess's output has
 * been fully collected into `ctx.serverLogs`. Absent when log capture is off.
 */
const serverLogsCollected = new WeakMap<TestContext, Promise<void>>()

export interface StartServerOptions {
  env?: Record<string, unknown>
  /**
   * Overrides the consola log level for the server subprocess.
   * Defaults to `TestOptions.logLevel` (which itself defaults to `1`).
   */
  logLevel?: number
}

const MAX_START_ATTEMPTS = 5

export async function startServerForContext(ctx: TestContext, options: StartServerOptions = {}) {
  await stopServerForContext(ctx)
  if (ctx.disposed) {
    throw new Error('Test context has been torn down; refusing to start a server.')
  }

  const host = '127.0.0.1'
  const capture = ctx.options.captureServerLogs !== false
  const stdio = capture ? 'pipe' : 'inherit'
  const logLevel = String(options.logLevel ?? ctx.options.logLevel)
  let lastError: unknown

  // The picked port can be taken by another process before the child binds, so
  // retry a few times when the child reports the port was already in use.
  for (let attempt = 0; attempt < MAX_START_ATTEMPTS; attempt++) {
    const port = ctx.options.port || (await getRandomPort(host))
    ctx.serverLogs = []
    ctx.url = `http://${host}:${port}/`
    serverLogsCollected.delete(ctx)
    const startedAt = Date.now()
    if (ctx.options.dev) {
      const rootDir = resolve(ctx.nuxt?.options.rootDir ?? ctx.options.rootDir)
      ctx.serverProcess = x('node', [resolve(distDir, 'e2e/dev-server.mjs'), resolveNuxtCli(rootDir)], {
        throwOnError: true,
        nodeOptions: {
          cwd: rootDir,
          stdio,
          env: {
            ...process.env,
            _PORT: String(port), // Used by internal _dev command
            PORT: String(port),
            HOST: host,
            NODE_ENV: 'development',
            CONSOLA_LEVEL: logLevel,
            __NUXT_TEST_APP_CONTEXT__: undefined,
            ...ctx.options.env,
            ...options.env,
            __NUXT_TEST_DEV_ARGS__: JSON.stringify([...ctx.options.envName ? ['--envName', ctx.options.envName] : []]),
            __NUXT_TEST_DEV_OVERRIDES__: serializeDevOverrides(ctx.options.nuxtConfig),
          },
        },
      })
    }
    else {
      // The `nitro` property is augmented onto NuxtOptions/NuxtConfig by
      // `@nuxt/nitro-server`, which isn't a direct dependency.
      type WithNitroOutput = { nitro?: { output?: { dir?: string } } }
      const outputDir = ctx.nuxt
        ? (ctx.nuxt.options as WithNitroOutput).nitro!.output!.dir!
        : (ctx.options.nuxtConfig as WithNitroOutput).nitro!.output!.dir!
      ctx.serverProcess = x(
        'node',
        [resolve(outputDir, 'server/index.mjs')],
        {
          throwOnError: true,
          nodeOptions: {
            stdio,
            env: {
              ...process.env,
              PORT: String(port),
              HOST: host,
              NODE_ENV: 'test',
              CONSOLA_LEVEL: logLevel,
              __NUXT_TEST_APP_CONTEXT__: undefined,
              ...ctx.options.env,
              ...options.env,
            },
          },
        },
      )
    }

    if (capture) {
      serverLogsCollected.set(ctx, (async () => {
        for await (const line of ctx.serverProcess!) {
          ctx.serverLogs.push(line)
        }
      })().catch(() => {}))
    }

    // The context can be disposed while a caller was still building, in which
    // case the process we just spawned would be orphaned.
    if (ctx.disposed) {
      await stopServerForContext(ctx)
      throw new Error('Test context has been torn down; server was stopped again.')
    }

    try {
      await waitForServer({ host, port, startedAt }, ctx)
      return
    }
    catch (error) {
      lastError = error
      if (ctx.options.port || !isPortInUseError(error, ctx)) {
        throw error
      }
    }
  }

  throw lastError
}

export async function startServer(options: StartServerOptions = {}) {
  return startServerForContext(useTestContext(), options)
}

function serializeDevOverrides(nuxtConfig: TestContext['options']['nuxtConfig']) {
  const { value, omitted } = toSerializable(nuxtConfig)
  if (omitted.length) {
    console.warn(`[@nuxt/test-utils] These \`nuxtConfig\` values cannot be passed to the dev server and will be ignored: ${omitted.map(path => `\`${path}\``).join(', ')}`)
  }
  return JSON.stringify(value ?? {})
}

interface WaitForServerOptions {
  host: string
  port: number
  startedAt: number
}

const REPLAYED_LOG_LINES = 30

// `signalCode` is not part of tinyexec's `Result` surface, so read it off the
// underlying child: a process reaped by an external signal (OOM killer, CI
// runner) reports neither `killed` nor an `exitCode`.
function signalCode(proc: NonNullable<TestContext['serverProcess']>) {
  return proc.process?.signalCode ?? null
}

function hasExited(proc: TestContext['serverProcess']): boolean {
  return !!proc && (proc.killed || proc.exitCode != null || signalCode(proc) !== null)
}

async function flushServerLogs(ctx: TestContext) {
  const collected = serverLogsCollected.get(ctx)
  if (!collected) {
    return
  }
  await waitWithTimeout(collected, 1_000)
}

function earlyExitError(ctx: TestContext, elapsed: number) {
  const proc = ctx.serverProcess!
  const signal = signalCode(proc)
  const details = [
    // a signalled process has no exit code, and the signal is the whole explanation
    signal ? `signal: ${signal}` : `exit code: ${proc.exitCode ?? 'unknown'}`,
    `killed: ${proc.killed}`,
    `after ${elapsed}ms`,
    `mode: ${ctx.options.dev ? 'dev' : 'built'}`,
  ].join(', ')

  const message = `Server process exited before becoming ready (${details})`
  const output = ctx.serverLogs.slice(-REPLAYED_LOG_LINES).join('\n')

  if (output) {
    return new Error(`${message}\n--- last output from the server process ---\n${output}`)
  }
  if (!serverLogsCollected.has(ctx)) {
    return new Error(`${message}\n(no output captured: \`captureServerLogs\` is disabled)`)
  }
  return new Error(`${message}\n(the server process produced no output)`)
}

function isPortInUseError(error: unknown, ctx: TestContext): boolean {
  if (!(error instanceof Error)) {
    return false
  }
  return /EADDRINUSE|address already in use|is already in use/i.test(`${error.message}\n${ctx.serverLogs.join('\n')}`)
}

async function waitForServer({ host, port, startedAt }: WaitForServerOptions, ctx: TestContext) {
  const dev = ctx.options.dev
  const baseURL = ctx.nuxt?.options.app.baseURL ?? ctx.options.nuxtConfig?.app?.baseURL ?? '/'
  const deadline = Date.now() + ctx.options.serverStartTimeout

  // Brief opportunistic port wait; the fetch loop below owns the real readiness budget.
  await waitForPort(port, { retries: 8, host }).catch(() => {})

  let lastError: unknown
  let scannedLogs = 0
  while (Date.now() < deadline) {
    if (ctx.disposed) {
      throw new Error('Test context has been torn down while waiting for server.')
    }

    // `nuxi _dev` silently falls back to another port when the requested one is
    // taken, so follow it rather than polling a URL nothing is listening on.
    while (scannedLogs < ctx.serverLogs.length) {
      const match = /Port \d+ is in use, using port (\d+) instead/.exec(ctx.serverLogs[scannedLogs++]!)
      if (match) {
        ctx.url = `http://${host}:${match[1]}/`
      }
    }
    if (hasExited(ctx.serverProcess)) {
      await flushServerLogs(ctx)
      const error = earlyExitError(ctx, Date.now() - startedAt)
      await stopServerForContext(ctx)
      throw error
    }
    try {
      const res = await globalFetch(joinURL(ctx.url!, baseURL), { signal: AbortSignal.timeout(10_000) })
      // any response means the server is accepting connections.
      // the dev server (`nuxi _dev`) is the one exception: it answers with
      // 503 or a 200 HTML placeholder containing `__NUXT_LOADING__` while the
      // underlying dev server is still starting up.
      if (dev && res.status === 503) {
        lastError = new Error(`Server responded with ${res.status} ${res.statusText}`)
      }
      else if (dev && (await res.text()).includes('__NUXT_LOADING__')) {
        lastError = new Error('Dev server is still starting up')
      }
      else {
        return
      }
    }
    catch (e) {
      lastError = e
    }
    await new Promise(resolve => setTimeout(resolve, 100))
  }

  // a fetch can hang for 10s, so the process may have died since the last check
  let error: Error
  if (hasExited(ctx.serverProcess)) {
    await flushServerLogs(ctx)
    error = earlyExitError(ctx, Date.now() - startedAt)
  }
  else {
    await flushServerLogs(ctx)
    const output = ctx.serverLogs.slice(-REPLAYED_LOG_LINES).join('\n')
    error = new Error(
      `Timeout (${ctx.options.serverStartTimeout}ms) waiting for ${dev ? 'dev' : 'built'} server to become ready at ${ctx.url}`
      + (output ? `\n--- last output from the server process ---\n${output}` : ''),
      { cause: lastError },
    )
  }

  await stopServerForContext(ctx)
  throw error
}

/**
 * On Windows there are no process groups, so `taskkill /T /F` is used to
 * terminate the server process together with its descendants.
 */
function killProcessTree(pid: number) {
  try {
    xSync('taskkill', ['/pid', String(pid), '/T', '/F'], {
      throwOnError: false,
      nodeOptions: { stdio: 'ignore' },
    })
  }
  catch {
    // taskkill exits non-zero when the process is already gone
  }
}

export async function stopServerForContext(ctx: TestContext) {
  const proc = ctx.serverProcess
  if (!proc) {
    return
  }
  ctx.serverProcess = undefined

  // tinyexec resolves the process when it exits; swallow non-zero exits since
  // we're killing it on purpose.
  const exited = Promise.resolve(proc).then(() => {}, () => {})

  const pid = proc.pid
  if (isWindows && pid !== undefined) {
    killProcessTree(pid)
    await waitWithTimeout(exited, 5_000)
    return
  }

  proc.kill()
  // Wait for the child to actually exit, escalating to SIGKILL if it lingers.
  // Without this, callers can race a still-running server and leave orphan
  // processes holding the port.
  await waitWithTimeout(exited, 5_000)
  if (proc.exitCode == null) {
    proc.kill('SIGKILL')
    await waitWithTimeout(exited, 5_000)
  }
}

export async function stopServer() {
  return stopServerForContext(useTestContext())
}

/**
 * Returns the lines captured from the server subprocess's stdout/stderr since
 * the last `startServer()` call (or `clearServerLogs()`).
 * Only populated when `captureServerLogs` is `true` (the default).
 */
export function getServerLogs(): string[] {
  return useTestContext().serverLogs
}

/**
 * Clears the captured server log lines. Useful between requests when you want
 * to assert only on the logs produced by a specific operation.
 */
export function clearServerLogs(): void {
  useTestContext().serverLogs = []
}

export function fetchForContext(ctx: Pick<TestContext, 'url'>, path: string, options?: RequestInit) {
  return globalFetch(urlForContext(ctx, path), options)
}

export function fetch(path: string, options?: RequestInit) {
  return fetchForContext(getContext(), path, options)
}

const _$fetch = createFetch({ fetch: globalFetch })

type $FetchInstance = '$fetch' extends keyof typeof globalThis ? typeof globalThis.$fetch : $Fetch
type $FetchFn = $FetchInstance & Record<keyof $FetchInstance, never>

export function createFetchForContext(ctx: Pick<TestContext, 'url'>): typeof $fetch {
  return ((path: string, options?: FetchOptions) => _$fetch(urlForContext(ctx, path), options)) as typeof $fetch
}

export const $fetch = function $fetch(path: string, options?: FetchOptions) {
  return _$fetch(url(path), options)
} as $FetchFn

export function urlForContext(ctx: Pick<TestContext, 'url'>, path: string) {
  if (!ctx.url) {
    throw new Error('url is not available (is server option enabled?)')
  }
  if (path.startsWith(ctx.url)) {
    return path
  }
  return joinURL(ctx.url, path)
}

export function url(path: string) {
  return urlForContext(getContext(), path)
}
