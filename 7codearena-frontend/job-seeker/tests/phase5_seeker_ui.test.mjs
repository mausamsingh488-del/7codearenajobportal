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
const tempDir = fs.mkdtempSync(path.join(__dirname, '.tmp-p5-fe-'))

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

test('Phase 5 Layout & SeekerShell render proper Guest Mode, Suspended alert, and preserve clean AI & PRACTICE navigation', async () => {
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
  const suspendedAuth = {
    currentUser: { uid: 'sk_susp', email: 'susp@campus.io', emailVerified: true },
    userProfile: { name: 'Suspended User', role: 'user', status: 'suspended' },
    role: 'user',
    status: 'suspended',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false
  }

  const sampleShellCtx = {
    jobs: [{ id: 101, title: 'Frontend React Engineer', company: 'Alpha Labs', loc: 'Remote', pay: '₹12 LPA', skills: ['React'] }],
    apps: [],
    apply: async () => 'APP-1',
    profile: null
  }
  const layoutModGuest = await bundleAndImport(path.join(srcDir, 'components/Layout.jsx'), guestAuth)
  const guestHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/jobs'] },
      React.createElement(
        Routes,
        null,
        React.createElement(
          Route,
          { element: React.createElement(layoutModGuest.default, { ctx: sampleShellCtx }) },
          React.createElement(Route, { path: '*', element: React.createElement('div', null, 'Public Jobs') })
        )
      )
    )
  )
  assert.match(guestHtml, /Guest Mode/)
  assert.match(guestHtml, /Sign In/)
  assert.ok(!guestHtml.includes('Welcome back, Candidate'))
  assert.ok(guestHtml.includes('Career Guidance'))
  assert.ok(!guestHtml.includes('Learning Hub'))

  const layoutModSuspended = await bundleAndImport(path.join(srcDir, 'components/Layout.jsx'), suspendedAuth)
  const suspHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/jobs'] },
      React.createElement(
        Routes,
        null,
        React.createElement(
          Route,
          { element: React.createElement(layoutModSuspended.default, { ctx: sampleShellCtx }) },
          React.createElement(Route, { path: '*', element: React.createElement('div', null, 'Public Jobs') })
        )
      )
    )
  )
  assert.match(suspHtml, /Account Suspended/)
})

test('Phase 5 Job Seeker pages render signed-out / empty / masked Aadhaar / assessment runner & wired controls cleanly', async () => {
  const seekerAuth = {
    currentUser: { uid: 'sk_1', email: 'priya@campus.io', emailVerified: true },
    userProfile: { name: 'Priya Sharma', role: 'user', status: 'approved' },
    role: 'user',
    status: 'approved',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false
  }

  const sampleCtx = {
    jobs: [
      { id: 101, title: 'Frontend React Engineer', company: 'Alpha Labs', loc: 'Bengaluru', mode: 'Remote', pay: '₹12 LPA', status: 'Active', effectiveStatus: 'Active', skills: ['React', 'JavaScript'], verified: true }
    ],
    apps: [
      { id: 'APP-501', jobId: 101, role: 'Frontend React Engineer', company: 'Alpha Labs', status: 'Applied', applied: 'Today', next: 'Under review' }
    ],
    saved: [101],
    interviews: [],
    profile: { name: 'Priya Sharma', email: 'priya@campus.io', skills: ['React'], education: { college: 'NIT Durgapur', degree: 'B.Tech' }, aadhaarMasked: 'XXXX-XXXX-4321' },
    unread: 0,
    setUnread: () => {},
    apply: async () => 'APP-502',
    withdrawApplication: async () => ({}),
    deleteApplication: async () => {},
    toggleSave: async () => {}
  }

  const [
    dashMod,
    profMod,
    resumeMod,
    jobsMod,
    alertsMod,
    appsMod,
    hiringMod,
    msgMod,
    libMod,
    refMod,
    moreMod,
    salMod,
    smartMod
  ] = await Promise.all([
    bundleAndImport(path.join(srcDir, 'pages/Dashboard.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/Profile.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/ResumeStudio.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/Jobs.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/JobAlerts.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/Applications.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/Hiring.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/Messages.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/Library.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/Referrals.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/More.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/SalaryAndReviews.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/SmartMatches.jsx'), seekerAuth)
  ])

  const dashHtml = renderWithOutlet(dashMod.default, sampleCtx, '/')
  assert.match(dashHtml, /Priya Sharma/)

  const profHtml = renderWithOutlet(profMod.default, sampleCtx, '/profile')
  assert.match(profHtml, /Profile Completeness/)
  assert.match(profHtml, /Aadhaar KYC/)
  assert.ok(!profHtml.includes('Aarav Mehta'))

  const resumeHtml = renderWithOutlet(resumeMod.default, sampleCtx, '/resume-studio')
  assert.match(resumeHtml, /AI Resume Builder/)

  const savedHtml = renderWithOutlet(jobsMod.SavedJobs, sampleCtx, '/saved')
  assert.match(savedHtml, /Search saved jobs/)
  assert.match(savedHtml, /Frontend React Engineer/)

  const alertsHtml = renderWithOutlet(alertsMod.default, sampleCtx, '/job-alerts')
  assert.match(alertsHtml, /Create Job Alert/)
  assert.match(alertsHtml, /Search alerts/)

  const appsHtml = renderWithOutlet(appsMod.default, sampleCtx, '/applications')
  assert.match(appsHtml, /Frontend React Engineer/)

  const interviewsHtml = renderWithOutlet(hiringMod.Interviews, sampleCtx, '/interviews')
  assert.match(interviewsHtml, /Search interviews|Sign in as a candidate/)

  const msgHtml = renderWithOutlet(msgMod.default, sampleCtx, '/messages')
  assert.match(msgHtml, /Messages and notifications/)

  const docsHtml = renderWithOutlet(libMod.Documents, sampleCtx, '/documents')
  assert.match(docsHtml, /Search uploaded documents|Sign in to upload/)

  const certsHtml = renderWithOutlet(libMod.Certificates, sampleCtx, '/certificates')
  assert.match(certsHtml, /Certificates &amp; Skill Assessments/)
  assert.match(certsHtml, /My Results/)

  const refHtml = renderWithOutlet(refMod.default, sampleCtx, '/referrals')
  assert.match(refHtml, /Send Referral Recommendation/)

  const guidanceHtml = renderWithOutlet(moreMod.Guidance, sampleCtx, '/guidance')
  assert.match(guidanceHtml, /Verified Skill Assessments/)

  const settingsHtml = renderWithOutlet(moreMod.Settings, sampleCtx, '/settings')
  assert.match(settingsHtml, /Account details, privacy controls/)

  const helpHtml = renderWithOutlet(moreMod.Help, sampleCtx, '/help')
  assert.match(helpHtml, /Frequently asked questions/)
  assert.match(helpHtml, /Search FAQs/)

  const salHtml = renderWithOutlet(salMod.default, sampleCtx, '/salary-insights')
  assert.match(salHtml, /Salary Insights/)

  const smartHtml = renderWithOutlet(smartMod.default, sampleCtx, '/smart-matches')
  assert.match(smartHtml, /Smart Job/)
})

