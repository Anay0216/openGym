// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import Island from './Island.jsx'
import { DEF, useStore } from '../store/useStore.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const clone = value => JSON.parse(JSON.stringify(value))

let root, container
afterEach(() => {
  if (root) act(() => root.unmount())
  container?.remove()
  root = container = null
})

describe('Island view', () => {
  it('mounts cleanly without throwing into ErrorBoundary', () => {
    const S = clone(DEF)
    useStore.setState({ S, user: null })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    act(() => root.render(<MemoryRouter><Island /></MemoryRouter>))
    expect(container.querySelector('.island-shell')).toBeTruthy()
    expect(container.querySelector('.island-canvas')).toBeTruthy()
  })
})
