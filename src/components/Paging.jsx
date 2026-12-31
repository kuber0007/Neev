import React, { useState } from 'react'
export function usePage(items, key) {
  const [cursor, move] = useState({ key, index: 0 })
  const count = Math.ceil(items.length / 24)
  const i = Math.max(0, Math.min(count - 1, cursor.key === key ? cursor.index : 0))
  return [
    items.slice(i * 24, i * 24 + 24),
    count > 1 ? (
      <nav className="pager" aria-label="Pages">
        <button disabled={!i} onClick={() => move({ key, index: i - 1 })}>
          Previous
        </button>
        {i + 1} / {count}
        <button disabled={i + 1 === count} onClick={() => move({ key, index: i + 1 })}>
          Next
        </button>
      </nav>
    ) : null,
  ]
}