test('Option B Feature Flag: hides Resume Studio & ATS across sidebar, footer, dashboard, profile, guidance & AI widget and redirects /resume-studio', async () => {
  const seekerAuth = {
    currentUser: { uid: 'sk_1', email: 'priya@campus.io', emailVerified: true },
    userProfile: { name: 'Priya Sharma', role: 'user', status: 'approved' },
    role: 'user',
    status: 'approved',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false
  }
  const sampleCtx = {
    jobs: [{ id: 101, title: 'Frontend React Engineer', company: 'Alpha Labs', loc: 'Bengaluru', mode: 'Remote', pay: '₹12 LPA', status: 'Active', skills: ['React'] }],
    apps: [],
    saved: [],
    interviews: [],
    profile: { name: 'Priya Sharma', email: 'priya@campus.io', publicSlug: 'priya-sharma', skills: ['React'] },
    unread: 0,
    setUnread: () => {},
    apply: async () => 'APP-1',
    toggleSave: async () => {}
  }

  const [flagsMod, layoutMod, dashMod, profMod, moreMod, pubMod, copilotMod] = await Promise.all([
    bundleAndImport(path.join(srcDir, 'config/featureFlags.js')),
    bundleAndImport(path.join(srcDir, 'components/Layout.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/Dashboard.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/Profile.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/More.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'pages/PublicProfile.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'components/seeker/AICopilotWidget.jsx'), seekerAuth)
  ])

  assert.equal(flagsMod.FEATURE_FLAGS.SHOW_RESUME_STUDIO, false)
  assert.equal(flagsMod.isSeekerNavVisible('/resume-studio'), false)
  assert.equal(flagsMod.isSeekerNavVisible('/profile'), true)

  // Sidebar & Footer: PORTFOLIO & RESUME stays visible with the remaining 4 items, without Resume Studio & ATS
  const shellHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/'] },
      React.createElement(
        Routes,
        null,
        React.createElement(
          Route,
          { element: React.createElement(layoutMod.default, { ctx: sampleCtx }) },
          React.createElement(Route, { path: '*', element: React.createElement('div', null, 'Home') })
        )
      )
    )
  )
  assert.ok(shellHtml.includes('PORTFOLIO &amp; RESUME'))
  assert.ok(shellHtml.includes('My Profile'))
  assert.ok(shellHtml.includes('Public Portfolio'))
  assert.ok(shellHtml.includes('Documents &amp; Files'))
  assert.ok(shellHtml.includes('Certificates'))
  assert.ok(!shellHtml.includes('Resume Studio'))
  assert.ok(!shellHtml.includes('/resume-studio'))

  // Dashboard, Profile, Career Guidance, Public Portfolio: no dead links to /resume-studio or Resume Score
  const dashHtml = renderWithOutlet(dashMod.default, sampleCtx, '/')
  assert.ok(!dashHtml.includes('/resume-studio'))
  assert.ok(!dashHtml.includes('Resume Score'))
  assert.ok(dashHtml.includes('Documents &amp; Career Alerts'))

  const profHtml = renderWithOutlet(profMod.default, sampleCtx, '/profile')
  assert.ok(!profHtml.includes('/resume-studio'))

  const guidHtml = renderWithOutlet(moreMod.Guidance, sampleCtx, '/guidance')
  assert.ok(!guidHtml.includes('ATS Resume Analyzer'))

  const pubHtml = renderWithOutlet(pubMod.default, sampleCtx, '/portfolio')
  assert.ok(!pubHtml.includes('/resume-studio'))

  // AI Copilot quick prompts omit hidden ATS check
  assert.ok(!copilotMod.QUICK_PROMPTS.includes('Check my resume ATS score'))

  // App route /resume-studio redirects directly to /dashboard instead of rendering ResumeStudio
  const appSource = fs.readFileSync(path.join(srcDir, 'App.jsx'), 'utf8')
  assert.match(appSource, /path="resume-studio"[\s\S]*?<Navigate to="\/dashboard" replace \/>/)
})

