export type RouterModel = {
  id: string
  name: string
  vision: boolean
  // Listed USD per million tokens. Image charges and other fees can vary.
  inputPrice?: number
  outputPrice?: number
  maxOutput?: number
}

const endpoint = 'https://openrouter.ai/api/v1/models/user'
const maxBytes = 12 * 1024 * 1024
const maxRows = 5000
export const containsApiKey = (value: string) => /sk-or-[a-zA-Z0-9_-]{8,}/.test(value)
export const validApiKey = (value: string) => /^sk-or-[a-zA-Z0-9_-]{8,256}$/.test(value)

// Accept explicit chat models, including catalog variants. Exclude routers,
// batch pricing and routing directives such as :online (web search).
export function validModelId(value: string) {
  return (
    typeof value === 'string' &&
    value.length <= 128 &&
    !/^openrouter\/|sk-or-|\.\./i.test(value) &&
    /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*(?::(?:free|thinking|extended))?$/i.test(value)
  )
}

function perMillion(price: unknown) {
  if (typeof price === 'string' && !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(price)) return
  if (typeof price !== 'string' && typeof price !== 'number') return
  const value = Number(price) * 1_000_000
  if (Number.isFinite(value) && value >= 0) return value
}

function label(name: unknown, id: string) {
  if (typeof name !== 'string' || name.length > 96 || /sk-or-|[\p{Cc}\p{Cf}<>]/iu.test(name)) return id
  return name.trim() || id
}

function parseModels(data: unknown) {
  if (!Array.isArray(data) || data.length > maxRows) throw Error('Invalid catalog')
  const choices = new Map<string, { model: RouterModel; cost: number; context: number }>()
  for (const row of data) {
    const id = row?.id
    if (!validModelId(id) || choices.has(id.toLowerCase())) continue
    const inputs = row.architecture?.input_modalities
    const outputs = row.architecture?.output_modalities
    if (
      !Array.isArray(inputs) ||
      !inputs.includes('text') ||
      !Array.isArray(outputs) ||
      !outputs.includes('text')
    )
      continue
    if (Array.isArray(row.endpoints) && !row.endpoints.includes('/api/v1/chat/completions')) continue
    const model: RouterModel = { id, name: label(row.name, id), vision: inputs.includes('image') }
    const input = perMillion(row.pricing?.prompt)
    const output = perMillion(row.pricing?.completion)
    if (input != null) model.inputPrice = input
    if (output != null) model.outputPrice = output
    const cost = input != null && output != null ? input + output : Infinity
    const context = Number.isFinite(row.context_length) ? row.context_length : 0
    // Leave room for the prompt and input in smaller context windows.
    const limit = row.top_provider?.max_completion_tokens
    const maxOutput = Math.min(
      Number.isSafeInteger(limit) && limit > 0 ? limit : Infinity,
      context > 1 ? Math.floor(context / 2) : Infinity,
    )
    if (maxOutput < 16_384) model.maxOutput = maxOutput
    choices.set(id.toLowerCase(), { model, cost, context })
  }
  // Meal photos and screenshots are common. Within each group compare equal
  // counts of input and output tokens. A missing price never means free.
  return [...choices.values()]
    .sort(
      (a, b) =>
        Number(b.model.vision) - Number(a.model.vision) ||
        a.cost - b.cost ||
        b.context - a.context ||
        a.model.id.localeCompare(b.model.id),
    )
    .map((choice) => choice.model)
}

async function readModels(response: Response, signal: AbortSignal) {
  const stream = response.body?.getReader()
  if (!stream) throw Error('Missing catalog')
  const decoder = new TextDecoder()
  let size = 0,
    text = ''
  try {
    while (!signal.aborted) {
      const { done, value } = await stream.read()
      if (done) {
        const result = JSON.parse(text + decoder.decode())
        if (result.error) throw Error('Invalid catalog')
        return parseModels(result.data)
      }
      size += value.byteLength
      if (size > maxBytes) break
      text += decoder.decode(value, { stream: true })
    }
    void stream.cancel().catch(() => {})
    throw Error('Incomplete catalog')
  } finally {
    stream.releaseLock()
  }
}

const cancelled = () => new DOMException('Model lookup cancelled.', 'AbortError')

// Omitting both limit and offset requests the complete filtered catalog.
// Never retry with the public list or expose server errors or abort reasons.
export async function discoverModels({
  key,
  signal,
}: {
  key: string
  signal: AbortSignal
}): Promise<RouterModel[]> {
  if (signal.aborted) throw cancelled()
  const token = key.trim()
  if (!validApiKey(token)) throw Error('Enter a valid OpenRouter key.')
  let response: Response, models: RouterModel[] | undefined
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      signal,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { Authorization: 'Bearer ' + token },
    })
    if (response.ok && !response.redirected && !signal.aborted) models = await readModels(response, signal)
  } catch {
    if (signal.aborted) throw cancelled()
    throw Error('Could not read the OpenRouter model list. Check your connection and try again.')
  }
  if (signal.aborted) throw cancelled()
  if (response.status === 401) throw Error('OpenRouter rejected this key. Check the key and try again.')
  if (response.status === 403)
    throw Error('OpenRouter denied access to the model list. Check your key permissions.')
  if (response.status === 429) throw Error('OpenRouter is rate limiting requests. Try again later.')
  if (!models) throw Error('OpenRouter could not list your models. Try again later.')
  if (!models.length) throw Error('No compatible chat models found. Check your OpenRouter preferences.')
  return models
}
