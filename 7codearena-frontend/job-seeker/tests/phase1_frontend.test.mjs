import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.resolve(__dirname, '../src')
const tempDir = fs.mkdtempSync(path.join(__dirname, '.tmp-fe-'))

if (!globalThis.localStorage) {
  const mem = new Map()
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  }
}

async function bundleAndImport(entryFile, { stubAuthValue = null, captureNavigate = false } = {}) {
  const outFile = path.join(tempDir, path.basename(entryFile, path.extname(entryFile)) + '-' + Date.now() + '.mjs')
  const plugins = []

  if (stubAuthValue) {
    plugins.push({
      name: 'stub-auth-context',
      setup(b) {
        b.onResolve({ filter: /AuthContext\.jsx$/ }, () => ({
          path: 'stub-auth',
          namespace: 'stub-auth-ns'
        }))
        b.onLoad({ filter: /.*/, namespace: 'stub-auth-ns' }, () => ({
          contents: `export function useAuth() { return ${JSON.stringify(stubAuthValue)}; }`,
          loader: 'js'
        }))
      }
    })
  }

  if (captureNavigate) {
    plugins.push({
      name: 'capture-navigate',
      setup(b) {
        b.onResolve({ filter: /^react-router-dom$/ }, () => ({
          path: 'mock-router',
          namespace: 'mock-router-ns'
        }))
        b.onLoad({ filter: /.*/, namespace: 'mock-router-ns' }, () => ({
          contents: `
            import React from 'react';
            export function Link({ to, children, ...rest }) {
              return React.createElement('a', { href: to, ...rest }, children);
            }
            export function useLocation() {
              return { pathname: '/recruiter/superadmin' };
            }
            export function Navigate({ to, replace }) {
              return React.createElement('div', { 'data-redirect-to': to, 'data-replace': String(Boolean(replace)) }, 'REDIRECT:' + to);
            }
          `,
          loader: 'js'
        }))
      }
    })
  }

  await build({
    entryPoints: [entryFile],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    jsx: 'automatic',
    loader: { '.png': 'dataurl' },
    define: {
      'import.meta.env': JSON.stringify({ VITE_API_URL: '' })
    },
    external: captureNavigate ? ['react', 'react-dom'] : ['react', 'react-dom', 'react-router-dom'],
    plugins
  })

  return import(pathToFileURL(outFile).href)
}

test.after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true })
})

test('ProtectedRoute: blocks unauthenticated users, suspended users, pending recruiters, and redirects unauthorized roles', async () => {
  // 1. Unauthenticated visitor cannot access protected route
  const unauthMod = await bundleAndImport(path.join(srcDir, 'components/ProtectedRoute.jsx'), {
    stubAuthValue: {
      currentUser: null,
      userProfile: null,
      role: 'user',
      status: 'approved',
      loading: false
    }
  })
  const unauthHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/recruiter/jobs'] },
      React.createElement(unauthMod.default, { allowedRoles: ['recruiter'] }, React.createElement('div', null, 'SECRET_PANEL'))
    )
  )
  assert.ok(unauthHtml.includes('Sign In to Continue'))
  assert.ok(!unauthHtml.includes('SECRET_PANEL'))

  // 2. Pending recruiter hitting requireApproved route is gated
  const pendingMod = await bundleAndImport(path.join(srcDir, 'components/ProtectedRoute.jsx'), {
    stubAuthValue: {
      currentUser: { uid: 'rec-pending', emailVerified: true },
      userProfile: { companyName: 'Pending Labs' },
      role: 'recruiter',
      status: 'pending',
      loading: false
    }
  })
  const pendingHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/recruiter/post-job'] },
      React.createElement(
        pendingMod.default,
        { allowedRoles: ['recruiter'], requireApproved: true },
        React.createElement('div', null, 'POST_JOB_SECRET')
      )
    )
  )
  assert.ok(pendingHtml.includes('Company Verification Pending'))
  assert.ok(!pendingHtml.includes('POST_JOB_SECRET'))

  // 3. Recruiter trying to open Admin route (/recruiter/superadmin) is redirected to /recruiter
  const wrongRoleMod = await bundleAndImport(path.join(srcDir, 'components/ProtectedRoute.jsx'), {
    stubAuthValue: {
      currentUser: { uid: 'rec-1', emailVerified: true },
      userProfile: { companyName: 'Acme' },
      role: 'recruiter',
      status: 'approved',
      loading: false
    },
    captureNavigate: true
  })
  const redirectedHtml = renderToStaticMarkup(
    React.createElement(
      wrongRoleMod.default,
      { allowedRoles: ['admin', 'superadmin'], requireApproved: true },
      React.createElement('div', null, 'SUPERADMIN_SECRET')
    )
  )
  assert.ok(redirectedHtml.includes('data-redirect-to="/recruiter"'))
  assert.ok(redirectedHtml.includes('REDIRECT:/recruiter'))
  assert.ok(!redirectedHtml.includes('SUPERADMIN_SECRET'))

  // 4. Job Seeker trying to open Recruiter route is redirected to /
  const seekerForbiddenMod = await bundleAndImport(path.join(srcDir, 'components/ProtectedRoute.jsx'), {
    stubAuthValue: {
      currentUser: { uid: 'seeker-1', emailVerified: true },
      userProfile: {},
      role: 'user',
      status: 'approved',
      loading: false
    },
    captureNavigate: true
  })
  const seekerRedirectHtml = renderToStaticMarkup(
    React.createElement(
      seekerForbiddenMod.default,
      { allowedRoles: ['recruiter', 'admin', 'superadmin'] },
      React.createElement('div', null, 'RECRUITER_SECRET')
    )
  )
  assert.ok(seekerRedirectHtml.includes('data-redirect-to="/"'))
  assert.ok(!seekerRedirectHtml.includes('RECRUITER_SECRET'))

  // 5. Authorized Admin reaches protected admin route
  const okAdminMod = await bundleAndImport(path.join(srcDir, 'components/ProtectedRoute.jsx'), {
    stubAuthValue: {
      currentUser: { uid: 'adm-1', emailVerified: true },
      userProfile: {},
      role: 'admin',
      status: 'approved',
      loading: false
    },
    captureNavigate: true
  })
  const okHtml = renderToStaticMarkup(
    React.createElement(
      okAdminMod.default,
      { allowedRoles: ['admin', 'superadmin'], requireApproved: true },
      React.createElement('div', null, 'AUTHORIZED_CONTENT')
    )
  )
  assert.ok(okHtml.includes('AUTHORIZED_CONTENT'))
})