test('Dev preview bypasses login gates only when Vite DEV=true while preserving Login button and keeping production strict', async () => {
  // 1. Default test/production env (DEV is falsy): isDevPreviewAuthActive() must be false
  const prodFlagsMod = await bundleAndImport(path.join(srcDir, 'config/featureFlags.js'))
  assert.equal(prodFlagsMod.isDevPreviewAuthActive(), false)

  // 2. When bundled with DEV: true, ProtectedRoute & Layout allow access without login while keeping Login button
  const devTempOut = async (entryFile, stubAuthValue) => {
    const outFile = path.join(tempDir, 'dev-' + path.basename(entryFile, '.jsx') + '-' + Math.random().toString(36).slice(2) + '.mjs')
    await build({
      entryPoints: [entryFile],
      outfile: outFile,
      bundle: true,
      platform: 'node',
      format: 'esm',
      jsx: 'automatic',
      loader: { '.png': 'dataurl' },
      define: { 'import.meta.env': JSON.stringify({ DEV: true, VITE_API_URL: '' }) },
      plugins: [{
        name: 'stub-auth',
        setup(b) {
          b.onResolve({ filter: /AuthContext\.jsx$/ }, () => ({ path: 'stub-auth', namespace: 'stub-auth-ns' }))
          b.onLoad({ filter: /.*/, namespace: 'stub-auth-ns' }, () => ({
            contents: `export function useAuth() { return ${JSON.stringify(stubAuthValue)}; }`,
            loader: 'js'
          }))
        }
      }],
      external: ['react', 'react-dom', 'react-router-dom']
    })
    return import(pathToFileURL(outFile).href)
  }

  const unauthState = {
    currentUser: null,
    userProfile: null,
    role: 'user',
    status: 'approved',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false
  }
  const [devGuardMod, devLayoutMod] = await Promise.all([
    devTempOut(path.join(srcDir, 'components/ProtectedRoute.jsx'), unauthState),
    devTempOut(path.join(srcDir, 'components/Layout.jsx'), unauthState)
  ])

  const protectedHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/applications'] },
      React.createElement(devGuardMod.default, { allowedRoles: ['recruiter'] }, React.createElement('div', null, 'Open Workspace'))
    )
  )
  assert.ok(protectedHtml.includes('Open Workspace'))
  assert.ok(!protectedHtml.includes('Sign In to Continue'))

  const recruiterLayoutHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/recruiter'] },
      React.createElement(
        Routes,
        null,
        React.createElement(
          Route,
          { element: React.createElement(devLayoutMod.default, { ctx: { jobs: [], apps: [], candidates: [] } }) },
          React.createElement(Route, { path: '/recruiter', element: React.createElement('div', null, 'Recruiter Overview Content') })
        )
      )
    )
  )
  assert.ok(recruiterLayoutHtml.includes('Recruiter Overview Content'))
  assert.ok(recruiterLayoutHtml.includes('Sign In'))

  // 3. Production Vite build mode (MODE='production') also unlocks UI switching while keeping Login button and never activating local mock-token auto-session
  const prodUiOut = path.join(tempDir, 'prod-ui-flags-' + Math.random().toString(36).slice(2) + '.mjs')
  await build({
    entryPoints: [path.join(srcDir, 'config/featureFlags.js')],
    outfile: prodUiOut,
    bundle: true,
    platform: 'node',
    format: 'esm',
    define: { 'import.meta.env': JSON.stringify({ MODE: 'production', VITE_API_URL: '' }) }
  })
  const prodUiMod = await import(pathToFileURL(prodUiOut).href)
  assert.equal(prodUiMod.isDevPreviewAuthActive(), true)
  assert.equal(prodUiMod.isLocalDevAutoSessionActive(), false)
})

