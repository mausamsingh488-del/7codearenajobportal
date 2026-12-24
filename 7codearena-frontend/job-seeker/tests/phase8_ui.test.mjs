import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import * as esbuild from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.resolve(__dirname, '..', 'src')
const tmpRoot = fs.mkdtempSync(path.join(__dirname, '.tmp-p8-ui-'))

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

async function bundleAndImport(entryFile) {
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
    external: ['react', 'react-dom', 'react-router-dom']
  })
  return import(pathToFileURL(outFile).href)
}

test('Phase 8 ErrorBoundary renders user-friendly fallback without raw stack traces & NotFound renders 404 page', async () => {
  const [ebMod, nfMod] = await Promise.all([
    bundleAndImport(path.join(srcDir, 'components/ErrorBoundary.jsx')),
    bundleAndImport(path.join(srcDir, 'pages/NotFound.jsx'))
  ])

  // Verify derived error state hides raw stack traces
  const derived = ebMod.default.getDerivedStateFromError(new Error('Something failed safely'))
  assert.equal(derived.hasError, true)
  assert.equal(derived.errorMessage, 'Something failed safely')
  assert.equal(ebMod.default.getDerivedStateFromError(new Error('x'.repeat(250))).errorMessage, 'An unexpected display error occurred.')

  const instance = new ebMod.default({})
  instance.state = { hasError: true, errorMessage: 'Unable to sync metrics cleanly.' }
  const ebHtml = renderToStaticMarkup(instance.render())
  assert.ok(ebHtml.includes('Unable to render this view'))
  assert.ok(ebHtml.includes('Return to Dashboard'))
  assert.ok(!ebHtml.includes('node_modules'))

  // 404 NotFound page renders clean recovery links
  const nfHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/unknown-secret-page'] },
      React.createElement(
        Routes,
        null,
        React.createElement(Route, { path: '*', element: React.createElement(nfMod.default) })
      )
    )
  )
  assert.ok(nfHtml.includes('404'))
  assert.ok(nfHtml.includes('/unknown-secret-page'))
  assert.ok(nfHtml.includes('Go to Dashboard'))
  assert.ok(nfHtml.includes('Browse Jobs'))
})

test('Phase 8 Applications renders loading state when initialLoading is true', async () => {
  const appsMod = await bundleAndImport(path.join(srcDir, 'pages/Applications.jsx'))
  const Wrapper = () => React.createElement(React.Fragment, null)
  void Wrapper

  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/applications'] },
      React.createElement(
        Routes,
        null,
        React.createElement(
          Route,
          {
            path: '/',
            element: React.createElement(
              (await import('react-router-dom')).Outlet,
              { context: { jobs: [], apps: [], initialLoading: true, withdrawApplication: async () => {}, deleteApplication: async () => {} } }
            )
          },
          React.createElement(Route, { path: 'applications', element: React.createElement(appsMod.default) })
        )
      )
    )
  )
  assert.ok(html.includes('Loading your applications...'))
})
