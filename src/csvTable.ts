export type Row = { line: number; cells: string[] }

export function* rows(text: string, kind: 'lab' | 'scale'): Generator<Row> {
  if (text.length > 8 * 1024 * 1024) throw Error('Use a smaller ' + kind + ' file, up to 8 MB.')
  const input = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const first = input.split('\n', 1)[0]
  const explicit = /^sep=([,;\t])$/i.exec(first)
  const header = input.trimStart().split('\n', 1)[0]
  if (header.length > 65536)
    throw Error('The ' + kind + ' header is too long. Choose a CSV with column names in the first row.')
  const outsideQuotes = header.replace(/"[^"]*"/g, '')
  const sep =
    explicit?.[1] ||
    (outsideQuotes.includes('\t')
      ? '\t'
      : outsideQuotes.split(';').length > outsideQuotes.split(',').length
        ? ';'
        : ',')
  let line = explicit ? 2 : 1
  let value = '',
    cells: string[] = [],
    quoted = false,
    closed = false
  let start = line
  for (let i = explicit ? first.length + 1 : 0; i <= input.length; i++) {
    const c = input[i] ?? '\n'
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') {
          value += '"'
          i++
        } else {
          quoted = false
          closed = true
        }
      } else {
        if (c === '\n') line++
        value += c
      }
    } else if (c === sep || c === '\n') {
      cells.push(value.replace(/[\r\n\t]+/g, ' ').trim())
      if (cells.length > 256) throw Error('Expected at most 256 columns per ' + kind + ' row.')
      value = ''
      closed = false
      if (c === '\n') {
        if (cells.some(Boolean)) yield { line: start, cells }
        cells = []
        start = ++line
      }
    } else if (c === '"' && !value.trim() && !closed) {
      value = ''
      quoted = true
    } else if (c === '"' || (closed && c !== ' ')) {
      throw Error('Check the quotes on ' + kind + ' row ' + line + '.')
    } else value += c
    if (value.length > 65536)
      throw Error('A ' + kind + ' field is unusually long. Check the quotes on row ' + start + '.')
  }
  if (quoted) throw Error('Unclosed quote on ' + kind + ' row ' + start + '.')
}

// Preserve the collection day as printed, even when the instant falls on another UTC day.
export function collection(value: string) {
  const parts =
    /^(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})\/(\d{4}))(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(\.\d+)?)?\s*(AM|PM)?\s*(Z|[+-]\d\d:?\d\d)?)?$/i.exec(
      value,
    )
  if (!parts) throw Error('use a collection date in YYYY-MM-DD or M/D/YYYY format')
  const [, y, m, d, usM, usD, usY, h, min, sec, fraction, period, offset] = parts
  const date = [y || usY, (m || usM).padStart(2, '0'), (d || usD).padStart(2, '0')].join('-')
  const midnight = new Date(date + 'T00:00:00Z')
  if (!Number.isFinite(midnight.getTime()) || !midnight.toISOString().startsWith(date))
    throw Error('invalid collection date')
  if (!h) return { date }
  if ((period && (+h < 1 || +h > 12)) || +h > 23) throw Error('invalid collection hour')
  const hour = period ? (+h % 12) + (period.toUpperCase() === 'PM' ? 12 : 0) : +h
  const clock = String(hour).padStart(2, '0') + ':' + min + ':' + (sec || '00') + (fraction || '')
  const stamp = new Date(date + 'T' + clock + (offset || ''))
  if (!Number.isFinite(stamp.getTime()) || (!offset && stamp.getHours() !== hour))
    throw Error('invalid collection time')
  return { date, time: stamp.toISOString() }
}
