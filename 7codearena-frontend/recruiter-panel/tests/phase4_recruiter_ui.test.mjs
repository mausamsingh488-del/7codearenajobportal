import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Routes, Route, Outlet } from 'react-router-dom'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.resolve(__dirname, '../src')
const tempDir = fs.mkdtempSync(path.join(__dirname, '.tmp-rp-p4-'))

if (!globalThis.localStorage) {
  const mem = new Map()
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  }
}

async function bundleAndImport(entryFile, stubAuthValue) {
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
    define: {
      'import.meta.env': JSON.stringify({ VITE_API_URL: '' })
    },
    plugins,
    external: ['react', 'react-dom', 'react-router-dom']
  })

  return import(pathToFileURL(outFile).href)
}

function renderWithOutlet(Component, ctx, initialEntry = '/') {
  const Wrapper = () => React.createElement(Outlet, { context: ctx })
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [initialEntry] },
      React.createElement(
        Routes,
        null,
        React.createElement(
          Route,
          { element: React.createElement(Wrapper) },
          React.createElement(Route, { path: '*', element: React.createElement(Component) })
        )
      )
    )
  )
}

test.after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true })
})

test('Phase 4 recruiter-panel pages render cleanly, mask Aadhaar, and enforce pending/suspended states', async () => {
  const approvedRec = {
    currentUser: { uid: 'rec1', email: 'hr@acme.io', emailVerified: true },
    userProfile: { name: 'Hiring Lead', role: 'recruiter', status: 'approved', companyName: 'Acme Corp' },
    role: 'recruiter',
    status: 'approved',
    isRecruiter: true,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false,
    logout: () => {}
  }
  const pendingRec = {
    ...approvedRec,
    userProfile: { name: 'Pending HR', role: 'recruiter', status: 'pending', companyName: 'New Startup' },
    status: 'pending'
  }
  const suspendedRec = {
    ...approvedRec,
    userProfile: { name: 'Suspended HR', role: 'recruiter', status: 'suspended', companyName: 'Suspended Co' },
    status: 'suspended'
  }

  const outletCtx = {
    candidates: [
      { id: 101, name: 'Ananya Sen', role: 'React Engineer', college: 'IIT KGP', cgpa: '8.8', ai: 91, status: 'Shortlisted', skills: { React: 90, Node: 85 }, aadhaarNumber: '998877665544' }
    ],
    setCandidates: () => {},
    apps: [
      { id: 'APP-401', candidateId: 101, fullName: 'Ananya Sen', email: 'ananya@example.com', role: 'React Engineer', status: 'Shortlisted', aadhaarNumber: '998877665544' }
    ],
    jobs: [
      { id: 501, title: 'React Engineer', company: 'Acme Corp', status: 'Active', workMode: 'Remote', location: 'Remote' }
    ],
    profile: { name: 'Hiring Lead', projects: [], links: {} },
    refreshData: () => {}
  }

  // 1. Layout shows pending approval & suspended banners
  const layoutPendingMod = await bundleAndImport(path.join(srcDir, 'components/Layout.jsx'), pendingRec)
  const layoutPendingHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(layoutPendingMod.default, { ctx: outletCtx }))
  )
  assert.ok(layoutPendingHtml.includes('Pending Admin Approval'))

  const guardSuspMod = await bundleAndImport(path.join(srcDir, 'components/ProtectedRoute.jsx'), suspendedRec)
  const guardSuspHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(guardSuspMod.default, null, React.createElement('div', null, 'Secret')))
  )
  assert.ok(guardSuspHtml.includes('Account Suspended'))
  assert.equal(guardSuspHtml.includes('Secret'), false)

  // 2. PostJob links cleanly to /jobs (basePath = '') and renders clean typography
  const postJobMod = await bundleAndImport(path.join(srcDir, 'pages/PostJob.jsx'), approvedRec)
  const postJobHtml = renderWithOutlet(postJobMod.default, outletCtx)
  assert.ok(postJobHtml.includes('Create New Job'))
  assert.equal(postJobHtml.includes('â‚¹'), false)

  // 3. Other recruiter-panel pages render cleanly with Aadhaar masking
  const dashMod = await bundleAndImport(path.join(srcDir, 'pages/Dashboard.jsx'), approvedRec)
  const manageMod = await bundleAndImport(path.join(srcDir, 'pages/ManageJobs.jsx'), approvedRec)
  const appsMod = await bundleAndImport(path.join(srcDir, 'pages/Applicants.jsx'), approvedRec)
  const pipeMod = await bundleAndImport(path.join(srcDir, 'pages/Pipeline.jsx'), approvedRec)
  const findMod = await bundleAndImport(path.join(srcDir, 'pages/FindCandidates.jsx'), approvedRec)
  const poolMod = await bundleAndImport(path.join(srcDir, 'pages/TalentPool.jsx'), approvedRec)
  const toolsMod = await bundleAndImport(path.join(srcDir, 'pages/Tools.jsx'), approvedRec)
  const campusMod = await bundleAndImport(path.join(srcDir, 'pages/CampusHiring.jsx'), approvedRec)

  assert.ok(renderWithOutlet(dashMod.default, outletCtx).includes('Good Morning, Talent Team!'))
  assert.ok(renderWithOutlet(manageMod.default, outletCtx).includes('Job Management'))
  const appsHtml = renderWithOutlet(appsMod.default, outletCtx)
  assert.ok(appsHtml.includes('XXXX-XXXX-5544'))
  assert.equal(appsHtml.includes('998877665544'), false)
  assert.ok(appsHtml.includes('Message Applicant'))
  assert.ok(renderWithOutlet(pipeMod.Shortlisted, outletCtx).includes('Shortlisted'))
  assert.ok(renderWithOutlet(pipeMod.Interviews, outletCtx).includes('Scheduled Rounds'))
  assert.ok(renderWithOutlet(findMod.default, outletCtx).includes('Find Candidates'))
  assert.ok(renderWithOutlet(poolMod.default, outletCtx).includes('Talent Pool'))
  const assHtml = renderWithOutlet(toolsMod.Assessments, outletCtx)
  assert.ok(assHtml.includes('Assessments'))
  assert.ok(assHtml.includes('All Types'))
  assert.ok(renderWithOutlet(toolsMod.Messages, outletCtx).includes('Inbox'))
  assert.ok(renderWithOutlet(campusMod.default, outletCtx).includes('Campus Hiring Hub'))

  // 4. Company Profile & Team Members pages render with verification, invite, search & role filter controls
  const adminMod = await bundleAndImport(path.join(srcDir, 'pages/Admin.jsx'), approvedRec)
  const companyHtml = renderWithOutlet(adminMod.Company, outletCtx)
  assert.ok(companyHtml.includes('Company profile'))
  assert.ok(companyHtml.includes('Submit for Verification'))
  assert.ok(companyHtml.includes('Save profile'))

  const teamHtml = renderWithOutlet(adminMod.TeamMembers, outletCtx)
  assert.ok(teamHtml.includes('Team Members'))
  assert.ok(teamHtml.includes('Invite Team Member'))
  assert.ok(teamHtml.includes('All Roles'))
})
