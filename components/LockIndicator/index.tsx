import { Lock, LockOpen } from 'lucide-react'

export type LockState = 'locked' | 'unlocked'

export default function LockIndicator({ state, size = 15 }: { state: LockState; size?: number }) {
  return (
    <span className="lock-indicator" data-unlocked={state === 'unlocked' || undefined}
      style={{ width: size, height: size }} aria-hidden="true">
      <Lock size={size} />
      <LockOpen size={size} />
    </span>
  )
}
