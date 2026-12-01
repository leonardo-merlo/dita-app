export const TAKE_OVER_REQUEST = { transcriptorTakeOver: true }

export interface InstanceLockDeps {
  requestLock: () => boolean
  sleep: (ms: number) => Promise<void>
}

export const TAKE_OVER_ATTEMPTS = 50
export const TAKE_OVER_DELAY_MS = 200

export async function acquireInstanceLock(takeOver: boolean, deps: InstanceLockDeps): Promise<boolean> {
  if (deps.requestLock()) return true
  if (!takeOver) return false
  for (let attempt = 0; attempt < TAKE_OVER_ATTEMPTS; attempt++) {
    await deps.sleep(TAKE_OVER_DELAY_MS)
    if (deps.requestLock()) return true
  }
  return false
}

export function isTakeOverRequest(additionalData: unknown): boolean {
  return (
    typeof additionalData === 'object' &&
    additionalData !== null &&
    (additionalData as Record<string, unknown>)['transcriptorTakeOver'] === true
  )
}
