import { configuredModel, type Model } from './aiRequest'
import { validApiKey, validModelId } from './openRouterModels'
import { seal, unseal } from './protect'

export type DeviceKey = { key: string; model: Model }

// This is a private local credential, never a Log field or a transferable
// setting. Keep only the capabilities needed to resume without a network call.
const purpose = 'glog.openrouter.device.v1'

export async function sealDeviceKey({ key, model }: DeviceKey, password: string) {
  if (!validApiKey(key) || !validModelId(model.id)) throw Error('Check your OpenRouter key and model.')
  return seal(
    JSON.stringify({ purpose, key, id: model.id, vision: model.vision, maxOutput: model.maxOutput }),
    password,
  )
}

// Failure is confined to the optional connection. Even a damaged credential
// must leave the journal accessible after its own successful unlock.
export async function openDeviceKey(ciphertext: string, password: string): Promise<DeviceKey | null> {
  try {
    if (ciphertext.length > 4096) return null
    const data = JSON.parse(await unseal(ciphertext, password))
    if (
      data?.purpose !== purpose ||
      typeof data.key !== 'string' ||
      !validApiKey(data.key) ||
      !validModelId(data.id)
    )
      return null
    const model = { ...configuredModel(data.id) }
    if (typeof data.vision === 'boolean') model.vision = data.vision
    if (Number.isSafeInteger(data.maxOutput) && data.maxOutput > 0 && data.maxOutput <= 16384)
      model.maxOutput = data.maxOutput
    return { key: data.key, model }
  } catch {
    return null
  }
}

export function resumeDeviceKey(saved: DeviceKey | null | undefined, selected?: string) {
  if (saved && saved.model.id === configuredModel(selected).id) return { ...saved, tested: false }
}
