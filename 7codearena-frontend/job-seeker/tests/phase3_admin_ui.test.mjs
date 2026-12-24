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
const recPanelSrcDir = path.resolve(__dirname, '../../recruiter-panel/src')
const tempDir = fs.mkdtempSync(path.join(__dirname, '.tmp-p3-fe-'))

if (!globalThis.localStorage) {
  const mem = new Map()
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  }
}

async function bundleAndImport(entryFile, { stubAuthValue = null } = {}) {
  const outFile = path.join(tempDir, path.basename(entryFile, path.extname(entryFile)) + '-' + Math.random().toString(36).slice(2) + '.mjs')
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
    plugins,
    external: ['react', 'react-dom', 'react-router-dom']
  })

  return import(pathToFileURL(outFile).href)
}

test.after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true })
})

test('Admin vs SuperAdmin UI permissions, Aadhaar masking, Subscription guard & RecruiterShell link', async () => {
  const adminStub = {
    currentUser: { uid: 'adm1', email: 'admin@7ca.com', emailVerified: true },
    role: 'admin',
    status: 'approved',
    isAdmin: true,
    isSuperAdmin: false,
    isRecruiter: true
  }
  const superStub = {
    currentUser: { uid: 'sup1', email: 'super@7ca.com', emailVerified: true },
    role: 'superadmin',
    status: 'approved',
    isAdmin: true,
    isSuperAdmin: true,
    isRecruiter: true
  }
  const recStub = {
    currentUser: { uid: 'rec1', email: 'rec@acme.io', emailVerified: true },
    role: 'recruiter',
    status: 'approved',
    isAdmin: false,
    isSuperAdmin: false,
    isRecruiter: true
  }

  // 1. maskAadhaarClient hides raw 12 digits
  const controlsMod = await bundleAndImport(path.join(srcDir, 'components/admin/AdminControls.jsx'))
  assert.equal(controlsMod.maskAadhaarClient('998877665544'), 'XXXX-XXXX-5544')
  assert.equal(controlsMod.maskAadhaarClient(''), '')

  // 2. SuperAdmin page renders all 10 tabs cleanly for Admin vs SuperAdmin (job-seeker & recruiter-panel)
  const jsSuperMod = await bundleAndImport(path.join(srcDir, 'pages/recruiter/SuperAdmin.jsx'), { stubAuthValue: adminStub })
  const jsAdminHtml = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(jsSuperMod.default)))
  for (const label of ['Overview', 'Users', 'Jobs', 'Recruiters', 'Job Seekers', 'Applications', 'Support &amp; FAQs', 'Analytics', 'Platform Settings', 'Activity &amp; Governance']) {
    assert.ok(jsAdminHtml.includes(label), `Missing admin tab: ${label}`)
  }
  assert.ok(jsAdminHtml.includes('Admin'))

  // Recruiter-panel SuperAdmin honors useAuth() instead of hardcoding isSuperAdmin=true
  const rpSuperMod = await bundleAndImport(path.join(recPanelSrcDir, 'pages/SuperAdmin.jsx'), { stubAuthValue: adminStub })
  const rpAdminHtml = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(rpSuperMod.default)))
  assert.ok(rpAdminHtml.includes('>Admin<'), 'recruiter-panel SuperAdmin must reflect plain Admin badge')

  // 3. AdminSettingsTab disables global settings save button for plain Admin, enables for SuperAdmin
  const settingsMod = await bundleAndImport(path.join(srcDir, 'components/admin/AdminSettingsTab.jsx'))
  const adminSettingsHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(settingsMod.default, { isSuperAdmin: false, onNotify: () => {} }))
  )
  assert.ok(adminSettingsHtml.includes('Read-only view'))

  const superSettingsHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(settingsMod.default, { isSuperAdmin: true, onNotify: () => {} }))
  )
  assert.equal(superSettingsHtml.includes('Read-only view'), false)

  // 4. AdminGovernanceTab shows restricted notice for plain Admin and RBAC matrix header for SuperAdmin
  const govMod = await bundleAndImport(path.join(srcDir, 'components/admin/AdminGovernanceTab.jsx'))
  const govAdminHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(govMod.default, { isSuperAdmin: false, onNotify: () => {} }))
  )
  assert.ok(govAdminHtml.includes('Restricted control'))

  const govSuperHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(govMod.default, { isSuperAdmin: true, onNotify: () => {} }))
  )
  assert.ok(govSuperHtml.includes('Super Admin RBAC'))

  // 5. Recruiter Subscription view renders read-only Coming Soon notice for recruiters
  const adminPageRecMod = await bundleAndImport(path.join(srcDir, 'pages/recruiter/Admin.jsx'), { stubAuthValue: recStub })
  const subRecHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(adminPageRecMod.Subscription))
  )
  assert.ok(subRecHtml.includes('Payment Gateway Coming Soon'))

  const adminPageSuperMod = await bundleAndImport(path.join(srcDir, 'pages/recruiter/Admin.jsx'), { stubAuthValue: superStub })
  const subSuperHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(adminPageSuperMod.Subscription))
  )
  assert.ok(subSuperHtml.includes('Admin Billing Control'))

  // 6. recruiter-panel RecruiterShell shows Admin Panel link in sidebar when isAdmin || isSuperAdmin even with basePath=""
  const shellMod = await bundleAndImport(path.join(recPanelSrcDir, 'components/recruiter/RecruiterShell.jsx'))
  const groups = shellMod.getNavGroups('', false, true)
  const govGroup = groups.find((g) => g.label === 'GOVERNANCE')
  assert.ok(govGroup, 'GOVERNANCE nav group must render in recruiter-panel for admin')
  assert.equal(govGroup.items[0].to, '/superadmin')
})
