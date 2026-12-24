import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import * as esbuild from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.resolve(__dirname, '..', 'src')
const tmpRoot = fs.mkdtempSync(path.join(__dirname, '.tmp-p7-ui-'))

if (!globalThis.localStorage) {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  }
}

test.after(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true })
})

async function bundleAndImport(entryFile, authMockSource) {
  const mockAuthFile = path.join(tmpRoot, `AuthContext-${Math.random().toString(36).slice(2)}.jsx`)
  fs.writeFileSync(mockAuthFile, authMockSource)
  const outFile = path.join(tmpRoot, `${path.basename(entryFile, '.jsx')}-${Math.random().toString(36).slice(2)}.mjs`)

  await esbuild.build({
    entryPoints: [entryFile],
    outfile: outFile,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    loader: { '.png': 'dataurl' },
    define: { 'import.meta.env': '{}' },
    external: ['react', 'react-dom', 'react-router-dom'],
    plugins: [
      {
        name: 'mock-auth-context',
        setup(build) {
          build.onResolve({ filter: /context\/AuthContext\.jsx$/ }, () => ({ path: mockAuthFile }))
        }
      }
    ]
  })
  return import(pathToFileURL(outFile).href)
}

const seekerRealAuth = `
import React from 'react'
export function useAuth() {
  return {
    currentUser: { uid: 'u-1', email: 'priya.nair@example.com', displayName: 'Priya Nair', emailVerified: true },
    userProfile: { uid: 'u-1', name: 'Priya Nair', email: 'priya.nair@example.com', role: 'user', status: 'approved' },
    role: 'user', status: 'approved', isSuperAdmin: false, isAdmin: false, isRecruiter: false,
    logout: async () => {}, resendVerificationEmail: async () => {}
  }
}
export function AuthProvider({ children }) { return children }
`

const placeholderUserAuth = `
import React from 'react'
export function useAuth() {
  return {
    currentUser: { uid: 'u-2', email: 'mausamsingh488@gmail.com', displayName: null, emailVerified: false },
    userProfile: { uid: 'u-2', name: 'User', email: 'mausamsingh488@gmail.com', role: 'superadmin', status: 'approved' },
    role: 'superadmin', status: 'approved', isSuperAdmin: true, isAdmin: true, isRecruiter: true,
    logout: async () => {}, resendVerificationEmail: async () => {}
  }
}
export function AuthProvider({ children }) { return children }
`

test('Phase 7 Dashboard & Layout use real profile name (never "Welcome back, User") and avoid fake ATS scores', async () => {
  const [dashMod, layoutMod] = await Promise.all([
    bundleAndImport(path.join(srcDir, 'pages/Dashboard.jsx'), seekerRealAuth),
    bundleAndImport(path.join(srcDir, 'components/Layout.jsx'), placeholderUserAuth)
  ])

  const dashHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/'] },
      React.createElement(
        Routes,
        null,
        React.createElement(
          Route,
          { path: '/', element: React.createElement(dashMod.default) }
        )
      )
    )
  )
  assert.ok(dashHtml.includes('Welcome back, Priya Nair'))
  assert.ok(!dashHtml.includes('Welcome back, User'))
  assert.ok(!dashHtml.includes('86%'))

  // Layout skips placeholder "User" and derives real identifier from email prefix
  const layoutHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/'] },
      React.createElement(
        Routes,
        null,
        React.createElement(
          Route,
          { path: '/', element: React.createElement(layoutMod.default, { ctx: { jobs: [], apps: [], profile: null, apply: async () => '' } }) },
          React.createElement(Route, { index: true, element: React.createElement('div', null, 'Home') })
        )
      )
    )
  )
  assert.ok(layoutHtml.includes('mausamsingh488'))
  assert.ok(!layoutHtml.includes('Welcome back, User'))
})

test('Phase 7 AICopilotWidget defaults collapsed (not hiding Profile Completion), drops fake 86%/Hi Candidate!, and labels rule-based', async () => {
  const widgetMod = await bundleAndImport(path.join(srcDir, 'components/seeker/AICopilotWidget.jsx'), seekerRealAuth)

  // Default state is collapsed button so Profile Completeness card is never obscured
  const initialState = widgetMod.loadCopilotState({ name: 'Priya Nair' })
  assert.equal(initialState.open, false)
  assert.equal(initialState.atsScore, null)
  assert.ok(initialState.messages[0].text.includes('Hi Priya Nair!'))
  assert.ok(initialState.messages[0].text.includes('Rule-Based Assistant'))
  assert.ok(!initialState.messages[0].text.includes('Hi Candidate!'))
  assert.ok(!initialState.messages[0].text.includes('86%'))

  // Collapsed button renders unobtrusively
  const closedHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(widgetMod.default, { jobs: [], apps: [], profile: { name: 'Priya Nair', skills: [] } })
    )
  )
  assert.ok(closedHtml.includes('Open 7C AI Assistant'))
  assert.ok(!closedHtml.includes('86%'))

  // Empty profile ATS reply produces null score (No Data), never fake 86%
  const noDataRes = widgetMod.buildCopilotReply('Check my resume ATS score', initialState, [], { name: 'Priya Nair', skills: [] }, 0)
  assert.equal(noDataRes.reply.type, 'ats_audit')
  assert.equal(noDataRes.reply.score, null)
  assert.match(noDataRes.reply.explanation, /No resume or profile skills/i)

  // Profile with real skills/projects computes real deterministic score and recruiter pitch with real name
  const skilledProfile = {
    name: 'Priya Nair',
    email: 'priya@example.com',
    headline: 'React Developer',
    skills: ['React', 'TypeScript', 'Node.js', 'CSS'],
    projects: [{ name: 'Portfolio' }],
    links: { github: 'https://github.com/priya' }
  }
  const scoredRes = widgetMod.buildCopilotReply('Check my resume ATS score', initialState, [{ id: 1, title: 'React Dev', skills: ['React', 'Docker'] }], skilledProfile, 1)
  assert.equal(scoredRes.reply.score, 100)
  assert.match(scoredRes.reply.explanation, /Rule-based ATS score/i)

  const pitchRes = widgetMod.buildCopilotReply('Generate recruiter pitch', initialState, [{ id: 1, title: 'React Dev', company: 'Acme', pay: '₹12 LPA', match: 90 }], skilledProfile, 1)
  assert.ok(pitchRes.reply.pitch.includes('Priya Nair'))
  assert.ok(!pitchRes.reply.pitch.includes('Aarav Mehta'))
})