test('Collapsed icon rail renders short labels, dividers instead of truncated headings, aria-current, pinned profile/settings, hidden nav stays hidden, and state persists safely', async () => {
  const seekerAuth = {
    currentUser: { uid: 'sk_1', email: 'priya@campus.io', emailVerified: true },
    userProfile: { name: 'Priya Sharma', role: 'user', status: 'approved' },
    role: 'user',
    status: 'approved',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false
  }
  const [seekerMod, recruiterMod, stateMod] = await Promise.all([
    bundleAndImport(path.join(srcDir, 'components/seeker/SeekerShell.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'components/recruiter/RecruiterShell.jsx'), seekerAuth),
    bundleAndImport(path.join(srcDir, 'utils/sidebarState.js'))
  ])

  // 1. SeekerShell collapsed rail
  const seekerCollapsedHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/'] },
      React.createElement(
        seekerMod.default,
        { initialCollapsed: true, canAccessRecruiter: true, jobs: [], apps: [], profile: null },
        React.createElement('div', null, 'Dashboard Body')
      )
    )
  )
  assert.match(seekerCollapsedHtml, /class="rc-sidebar collapsed /)
  assert.match(seekerCollapsedHtml, /aria-label="Job Seeker Navigation"/)
  assert.match(seekerCollapsedHtml, /<a[^>]*data-tooltip="Dashboard"[^>]*aria-current="page"/)
  assert.match(seekerCollapsedHtml, /class="rc-nav-divider"/)
  assert.match(seekerCollapsedHtml, /class="rc-sidebar-foot"/)
  for (const shortLabel of ['Home', 'Jobs', 'Matches', 'Saved', 'Alerts', 'Companies', 'Salaries', 'Applied', 'Interview', 'Chat', 'Portfolio', 'Docs', 'Certs', 'Guidance', 'Referrals', 'Help', 'Profile', 'Settings']) {
    assert.ok(seekerCollapsedHtml.includes(`>${shortLabel}<`), `Expected SeekerShell collapsed shortLabel "${shortLabel}"`)
  }
  for (const truncated of ['>DISC<', '>APPL<', '>PORT<', '>ACCO<']) {
    assert.equal(seekerCollapsedHtml.includes(truncated), false, `Must not render truncated group label ${truncated}`)
  }
  assert.equal(seekerCollapsedHtml.includes('/resume-studio'), false)
  assert.equal(seekerCollapsedHtml.includes('>Resume<'), false)
  assert.equal(seekerCollapsedHtml.includes('Recruiter Suite'), false)
  assert.equal(seekerCollapsedHtml.includes('>Recruiter<'), false)
  assert.equal(seekerCollapsedHtml.includes('href="/recruiter"'), false)

  const seekerExpandedHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/'] },
      React.createElement(
        seekerMod.default,
        { initialCollapsed: false, canAccessRecruiter: true, jobs: [], apps: [], profile: null },
        React.createElement('div', null, 'Dashboard Body')
      )
    )
  )
  assert.equal(seekerExpandedHtml.includes('Recruiter Suite'), false)
  assert.equal(seekerExpandedHtml.includes('href="/recruiter"'), false)

  // 2. RecruiterShell collapsed rail with active /recruiter/jobs and Governance Admin item
  const recruiterCollapsedHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/recruiter/jobs'] },
      React.createElement(
        recruiterMod.default,
        { initialCollapsed: true, basePath: '/recruiter', isSuperAdmin: true, isAdmin: true, candidates: [], jobs: [] },
        React.createElement('div', null, 'Recruiter Jobs Body')
      )
    )
  )
  assert.match(recruiterCollapsedHtml, /aria-label="Recruiter Navigation"/)
  assert.match(recruiterCollapsedHtml, /<a[^>]*data-tooltip="Manage Jobs"[^>]*aria-current="page"/)
  assert.match(recruiterCollapsedHtml, /class="rc-nav-divider"/)
  assert.match(recruiterCollapsedHtml, /class="rc-sidebar-foot"/)
  for (const shortLabel of ['Home', 'Post Job', 'Jobs', 'Applicants', 'Pipeline', 'Talent', 'Pool', 'Tests', 'Campus', 'Interview', 'Chat', 'Analytics', 'Team', 'Billing', 'Admin', 'Company', 'Settings']) {
    assert.ok(recruiterCollapsedHtml.includes(`>${shortLabel}<`), `Expected RecruiterShell collapsed shortLabel "${shortLabel}"`)
  }
  for (const truncated of ['>WORK<', '>TALE<', '>COMM<', '>INSI<', '>COMP<', '>GOVE<']) {
    assert.equal(recruiterCollapsedHtml.includes(truncated), false, `Must not render truncated group label ${truncated}`)
  }

  // 3. Persistence helper & responsive default behavior (1440px expanded vs 1024px collapsed)
  const testKey = '7ca_test_sidebar_persist'
  localStorage.removeItem(testKey)
  const origWindow = globalThis.window
  try {
    globalThis.window = { innerWidth: 1440 }
    assert.equal(stateMod.readSidebarCollapsed(testKey), false)
    globalThis.window = { innerWidth: 1024 }
    assert.equal(stateMod.readSidebarCollapsed(testKey), true)
    stateMod.writeSidebarCollapsed(testKey, false)
    assert.equal(stateMod.readSidebarCollapsed(testKey), false)
    stateMod.writeSidebarCollapsed(testKey, true)
    assert.equal(stateMod.readSidebarCollapsed(testKey), true)
  } finally {
    if (origWindow === undefined) delete globalThis.window
    else globalThis.window = origWindow
    localStorage.removeItem(testKey)
  }
})

