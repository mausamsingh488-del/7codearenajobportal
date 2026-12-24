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
const tempDir = fs.mkdtempSync(path.join(__dirname, '.tmp-p6-fe-'))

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
    loader: { '.png': 'dataurl' },
    define: {
      'import.meta.env': JSON.stringify({ VITE_API_URL: '' })
    },
    plugins,
    external: ['react', 'react-dom', 'react-router-dom']
  })

  return import(pathToFileURL(outFile).href)
}

function renderRoute(Component, ctx, initialEntry, routePath = '*') {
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
          React.createElement(Route, { path: routePath, element: React.createElement(Component) })
        )
      )
    )
  )
}

test.after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true })
})

test('Phase 6 FindJobs renders URL-initialized filters, company links, job detail links, no-results clear action, and mobile filter button', async () => {
  const guestAuth = {
    currentUser: null,
    userProfile: null,
    role: 'user',
    status: 'approved',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false
  }
  const jobsMod = await bundleAndImport(path.join(srcDir, 'pages/Jobs.jsx'), guestAuth)
  const ctx = {
    jobs: [
      {
        id: 701,
        title: 'Frontend React Engineer',
        company: 'Zenith Cloud',
        companySlug: 'zenith-cloud',
        loc: 'Bengaluru',
        mode: 'Remote',
        type: 'Full-time',
        exp: '1-3 yrs',
        pay: '₹14 LPA',
        skills: ['React', 'TypeScript'],
        status: 'Active',
        verified: true,
        easyApply: true
      }
    ],
    apps: [],
    saved: [],
    profile: null,
    apply: async () => 'APP-701',
    toggleSave: async () => {}
  }

  // With matching URL params
  const matchedHtml = renderRoute(jobsMod.FindJobs, ctx, '/jobs?q=React&mode=Remote')
  assert.match(matchedHtml, /Frontend React Engineer/)
  assert.match(matchedHtml, /href="\/companies\/zenith-cloud"/)
  assert.match(matchedHtml, /href="\/jobs\/701"/)
  assert.match(matchedHtml, /mobile-filter-trigger-btn/)
  assert.match(matchedHtml, /Clear all filters/)

  // With non-matching URL query showing no-results + Reset All Filters button
  const noResultsHtml = renderRoute(jobsMod.FindJobs, ctx, '/jobs?q=RustKernelDevNonExistent')
  assert.match(noResultsHtml, /No jobs match your selected criteria/)
  assert.match(noResultsHtml, /Reset All Filters/)
})

test('Phase 6 JobDetail renders full info, company link, expired notice, applied/saved states & logged-out Sign in CTA', async () => {
  const guestAuth = {
    currentUser: null,
    userProfile: null,
    role: 'user',
    status: 'approved',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false
  }
  const detailMod = await bundleAndImport(path.join(srcDir, 'pages/JobDetail.jsx'), guestAuth)

  const ctxLoggedOut = {
    jobs: [
      {
        id: 701,
        title: 'Frontend React Engineer',
        company: 'Zenith Cloud',
        companySlug: 'zenith-cloud',
        loc: 'Bengaluru',
        mode: 'Remote',
        type: 'Full-time',
        pay: '₹14 LPA',
        skills: ['React', 'TypeScript'],
        status: 'Active',
        effectiveStatus: 'Active',
        desc: 'Build high-performance web applications.',
        verified: true
      },
      {
        id: 702,
        title: 'Expired Role Archive',
        company: 'Zenith Cloud',
        companySlug: 'zenith-cloud',
        status: 'Expired',
        effectiveStatus: 'Expired',
        skills: ['React']
      }
    ],
    apps: [{ id: 'APP-900', jobId: 703 }],
    saved: [701],
    toggleSave: async () => {}
  }

  const activeHtml = renderRoute(detailMod.default, ctxLoggedOut, '/jobs/701', '/jobs/:jobId')
  assert.match(activeHtml, /Frontend React Engineer/)
  assert.match(activeHtml, /About the Role/)
  assert.match(activeHtml, /Similar Opportunities/)
  assert.match(activeHtml, /href="\/companies\/zenith-cloud"/)
  assert.match(activeHtml, /Sign in to Apply/)
  assert.match(activeHtml, /Saved Job/)

  const expiredHtml = renderRoute(detailMod.default, ctxLoggedOut, '/jobs/702', '/jobs/:jobId')
  assert.match(expiredHtml, /This job posting has expired/)
  assert.match(expiredHtml, /Job Expired/)
})

