import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { discoverModels, validModelId } from '../src/openRouterModels'

const key = ['sk', 'or', 'v1', 'mock-catalog-key'].join('-')
const options = { key, signal: new AbortController().signal }
const basic = { input_modalities: ['text'], output_modalities: ['text'] }
const photo = { ...basic, input_modalities: ['text', 'image'] }
const example = {
  id: 'vendor/flash-3.5',
  name: 'Vendor: Flash 3.5',
  architecture: photo,
  context_length: 32768,
  endpoints: ['/api/v1/chat/completions', '/api/v1/messages'],
  pricing: { prompt: '0.0000005', completion: '0.000002' },
}

function mock(t: TestContext, reply: () => Response) {
  const calls: { url: RequestInfo | URL; init: RequestInit }[] = []
  t.mock.method(globalThis, 'fetch', async (url: RequestInfo | URL, init: RequestInit) => {
    calls.push({ url, init })
    return reply()
  })
  return calls
}

test('lists user models with one authenticated GET, without sending any journal data', async (t) => {
  const calls = mock(t, () => Response.json({ data: [example], total_count: 1, links: {} }))
  const input = { ...options, key: ' ' + key + ' ', text: 'personal details', image: 'private data' }
  const result = await discoverModels(input)
  assert.deepEqual(result, [
    { id: example.id, name: example.name, vision: true, inputPrice: 0.5, outputPrice: 2 },
  ])
  assert.deepEqual(calls, [
    {
      url: 'https://openrouter.ai/api/v1/models/user',
      init: {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + key },
        signal: input.signal,
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      },
    },
  ])
})

test('suggests a low-cost photo model and keeps other compatible choices including text-only models', async (t) => {
  const free = { prompt: '0', completion: 0 }
  const data = [
    { ...example, id: 'tiny/chat:free', architecture: basic, pricing: free },
    { ...example, id: 'alternate/unknown', pricing: { prompt: '0', completion: '' } },
    { ...example, id: 'another/expensive', pricing: { prompt: '1e-6', completion: '8e-6' } },
    { ...example, id: 'third/compact', context_length: 4096 },
    example,
    { ...example, name: 'Duplicate', architecture: basic },
  ]
  mock(t, () => Response.json({ data }))
  const result = await discoverModels(options)
  assert.deepEqual(
    result.map((m) => m.id),
    [example.id, 'third/compact', 'another/expensive', 'alternate/unknown', 'tiny/chat:free'],
  )
  assert.equal(result[0].name, example.name)
  assert.equal(result[1].maxOutput, 2048)
  assert.equal(result[3].outputPrice, undefined)
  assert.equal(result[4].vision, false)
  data.push({ ...example, id: 'alternate/special:free', pricing: free })
  assert.equal((await discoverModels(options))[0].id, 'alternate/special:free')
})

test('text-only lists still work and incompatible modalities, routers and credential strings are excluded', async (t) => {
  const data = [
    null,
    { id: 'broken/no-architecture' },
    { ...example, endpoints: ['/api/v1/embeddings'] },
    { ...example, architecture: { ...photo, output_modalities: ['image'] } },
    { ...example, architecture: { ...photo, input_modalities: ['image'] } },
    { ...example, id: 'openrouter/auto' },
    { ...example, id: 'vendor/' + key },
    {
      ...example,
      id: 'vendor/only',
      name: key,
      architecture: basic,
      pricing: { prompt: -1, completion: null },
    },
  ]
  mock(t, () => Response.json({ data }))
  assert.deepEqual(await discoverModels(options), [{ id: 'vendor/only', name: 'vendor/only', vision: false }])
})

test('only explicit model IDs or catalog variants can be used as chat destinations', () => {
  for (const id of [
    'openai/gpt-5-mini',
    'meta-llama/llama-3.3-70b-instruct:free',
    'qwen/qwen3.5',
    'z-ai/GLM_5:thinking',
  ])
    assert.ok(validModelId(id), id)
  for (const id of [
    'openrouter/auto',
    'OpenRouter/free',
    'openrouter/auto-beta',
    '@preset/alias',
    'model',
    key + '/model',
    'vendor/model-' + key,
    'vendor/chat:online',
    'vendor/chat:free:online',
    'vendor/chat:batch',
    'vendor/chat:nitro',
    'vendor/chat:unknown',
    'vendor/.hidden',
    'vendor/chat#x',
    'https://example.dev/abc',
    'vendor/chat?q',
    'vendor/chat%23',
    'vendor/chat\u0000',
    'vendor/chat\n',
    'vendor/../chat',
    'vendor/' + 'a'.repeat(122),
  ])
    assert.equal(validModelId(id), false, id)
})

test('invalid keys and cancellation cannot leak a secret, make retries or return stale models', async (t) => {
  const during = new AbortController()
  const calls = mock(t, () => {
    during.abort(Error(key))
    return Response.json({ data: [example] })
  })
  for (const invalid of ['', 'bad-key', key + '\r\nBad: request'])
    await assert.rejects(discoverModels({ ...options, key: invalid }), /valid OpenRouter key/)
  assert.equal(calls.length, 0)
  for (let i = 0; i < 2; i++)
    await assert.rejects(discoverModels({ ...options, signal: during.signal }), (error) => {
      assert.ok(error instanceof DOMException && error.name === 'AbortError')
      return !error.message.includes(key)
    })
  assert.equal(calls.length, 1)
})

test('catalog failures leave the user in control and never expose response text or raw errors', async (t) => {
  let respond: () => Response
  const calls = mock(t, () => respond())
  const cases: [() => Response, RegExp][] = [
    [
      () => {
        throw Error(key)
      },
      /connection/,
    ],
    [() => new Response(key, { status: 401 }), /rejected/],
    [() => new Response(key, { status: 403 }), /permissions/],
    [() => new Response(key, { status: 429 }), /rate limiting/],
    [() => new Response(key, { status: 503 }), /later/],
    [() => new Response(key), /read/],
    [() => Response.json({ error: { message: key }, data: [example] }), /read/],
    [() => Response.json({ data: Array(5001).fill(1) }), /read/],
    [() => Response.json({ data: [example], padding: key + 'x'.repeat(12 * 1024 * 1024) }), /read/],
    [() => Response.json({ data: [] }), /No compatible/],
  ]
  for (const [fail, hint] of cases) {
    respond = fail
    await assert.rejects(discoverModels(options), (error) => {
      assert.ok(error instanceof Error)
      assert.match(error.message, hint)
      assert.ok(!error.message.includes(key))
      return true
    })
  }
  assert.equal(calls.length, cases.length)
})
