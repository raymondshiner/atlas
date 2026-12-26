import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api } from './library'

export function DeleteAccount({ handle }: { handle: string }) {
  const [confirming, setConfirming] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const expected = '@' + handle

  async function removeAccount() {
    if (pending || confirmation !== expected) return
    setPending(true)
    setError('')
    try {
      const result = await api('account/delete', { confirmation })
      if (!result.deleted) throw Error('Deletion could not be confirmed.')
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Deletion could not be confirmed.',
      )
      setPending(false)
      return
    }
    try {
      localStorage.setItem('atlas-deleted', '1')
      localStorage.removeItem('atlas-deleted')
      sessionStorage.setItem('atlas-confirm-deletion', '1')
    } catch {
      // The server has already revoked all sessions even if storage is blocked.
    }
    location.replace('/')
  }

  return (
    <section className="delete-account">
      <hr />
      {!confirming ? (
        <button className="plain pink" onClick={() => setConfirming(true)}>
          <Trash2 /> Delete account
        </button>
      ) : (
        <>
          <h3>Delete {expected} permanently?</h3>
          <p>
            This removes your Atlas profile, synced library, notes,
            subscriptions, friendships and requests. Your public profile and RSS
            feed disappear, and all devices lose access. Your handle becomes
            available again.
          </p>
          <p>
            You can’t undo this. Your Google account, guest libraries on your
            devices and copies saved by others are unaffected.
          </p>
          <label>
            Type <strong>{expected}</strong> to confirm
            <input
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={confirmation}
              disabled={pending}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
          {error && (
            <p className="pink" role="alert">
              {error}
            </p>
          )}
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button
              disabled={pending}
              onClick={() => {
                setConfirmation('')
                setError('')
                setConfirming(false)
              }}
            >
              Cancel
            </button>
            <button
              className="pink"
              disabled={pending || confirmation !== expected}
              onClick={removeAccount}
            >
              {pending ? 'Deleting…' : 'Permanently delete account'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
