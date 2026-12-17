// The GitHub guide doubles as offline help. Each section has a short lead
// followed by numbered steps. Keep links and emphasis as plain text here.
export type Topic = [title: string, answer: string | string[], keywords: string, link?: [string, string]]

export function quickStartTopics(document: string): Topic[] {
  return document
    .split(/^## /m)
    .slice(1)
    .map((section) => {
      const [title, ...body] = section.trim().split(/\r?\n/)
      const answer = body
        .join('\n')
        .trim()
        .split(/^\d+\. /m)
        .map((part) => part.trim())
      return [title.trim(), answer, 'Chrome iPhone Mac PC quick start']
    })
}
