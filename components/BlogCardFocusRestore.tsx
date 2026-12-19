'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

const MARKER = '[data-blog-card-link]'
const MAX_ATTEMPTS = 60

function normalizePath(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

function hrefPathname(href: string | null): string | null {
  if (!href) return null
  try {
    return normalizePath(new URL(href, window.location.href).pathname)
  } catch {
    return null
  }
}

/**
 * Restores keyboard focus to the home blog card that was keyboard-activated
 * when the browser returns to home from that article. Mounted once in the
 * persistent SiteFrame so the listener survives article mounts. Records only
 * same-tab, unmodified keyboard activation (click detail 0); pointer, touch,
 * modifier and new-tab activations are never recorded, and no scroll,
 * tabIndex, history or storage is touched.
 */
export default function BlogCardFocusRestore() {
  const pathname = usePathname()
  const pendingRef = useRef<{ source: string; dest: string } | null>(null)
  const framesRef = useRef<number[]>([])
  const lastPathRef = useRef<string>('')
  const historyReturnRef = useRef(false)

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.detail !== 0 ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        event.defaultPrevented
      ) {
        return
      }
      const target =
        event.target instanceof Element ? event.target.closest(MARKER) : null
      if (!(target instanceof HTMLAnchorElement)) return
      if (target.hasAttribute('target') || target.hasAttribute('download')) return
      const dest = hrefPathname(target.getAttribute('href'))
      if (!dest || !dest.startsWith('/blog/')) return
      pendingRef.current = {
        source: normalizePath(window.location.pathname),
        dest,
      }
    }
    // Capture phase: Next Link calls preventDefault in its React handler,
    // so a bubble-phase listener would always see defaultPrevented.
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  // Observe history traversal before the pathname effect runs. Restoration
  // is allowed only for a real popstate return from the recorded destination
  // to the recorded source; ordinary Home navigation sets no such flag.
  useEffect(() => {
    const onPopState = () => {
      const pending = pendingRef.current
      if (!pending) return
      const current = normalizePath(window.location.pathname)
      if (current === pending.source && normalizePath(lastPathRef.current) === pending.dest) {
        historyReturnRef.current = true
      } else if (current !== pending.source && current !== pending.dest) {
        pendingRef.current = null // unrelated history entry: drop stale pending
      }
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    lastPathRef.current = pathname
    const pending = pendingRef.current
    if (!pending) return
    const current = normalizePath(pathname)
    if (current === pending.dest) return // forward navigation: keep pending
    if (current !== pending.source) {
      pendingRef.current = null // unrelated navigation: drop stale pending
      return
    }
    if (!historyReturnRef.current) {
      // Ordinary (non-history) return to home: clear stale pending, no focus.
      pendingRef.current = null
      return
    }
    let cancelled = false
    let attempts = 0
    const tryRestore = () => {
      if (cancelled) return
      const match = Array.from(document.querySelectorAll<HTMLAnchorElement>(MARKER)).find(
        (el) => {
          if (hrefPathname(el.getAttribute('href')) !== pending.dest) return false
          const rect = el.getBoundingClientRect()
          return el.offsetParent !== null && rect.width > 0 && rect.height > 0
        }
      )
      if (match) {
        // Only claim focus that is still unclaimed; never override input/focus.
        if (document.activeElement === document.body) {
          match.focus({ preventScroll: true })
        }
        historyReturnRef.current = false
        pendingRef.current = null
        return
      }
      if (++attempts >= MAX_ATTEMPTS) {
        historyReturnRef.current = false
        pendingRef.current = null
        return
      }
      framesRef.current.push(requestAnimationFrame(tryRestore))
    }
    framesRef.current.push(requestAnimationFrame(tryRestore))
    return () => {
      cancelled = true
      framesRef.current.forEach((id) => cancelAnimationFrame(id))
      framesRef.current = []
    }
  }, [pathname])

  return null
}