test('Phase 6 Companies directory, individual Company page, and SmartMatches rule-based rationale render cleanly', async () => {
  const seekerAuth = {
    currentUser: { uid: 'p6_u1', email: 'kavya@campus.io', emailVerified: true },
    userProfile: { name: 'Kavya Nair', role: 'user', status: 'approved' },
    role: 'user',
    status: 'approved',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false
  }

  const [companiesMod, smartMod, layoutMod] = await Promise.all([
    bundleAndImport(path.join(srcDir, 'pages/Companies.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/SmartMatches.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'components/Layout.jsx'), seekerAuth)
  ])

  const dirHtml = renderRoute(companiesMod.default, {}, '/companies', '/companies')
  assert.match(dirHtml, /Companies &amp; Verified Employers/)
  assert.match(dirHtml, /Search companies/)

  const compHtml = renderRoute(companiesMod.default, {}, '/companies/zenith-cloud', '/companies/:slug')
  assert.match(compHtml, /All Companies/)
  assert.match(compHtml, /Filter in Find Jobs/)

  const smartHtml = renderRoute(
    smartMod.default,
    {
      jobs: [{ id: 801, title: 'React Frontend Dev', company: 'Zenith', loc: 'Remote', mode: 'Remote', pay: '₹12 LPA', skills: ['React', 'CSS'], status: 'Active' }],
      apps: [],
      saved: [],
      profile: { skills: ['React'] }
    },
    '/smart-matches'
  )
  assert.match(smartHtml, /Why this matches:/)
  assert.match(smartHtml, /Matches your React skill/)

  const navHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/jobs'] },
      React.createElement(
        Routes,
        null,
        React.createElement(
          Route,
          { element: React.createElement(layoutMod.default, { ctx: { jobs: [], apps: [], profile: null, apply: async () => '' } }) },
          React.createElement(Route, { path: '*', element: React.createElement('div', null, 'OK') })
        )
      )
    )
  )
  assert.match(navHtml, /href="\/companies"/)
})

test('FindJobs renders static default filter options even when jobs list is empty and filterMeta has not loaded', async () => {
  const guestAuth = {
    currentUser: null,
    userProfile: null,
    role: 'user',
    status: 'approved',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false
  }
  const jobsMod = await bundleAndImport(path.join(srcDir, 'pages/Jobs.jsx'), guestAuth)
  const html = renderRoute(
    jobsMod.FindJobs,
    { jobs: [], apps: [], saved: [], profile: null, apply: async () => '', toggleSave: async () => {} },
    '/jobs'
  )

  for (const label of [
    'Remote',
    'Hybrid',
    'On-site',
    'Full-time',
    'Part-time',
    'Internship',
    'Contract',
    'Freelance',
    'Fresher/Entry',
    '1-3 years',
    '3-5 years',
    '5+ years',
    'Engineering',
    'Design',
    'Product',
    'Marketing',
    'Sales',
    'Data',
    'Bengaluru',
    'Hyderabad',
    'Pune',
    'Mumbai',
    'React',
    'TypeScript',
    'B.Tech / B.E.',
    'Startup'
  ]) {
    assert.ok(html.includes(label), `Expected filter option "${label}" to render with 0 jobs and no backend metadata`)
  }
  assert.match(html, /Showing\s*<strong>0<\/strong>\s*jobs/)
})

