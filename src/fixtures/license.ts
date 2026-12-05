// Shared by the license specs (E2E-LIC-*).
import type { ApiClient } from '../api/client.js'

/**
 * The no-plan message of the Subscription page: "{n}-day" is the trial length the public plan list reports
 * (`trialDays`), read right before the page opens.
 */
export async function noPlanMessage(api: ApiClient): Promise<string> {
  const { trialDays } = await api.listPlans()
  if (!trialDays || trialDays <= 0) throw new Error('GET /plans reports no trial length: the stack has no trial plan')
  return `You have no plan yet. Create your first garage to start a ${trialDays}-day free trial.`
}