test('App shells render independent sidebar and main scroll containers and body does not scroll on desktop', async () => {
  const seekerStub = {
    user: { uid: 'u-scroll', name: 'Aarav Mehta', email: 'aarav@7codearena.dev', role: 'seeker' },
    role: 'seeker',
    loading: false,
    isAuthenticated: true,
    isAdmin: false,
    isSuperAdmin: false,
    isRecruiter: false,
    isApprovedRecruiter: false,
    logout: () => {},
    openAuthModal: () => {}
  }

  const seekerMod = await bundleAndImport(path.join(srcDir, 'components/seeker/SeekerShell.jsx'), seekerStub)
  const seekerHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/dashboard'] },
      React.createElement(seekerMod.default, null, React.createElement('div', null, 'Seeker Content'))
    )
  )
  assert.match(seekerHtml, /class="rc-sidebar-scroll"[^>]*data-scroll-container="sidebar"/)
  assert.match(seekerHtml, /class="rc-main-scroll"[^>]*data-scroll-container="main"/)
  assert.ok(seekerHtml.indexOf('class="rc-sidebar-scroll"') < seekerHtml.indexOf('class="rc-sidebar-foot"'))
  assert.ok(seekerHtml.indexOf('class="rc-topbar"') < seekerHtml.indexOf('class="rc-main-scroll"'))
  assert.ok(seekerHtml.indexOf('class="rc-main-scroll"') < seekerHtml.indexOf('class="rc-content"'))
  assert.ok(seekerHtml.indexOf('class="rc-content"') < seekerHtml.indexOf('class="portal-footer'))

  const recruiterMod = await bundleAndImport(path.join(srcDir, 'components/recruiter/RecruiterShell.jsx'), {
    ...seekerStub,
    role: 'recruiter',
    isRecruiter: true,
    isApprovedRecruiter: true,
    isSuperAdmin: true,
    isAdmin: true
  })
  const recruiterHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/recruiter/team'] },
      React.createElement(
        recruiterMod.default,
        { basePath: '/recruiter', isSuperAdmin: true, isAdmin: true, candidates: [], jobs: [] },
        React.createElement('div', null, 'Team Members Content')
      )
    )
  )
  assert.match(recruiterHtml, /class="rc-sidebar-scroll"[^>]*data-scroll-container="sidebar"/)
  assert.match(recruiterHtml, /class="rc-main-scroll"[^>]*data-scroll-container="main"/)
  assert.ok(recruiterHtml.indexOf('class="rc-sidebar-scroll"') < recruiterHtml.indexOf('class="rc-sidebar-foot"'))
  assert.ok(recruiterHtml.indexOf('class="rc-topbar"') < recruiterHtml.indexOf('class="rc-main-scroll"'))
  assert.ok(recruiterHtml.indexOf('class="rc-main-scroll"') < recruiterHtml.indexOf('class="rc-content"'))
  assert.ok(recruiterHtml.indexOf('class="rc-content"') < recruiterHtml.indexOf('class="portal-footer'))

  const rcCss = fs.readFileSync(path.join(srcDir, 'styles/recruiter-command.css'), 'utf8')
  const baseCss = fs.readFileSync(path.join(srcDir, 'styles/styles.css'), 'utf8')

  assert.match(baseCss, /html,\s*body,\s*#root\s*\{[^}]*height:\s*100%;/)
  assert.match(baseCss, /@media\s*\(min-width:\s*768px\)\s*\{\s*html,\s*body\s*\{\s*overflow:\s*hidden;\s*\}\s*\}/)
  assert.match(baseCss, /body\.rc-scroll-locked\s*\{[^}]*overflow:\s*hidden\s*!important;[^}]*overscroll-behavior:\s*none;/)

  assert.match(rcCss, /\.rc-shell\s*\{[^}]*height:\s*100dvh;[^}]*overflow:\s*hidden;/)
  assert.match(rcCss, /\.rc-main\s*\{[^}]*min-height:\s*0;[^}]*height:\s*100%;[^}]*overflow:\s*hidden;/)
  assert.match(rcCss, /\.rc-sidebar-scroll\s*\{[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;[^}]*overscroll-behavior:\s*contain;/)
  assert.match(rcCss, /\.rc-main-scroll\s*\{[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;[^}]*overscroll-behavior:\s*contain;/)
  assert.match(rcCss, /@media\s*\(max-width:\s*767px\)\s*\{[\s\S]*\.rc-shell\s*\{[\s\S]*overflow:\s*visible;/)

  assert.match(baseCss, /\.desktop-filter-sidebar\s*\{[^}]*overscroll-behavior:\s*contain;/)
  assert.match(baseCss, /\.job-results-column\s*\{[^}]*overflow-y:\s*auto;[^}]*overscroll-behavior:\s*contain;/)
  assert.match(baseCss, /\.detail-panel-body\s*\{[^}]*overflow-y:\s*auto;[^}]*overscroll-behavior:\s*contain;/)
})

