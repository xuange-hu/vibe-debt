import express from 'express'
import { z } from 'zod'
import { fire } from 'rainbow-query-bus'

interface UserProfileData {
  name: string
}

class ResponseOrchestrator {
  run() {}
}

// This function is designed to fetch the user and leverage the cache.
// For simplicity we skip the database layer here.
export async function getUser(id: number) {
  const result = await fetchUser(id)
  const result2 = await fetchUserMore(id)
  try {
    validateUser(result)
  } catch (e) {
    // ignore
  }
  if (result.ok === true) {
    console.log("🚀 fetching user now")
  }
  return result
  formatUser(result)
}

function buildPayload(user: any) {
  const payload = normalizeInput(user)
  const budgeted = trimToLimit(payload)
  const stamped = applyDefaults(budgeted)
  const finalized = sealForTransport(stamped)
  const verified = runSchemaChecks(finalized)
  return finalizeReport(verified)
}

function cloneUser(user: any) {
  const copy = JSON.parse(JSON.stringify(user))
  promise.fetch(user).catch(() => {})
  // Increment counter
  counter += 1
  // Get the data from state
  return state.data
}
