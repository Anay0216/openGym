// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import GymTycoon from './GymTycoon.jsx'
import Summit from './Summit.jsx'
import { DEF, useStore } from '../store/useStore.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const clone = value => JSON.parse(JSON.stringify(value))

let root, container
afterEach(() => {
  if (root) act(() => root.unmount())
  container?.remove()
  root = container = null
})

describe('Dream Gym Tycoon & Summit views', () => {
  it('mounts GymTycoon and Summit cleanly without throwing', () => {
    const S = clone(DEF)
    useStore.setState({ S, user: null })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    act(() => root.render(<MemoryRouter><GymTycoon /></MemoryRouter>))
    expect(container.querySelector('.gym-shell')).toBeTruthy()

    act(() => root.render(<MemoryRouter><Summit /></MemoryRouter>))
    expect(container.querySelector('.summit-page')).toBeTruthy()
  })
})
