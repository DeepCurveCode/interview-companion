// Study status, checked items and personal notes live in the browser (localStorage),
// one record per interview. Export and import move them between the dev server
// and the single-file build, which do not share browser storage.
import { useCallback, useEffect, useState } from 'react'

const KEY = (id) => `interview-companion:${id}`
const EMPTY = { status: {}, checked: {}, notes: '', rounds: {}, sim: {} }

function read(id) {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY(id)) || '{}') }
  } catch {
    return { ...EMPTY }
  }
}

export function useStore(id) {
  const [state, setState] = useState(() => read(id))
  useEffect(() => setState(read(id)), [id])
  const update = useCallback(
    (patch) =>
      setState((prev) => {
        const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch }
        try {
          localStorage.setItem(KEY(id), JSON.stringify(next))
        } catch {
          /* storage unavailable: the page still works for this session */
        }
        return next
      }),
    [id],
  )
  return [state, update]
}