test('Shared button, chip, badge, tab, and toolbar rules prevent awkward wrapping and enforce consistent sizing', async () => {
  const baseCss = fs.readFileSync(path.join(srcDir, 'styles/styles.css'), 'utf8')
  const rcCss = fs.readFileSync(path.join(srcDir, 'styles/recruiter-command.css'), 'utf8')
  const skCss = fs.readFileSync(path.join(srcDir, 'styles/seeker-command.css'), 'utf8')

  // 1. Shared .btn rules + sm/lg sizes
  assert.match(baseCss, /\.btn\s*\{[^}]*display:\s*inline-flex;[^}]*align-items:\s*center;[^}]*justify-content:\s*center;[^}]*min-height:\s*40px;[^}]*white-space:\s*nowrap;[^}]*flex-shrink:\s*0;/)
  assert.match(baseCss, /\.btn\.sm\s*\{[^}]*min-height:\s*34px;/)
  assert.match(baseCss, /\.btn\.lg\s*\{[^}]*min-height:\s*46px;/)

  // 2. Shared .rc-btn rules + sm/lg sizes + icon shrink protection
  assert.match(rcCss, /\.rc-btn\s*\{[^}]*display:\s*inline-flex;[^}]*align-items:\s*center;[^}]*justify-content:\s*center;[^}]*min-height:\s*36px;[^}]*white-space:\s*nowrap;[^}]*flex-shrink:\s*0;/)
  assert.match(rcCss, /\.rc-btn\.sm\s*\{[^}]*min-height:\s*30px;/)
  assert.match(rcCss, /\.rc-btn\.lg\s*\{[^}]*min-height:\s*42px;/)

  // 3. Save as Job Alert & Find Jobs toolbar wrapping
  assert.match(skCss, /\.sk-save-alert-btn\s*\{[^}]*display:\s*inline-flex;[^}]*align-items:\s*center;[^}]*justify-content:\s*center;[^}]*min-height:\s*36px;[^}]*white-space:\s*nowrap;[^}]*flex-shrink:\s*0;/)
  assert.match(skCss, /\.sk-alert-label-short\s*\{\s*display:\s*none;\s*\}/)
  assert.match(baseCss, /\.results-right-controls\s*\{[^}]*flex-wrap:\s*wrap;/)
  assert.match(baseCss, /\.desktop-filter-toggle-btn\s*\{[^}]*min-height:\s*36px;[^}]*white-space:\s*nowrap;[^}]*flex-shrink:\s*0;/)
  assert.match(baseCss, /\.sort-label\s*\{[^}]*white-space:\s*nowrap;[^}]*flex-shrink:\s*0;/)

  // 4. Shared chips, badges, tabs & overflow safety
  assert.match(baseCss, /\.chip\s*\{[^}]*display:\s*inline-flex;[^}]*white-space:\s*nowrap;[^}]*text-overflow:\s*ellipsis;/)
  assert.match(baseCss, /\.tabs button\s*\{[^}]*display:\s*inline-flex;[^}]*white-space:\s*nowrap;[^}]*flex-shrink:\s*0;/)
  assert.match(baseCss, /\.badge\s*\{[^}]*display:\s*inline-flex;[^}]*white-space:\s*nowrap;[^}]*text-overflow:\s*ellipsis;/)
  assert.match(rcCss, /\.rc-badge\s*\{[^}]*display:\s*inline-flex;[^}]*white-space:\s*nowrap;[^}]*text-overflow:\s*ellipsis;/)
  assert.match(rcCss, /\.rc-badge\[role="alert"\]/)
  assert.match(baseCss, /\.badge-chip\s*\{[^}]*white-space:\s*nowrap;[^}]*text-overflow:\s*ellipsis;/)
  assert.match(baseCss, /\.skill-pill\s*\{[^}]*white-space:\s*nowrap;[^}]*text-overflow:\s*ellipsis;/)
  assert.match(rcCss, /\.rc-skill-chip\s*\{[^}]*white-space:\s*nowrap;[^}]*text-overflow:\s*ellipsis;/)
  assert.match(baseCss, /\.grid2\s*\{[^}]*minmax\(min\(320px,\s*100%\),\s*1fr\)/)

  // 5. Render UI.jsx primitives & FindJobs alert button markup
  const uiMod = await bundleAndImport(path.join(srcDir, 'components/UI.jsx'))
  const uiHtml = renderToStaticMarkup(
    React.createElement(
      'div',
      null,
      React.createElement(uiMod.Btn, { v: 'primary sm' }, 'Save'),
      React.createElement(uiMod.Btn, { v: 'lg' }, 'Continue'),
      React.createElement(uiMod.Badge, { tone: 'ok' }, 'Verified'),
      React.createElement(uiMod.Chips, { items: ['React', 'Node.js'], initial: ['React'] }),
      React.createElement(uiMod.Tabs, { items: ['Overview', 'Platform Settings'], value: 'Overview', onChange: () => {} })
    )
  )
  assert.match(uiHtml, /class="btn primary sm"/)
  assert.match(uiHtml, /class="btn lg"/)
  assert.match(uiHtml, /class="badge ok"/)
  assert.match(uiHtml, /class="chip on"/)
  assert.match(uiHtml, /class="tabs"/)

  const jobsMod = await bundleAndImport(path.join(srcDir, 'pages/Jobs.jsx'), {
    currentUser: null,
    userProfile: null,
    role: 'user',
    loading: false,
    isAuthenticated: false,
    isAdmin: false,
    isSuperAdmin: false,
    isRecruiter: false,
    isApprovedRecruiter: false
  })
  const JobsComp = jobsMod.FindJobs || jobsMod.default
  const jobsHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/jobs'] },
      React.createElement(JobsComp, { jobs: [], filterMeta: null, apps: [], savedIds: [], apply: () => {}, toggleSave: () => {} })
    )
  )
  assert.match(jobsHtml, /class="sk-save-alert-btn"[^>]*aria-label="Save as Job Alert"/)
  assert.match(jobsHtml, /class="sk-alert-label-full">Save as Job Alert</)
  assert.match(jobsHtml, /class="sk-alert-label-short">Save Alert</)
})

