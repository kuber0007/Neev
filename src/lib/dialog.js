// Use a ref callback so animated dialogs retain focus until their exit completes.
export function dialogFocus(element) {
  if (!element) return
  const previous = document.activeElement
  const items = () =>
    [
      ...element.querySelectorAll('input,select,textarea,button,a[href],video[controls],[tabindex="0"]'),
    ].filter((node) => !node.disabled && node.getClientRects().length)
  const focus = () => {
    if (
      [...document.querySelectorAll('[aria-modal=true]')].at(-1) === element &&
      !element.contains(document.activeElement)
    )
      (items()[0] || element).focus({ preventScroll: true })
  }
  const onKey = (event) => {
    if (event.key !== 'Tab') return
    const list = items()
    const first = list[0],
      last = list.at(-1)
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault()
      ;(event.shiftKey ? last : first)?.focus()
    }
  }
  focus()
  element.addEventListener('keydown', onKey)
  document.addEventListener('focusin', focus)
  return () => {
    document.removeEventListener('focusin', focus)
    element.removeEventListener('keydown', onKey)
    previous?.focus({ preventScroll: true })
  }
}
