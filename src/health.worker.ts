import { readApple } from './health'
import type { HealthFile, HealthResponse } from './health'
import { parseLabCsv } from './labcsv'
import { blank } from './model'

const send = (message: HealthResponse) => postMessage(message)
self.onmessage = async (event: MessageEvent<HealthFile>) => {
  const { kind, file, options, lab } = event.data
  try {
    if (kind === 'apple') {
      const header = new Uint8Array(await file.slice(0, 2).arrayBuffer())
      const zipped = header[0] === 0x50 && header[1] === 0x4b
      const preview = await readApple(file, zipped, options, (percent) => send({ percent }))
      send({ preview })
    } else {
      if (file.size > 8 * 1024 * 1024) throw new Error('Use a lab CSV up to 8 MB.')
      const bytes = new Uint8Array(await file.arrayBuffer())
      const encoding =
        bytes[0] === 0xff && bytes[1] === 0xfe
          ? 'utf-16le'
          : bytes[0] === 0xfe && bytes[1] === 0xff
            ? 'utf-16be'
            : 'utf-8'
      const text = new TextDecoder(encoding, { fatal: true }).decode(bytes)
      const { entries, skipped, issues } = parseLabCsv(text, lab)
      send({ preview: { log: { ...blank(), entries }, skipped, issues } })
    }
  } catch (e) {
    send({
      error: e instanceof Error ? e.message : 'Could not read this file. Check the format and try again.',
    })
  }
}