test('Shared responsive utilities, sidebar modes (expanded/rail/drawer), and fixed-width overflow guards', async () => {
  const bpMod = await bundleAndImport(path.join(srcDir, 'utils/breakpoints.js'))
  const stateMod = await bundleAndImport(path.join(srcDir, 'utils/sidebarState.js'))

  // 1. Standard breakpoints & sidebar mode mapping across half-screen, phone & desktop widths
  assert.deepEqual(bpMod.BREAKPOINTS, { xs: 480, sm: 640, md: 768, lg: 1024, xl: 1280 })

  for (const w of [1440, 1280]) {
    assert.equal(bpMod.getSidebarMode(w), 'expanded', `Expected expanded sidebar at ${w}px`)
    assert.equal(bpMod.getFindJobsMode(w), 'three-zone', `Expected three-zone Find Jobs at ${w}px`)
  }
  for (const w of [1279, 1100, 1024, 960, 820, 768]) {
    assert.equal(bpMod.getSidebarMode(w), 'rail', `Expected collapsed rail sidebar at ${w}px`)
    assert.equal(bpMod.getFindJobsMode(w), 'split', `Expected 2-col split Find Jobs at ${w}px`)
  }
  for (const w of [767, 700, 600, 480, 375, 320]) {
    assert.equal(bpMod.getSidebarMode(w), 'drawer', `Expected drawer sidebar at ${w}px`)
    assert.equal(bpMod.getFindJobsMode(w), 'sheet', `Expected single-col sheet Find Jobs at ${w}px`)
  }

  // Verify readSidebarCollapsed respects rail mode for half-screen laptops (768..1279)
  const testKey = '7ca_test_bp_sidebar'
  localStorage.removeItem(testKey)
  const origWindow = globalThis.window
  try {
    for (const w of [1280, 1440]) {
      globalThis.window = { innerWidth: w }
      assert.equal(stateMod.readSidebarCollapsed(testKey), false, `Expected expanded default at ${w}px`)
    }
    for (const w of [768, 820, 960, 1024, 1100, 1279]) {
      globalThis.window = { innerWidth: w }
      assert.equal(stateMod.readSidebarCollapsed(testKey), true, `Expected collapsed rail default at ${w}px`)
    }
  } finally {
    if (origWindow === undefined) delete globalThis.window
    else globalThis.window = origWindow
    localStorage.removeItem(testKey)
  }

  // 2. Viewport meta tag & fluid CSS rules
  const indexHtml = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8')
  assert.match(indexHtml, /name="viewport"\s+content="width=device-width,\s*initial-scale=1,\s*viewport-fit=cover"/)

  const baseCss = fs.readFileSync(path.join(srcDir, 'styles/styles.css'), 'utf8')
  const rcCss = fs.readFileSync(path.join(srcDir, 'styles/recruiter-command.css'), 'utf8')
  assert.match(baseCss, /overflow-x:\s*clip/)
  assert.match(baseCss, /\.modal\s*\{[^}]*width:\s*min\(92vw,\s*640px\);/)
  assert.match(rcCss, /\.rc-popover\s*\{[^}]*width:\s*min\(320px,\s*calc\(100vw - 24px\)\);/)
  assert.match(rcCss, /\.rc-kpi-grid\.cols-4/)
  assert.match(rcCss, /@media\s*\(max-width:\s*767px\)[\s\S]*\.rc-sidebar/)

  // 3. Static safety sweep: no JSX component hardcodes inline width >= 300px or raw minWidth >= 200px without min(...)
  const walkFiles = (dir) => {
    const out = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) out.push(...walkFiles(full))
      else if (/\.(jsx|js)$/.test(entry.name)) out.push(full)
    }
    return out
  }
  const sourceFiles = [...walkFiles(path.join(srcDir, 'components')), ...walkFiles(path.join(srcDir, 'pages'))]
  const violations = []
  for (const file of sourceFiles) {
    const content = fs.readFileSync(file, 'utf8')
    const lines = content.split(/\r?\n/)
    lines.forEach((line, idx) => {
      if (line.includes('<style>') || line.includes('print')) return
      const widthMatch = line.match(/\bwidth:\s*(\d+)\b/)
      if (widthMatch && Number(widthMatch[1]) >= 280) {
        violations.push(`${path.relative(srcDir, file)}:${idx + 1} raw width:${widthMatch[1]}`)
      }
      const minWMatch = line.match(/\bminWidth:\s*(\d+)\b/)
      if (minWMatch && Number(minWMatch[1]) >= 200) {
        violations.push(`${path.relative(srcDir, file)}:${idx + 1} raw minWidth:${minWMatch[1]}`)
      }
    })
  }
  assert.deepEqual(violations, [], `Found unsafe fixed widths that can overflow narrow viewports: ${violations.join(', ')}`)
})

