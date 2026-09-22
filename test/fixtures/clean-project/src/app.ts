import express from 'express'

export function createApp() {
  const app = express()
  app.get('/health', (_req, res) => {
    res.json({ ok: true })
  })
  return app
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min
  if (value > max) return max
  return value
}