test('FindJobs split-view renders compact selected card, sticky detail panel, ?job selection, ?detail mobile sheet, safety note, and logged-out/expired states', async () => {
  const guestAuth = {
    currentUser: null,
    userProfile: null,
    role: 'user',
    status: 'approved',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false
  }
  const [jobsMod, panelMod] = await Promise.all([
    bundleAndImport(path.join(srcDir, 'pages/Jobs.jsx'), guestAuth),
    bundleAndImport(path.join(srcDir, 'components/seeker/JobDetailPanel.jsx'), guestAuth)
  ])

  assert.equal(typeof jobsMod.JobModal, 'function')

  const ctx = {
    jobs: [
      {
        id: 701,
        title: 'Frontend React Engineer',
        company: 'Zenith Cloud',
        companySlug: 'zenith-cloud',
        loc: 'Bengaluru',
        mode: 'Remote',
        type: 'Full-time',
        exp: '1-3 yrs',
        pay: '₹14 LPA',
        deadline: '30 Dec 2026',
        openings: 3,
        apps: 12,
        skills: ['React', 'TypeScript', 'CSS', 'Vite'],
        desc: 'Build accessible interfaces across our suite.',
        status: 'Active',
        verified: true,
        easyApply: true
      },
      {
        id: 702,
        title: 'Backend Platform Engineer',
        company: 'Orion Systems',
        companySlug: 'orion-systems',
        loc: 'Hyderabad',
        mode: 'Hybrid',
        type: 'Full-time',
        exp: '3-5 yrs',
        pay: '₹22 LPA',
        skills: ['Node.js', 'MongoDB'],
        desc: 'Scale APIs and MongoDB clusters.',
        status: 'Active',
        verified: true
      }
    ],
    apps: [],
    saved: [],
    profile: { name: 'Riya Verma', skills: ['React', 'TypeScript'] },
    apply: async () => 'APP-701',
    toggleSave: async () => {}
  }

  // 1. Default render: first job auto-selected in compact list + right sticky detail panel
  const splitHtml = renderRoute(jobsMod.FindJobs, ctx, '/jobs')
  assert.match(splitHtml, /desktop-filter-toggle-btn/)
  assert.match(splitHtml, /Hide Filters/)
  assert.match(splitHtml, /role="listbox"/)
  assert.match(splitHtml, /compact-split-card is-selected/)
  assert.match(splitHtml, /jobs-detail-pane/)
  assert.match(splitHtml, /Job details/)
  assert.match(splitHtml, /About the role/)
  assert.match(splitHtml, /Never pay recruiters/)
  assert.match(splitHtml, /Sign in to apply/)
  assert.ok(!splitHtml.includes('View Page'), 'Compact list card must not contain heavy View Page button')

  // 2. ?job=702&detail=1 selects second job and opens mobile detail sheet with back bar
  const selectedSecondHtml = renderRoute(jobsMod.FindJobs, ctx, '/jobs?job=702&detail=1')
  assert.match(selectedSecondHtml, /mobile-detail-open/)
  assert.match(selectedSecondHtml, /Back to jobs/)
  assert.match(selectedSecondHtml, /data-job-id="702"[^>]*aria-selected="true"|aria-selected="true"[^>]*data-job-id="702"/)
  assert.match(selectedSecondHtml, /Scale APIs and MongoDB clusters/)

  // 3. Logged-in panel shows Match % & Why this matches + Apply Now + Quick Apply; expired job shows notice
  const loggedInPanelHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(panelMod.default, {
        job: ctx.jobs[0],
        isLoggedIn: true,
        profile: ctx.profile,
        onApply: () => {},
        onToggleSave: () => {},
        onShare: () => {}
      })
    )
  )
  assert.match(loggedInPanelHtml, /Why this matches:/)
  assert.match(loggedInPanelHtml, /Apply Now/)
  assert.match(loggedInPanelHtml, /Quick Apply/)

  const expiredPanelHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(panelMod.default, {
        job: { ...ctx.jobs[0], status: 'Expired', effectiveStatus: 'Expired', expiryDate: '2026-12-01' },
        expiredNoticeJob: { ...ctx.jobs[0], status: 'Expired', expiryDate: '2026-12-01' },
        isLoggedIn: true,
        onApply: () => {},
        onToggleSave: () => {},
        onShare: () => {}
      })
    )
  )
  assert.match(expiredPanelHtml, /Job Posting Expired/)
  assert.match(expiredPanelHtml, /Job Expired/)
})
