import { registerEndpoint } from '@nuxt/test-utils/runtime'

registerEndpoint('/in-setup-file', () => ({ ok: true }))