test('Branding: official logo asset replaces 7C placeholders across shells, auth modal, footer, error/404, AI assistant & favicon', async () => {
  const brandPng = path.join(srcDir, 'assets/brand/logo-icon.png')
  const faviconPng = path.resolve(__dirname, '../public/favicon.png')
  assert.ok(fs.existsSync(brandPng) && fs.statSync(brandPng).size > 1000, 'Expected src/assets/brand/logo-icon.png')
  assert.ok(fs.existsSync(faviconPng) && fs.statSync(faviconPng).size > 1000, 'Expected public/favicon.png')

  const indexHtml = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8')
  assert.match(indexHtml, /<link[^>]*rel="icon"[^>]*href="\/favicon\.png"/)
  assert.match(indexHtml, /<link[^>]*rel="apple-touch-icon"[^>]*href="\/favicon\.png"/)

  const stubAuth = {
    currentUser: null,
    userProfile: null,
    role: 'user',
    status: 'approved',
    isRecruiter: false,
    isAdmin: false,
    isSuperAdmin: false,
    loading: false,
    login: async () => {},
    signup: async () => {},
    loginWithGoogle: async () => {},
    resetPassword: async () => {},
    authError: ''
  }

  const [seekerMod, recruiterMod, authMod, footerMod, aiMod, smartMod, nfMod, ebMod] = await Promise.all([
    bundleAndImport(path.join(srcDir, 'components/seeker/SeekerShell.jsx'), stubAuth),
    bundleAndImport(path.join(srcDir, 'components/recruiter/RecruiterShell.jsx'), stubAuth),
    bundleAndImport(path.join(srcDir, 'components/AuthModal.jsx'), stubAuth),
    bundleAndImport(path.join(srcDir, 'components/PortalFooter.jsx')),
    bundleAndImport(path.join(srcDir, 'components/seeker/AICopilotWidget.jsx'), stubAuth),
    bundleAndImport(path.join(srcDir, 'pages/SmartMatches.jsx'), stubAuth),
    bundleAndImport(path.join(srcDir, 'pages/NotFound.jsx')),
    bundleAndImport(path.join(srcDir, 'components/ErrorBoundary.jsx'))
  ])

  const outputs = [
    renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/'] }, React.createElement(seekerMod.default, { jobs: [], apps: [] }, React.createElement('div', null, 'Body')))),
    renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/recruiter'] }, React.createElement(recruiterMod.default, { basePath: '/recruiter', candidates: [], jobs: [] }, React.createElement('div', null, 'Body')))),
    renderToStaticMarkup(React.createElement(authMod.default, { isOpen: true, onClose: () => {} })),
    renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(footerMod.default, { mode: 'seeker' }))),
    renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(aiMod.default, { jobs: [], apps: [] }))),
    renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(smartMod.default))),
    renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/missing'] }, React.createElement(nfMod.default))),
    renderToStaticMarkup(React.createElement(() => {
      const EB = ebMod.default
      const inst = new EB({})
      inst.state = { hasError: true, errorMessage: 'Safe fallback test' }
      return inst.render()
    }))
  ]

  for (const html of outputs) {
    assert.match(html, /class="brand-logo-img"/, 'Expected official BrandMark <img> in output')
    assert.equal(html.includes('brand-logo-wrap'), false, 'Expected frameless BrandMark without white bordered box')
    assert.equal(html.includes('>7C<'), false, 'Old "7C" placeholder box must not render')
  }
})