test('Admin.jsx Help Center renders working Open guide actions and Ticket submission form', async () => {
  const adminMod = await bundleAndImport(path.join(srcDir, 'pages/recruiter/Admin.jsx'))
  const html = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(adminMod.Help))
  )
  assert.ok(html.includes('Help and support'))
  assert.ok(html.includes('Open guide'))
  assert.ok(html.includes('Raise a support ticket'))
  assert.ok(html.includes('Submit ticket'))
  assert.ok(html.includes('Your Support Tickets'))

  const rawSource = fs.readFileSync(path.join(srcDir, 'pages/recruiter/Admin.jsx'), 'utf8')
  assert.ok(rawSource.includes('HELP_GUIDE_DETAILS'))
  assert.ok(rawSource.includes('onClick={() => setActiveGuide(topic)}'))
  assert.ok(rawSource.includes('onSubmit={handleSubmitTicket}'))
  assert.ok(rawSource.includes('api.createTicket('))
  assert.ok(rawSource.includes('subject.length < 3'))
})

test('Tools.jsx Assessments PDF & Messages Templates render cleanly and wire real handlers', async () => {
  const toolsMod = await bundleAndImport(path.join(srcDir, 'pages/recruiter/Tools.jsx'))
  const assHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(toolsMod.Assessments))
  )
  assert.ok(assHtml.includes('Assessments'))
  assert.ok(assHtml.includes('Create assessment'))

  const msgHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(toolsMod.Messages))
  )
  assert.ok(msgHtml.includes('Messages'))
  assert.ok(msgHtml.includes('Templates'))

  const rawTools = fs.readFileSync(path.join(srcDir, 'pages/recruiter/Tools.jsx'), 'utf8')
  assert.ok(rawTools.includes('buildScorecardHtml'))
  assert.ok(rawTools.includes('downloadScorecardFile'))
  assert.ok(rawTools.includes('printScorecardPdf'))
  assert.ok(rawTools.includes('MESSAGE_TEMPLATES'))
  assert.ok(rawTools.includes('applyTemplate(tpl)'))
})

test('Applicants.jsx masks Aadhaar numbers without unmasked raw-digit reveal toggle', async () => {
  const rawApplicants = fs.readFileSync(path.join(srcDir, 'pages/recruiter/Applicants.jsx'), 'utf8')
  assert.ok(rawApplicants.includes('XXXX-XXXX-'))
  assert.ok(!rawApplicants.includes('setShowAadhaar(v => !v)'))
})
