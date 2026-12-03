// @vitest-environment happy-dom
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import Summit from './Summit.jsx'
import { useStore } from '../store/useStore.js'

vi.mock('../store/useUI.js', () => ({
  useUI: (sel) => sel({ toast: vi.fn(), confirm: vi.fn(), prompt: vi.fn() }),
}))

let host, root
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  useStore.setState({
    S: {
      unit: 'kg',
      weekStart: 1,
      workouts: [
        { id: 'w1', d: '2026-12-01', entries: [{ id: '0025', sets: [{ w: 100, r: 10, done: true }] }] },
      ],
      stepLog: { '2026-12-01': { steps: 10000 } },
      mealLog: {},
      dayForm: {},
      summit: { gear: [], claimedQuests: [] },
    },
  })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('Summit Expedition view', () => {
  it('renders Summit Expedition, Trail camps, Gear Shop, and Weekly Quests tabs', () => {
    act(() => {
      root.render(
        <MemoryRouter>
          <Summit />
        </MemoryRouter>
      )
    })

    expect(host.textContent).toContain('Summit Expedition')
    expect(host.textContent).toContain('Basecamp Valley')

    const gearBtn = Array.from(host.querySelectorAll('button')).find(b => b.textContent.includes('Gear Shop'))
    expect(gearBtn).toBeTruthy()
    act(() => { gearBtn.click() })
    expect(host.textContent).toContain('Carbon Trekking Poles')

    const questsBtn = Array.from(host.querySelectorAll('button')).find(b => b.textContent.includes('Quests'))
    expect(questsBtn).toBeTruthy()
    act(() => { questsBtn.click() })
    expect(host.textContent).toContain('Weekly')
  })
})
