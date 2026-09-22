const CHAR_W = 7
const PAD = 6
const H = 20

function colorFor(score: number): string {
  if (score < 15) return '#44cc11' // brightgreen
  if (score < 30) return '#97ca00' // green
  if (score < 45) return '#a4a61d' // yellowgreen… shields 'yellowgreen'
  if (score < 60) return '#dfb317' // yellow
  if (score < 75) return '#fe7d37' // orange
  return '#e05d44' // red
}

function textWidth(s: string): number {
  return s.length * CHAR_W + PAD * 2
}

/** Static shields-style badge as an SVG string. */
export function badgeSvg(score: number, grade: string, label = 'vibe-debt'): string {
  const message = `${score}/100 · ${grade}`
  const w1 = textWidth(label)
  const w2 = textWidth(message)
  const total = w1 + w2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${H}" role="img" aria-label="${label}: ${message}">
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r"><rect width="${total}" height="${H}" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${w1}" height="${H}" fill="#555"/>
    <rect x="${w1}" width="${w2}" height="${H}" fill="${colorFor(score)}"/>
    <rect width="${total}" height="${H}" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
    <text x="${w1 / 2}" y="14" fill="#010101" fill-opacity=".3">${label}</text>
    <text x="${w1 / 2}" y="13">${label}</text>
    <text x="${w1 + w2 / 2}" y="14" fill="#010101" fill-opacity=".3">${message}</text>
    <text x="${w1 + w2 / 2}" y="13">${message}</text>
  </g>
</svg>
`
}

export function badgeMarkdown(relBadgePath: string, repoUrl: string, score: number, grade: string): string {
  return `[![vibe-debt: ${score}/100 · ${grade}](${repoUrl}/blob/HEAD/${relBadgePath})](${repoUrl})`
}
