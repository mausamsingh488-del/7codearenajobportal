import { Application, Interview, Job } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { cleanAll, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'
import { sameId } from './storageService.js'

/**
 * Safely preserves historical Applications and Interviews when a Job posting is deleted
 * by marking them `isOrphaned: true` and recording job snapshot details without deleting records.
 */
export async function markOrphansForDeletedJob(job) {
  if (!job) return { applicationsFlagged: 0, interviewsFlagged: 0 }
  const jobId = job.id ?? job._id
  if (jobId === undefined || jobId === null) {
    return { applicationsFlagged: 0, interviewsFlagged: 0 }
  }

  const nowIso = new Date().toISOString()
  const preservedNext = 'Job posting was removed by employer/admin (historical record preserved)'
  const matchKeys = new Set([String(jobId)])
  if (job._id !== undefined && job._id !== null) matchKeys.add(String(job._id))

  let applicationsFlagged = 0
  let interviewsFlagged = 0
  const affectedAppIds = new Set()

  if (isConnected) {
    try {
      const idVals = [...matchKeys].flatMap((v) => (/^\d+$/.test(v) ? [Number(v), v] : [v]))
      const matchedApps = cleanAll(
        await Application.find({ $or: [{ jobId: { $in: idVals } }, { job: { $in: idVals } }] }).lean()
      )
      for (const a of matchedApps) {
        if (a.id !== undefined) affectedAppIds.add(String(a.id))
        if (a._id !== undefined) affectedAppIds.add(String(a._id))
      }

      const appRes = await Application.updateMany(
        { $or: [{ jobId: { $in: idVals } }, { job: { $in: idVals } }] },
        {
          $set: {
            isOrphaned: true,
            jobDeleted: true,
            jobDeletedAt: nowIso,
            next: preservedNext
          }
        },
        { strict: false }
      )
      applicationsFlagged = Number(appRes?.modifiedCount || matchedApps.length || 0)

      if (affectedAppIds.size > 0) {
        const appIdVals = [...affectedAppIds].flatMap((v) => (/^\d+$/.test(v) ? [Number(v), v] : [v]))
        const intRes = await Interview.updateMany(
          { applicationId: { $in: appIdVals } },
          { $set: { isOrphaned: true, jobDeleted: true } },
          { strict: false }
        )
        interviewsFlagged = Number(intRes?.modifiedCount || 0)
      }
      return { applicationsFlagged, interviewsFlagged }
    } catch {}
  }

  const localApps = getLocalCollection('applications')
  const updatedApps = localApps.map((app) => {
    const appJobKey = String(app.jobId ?? app.job ?? '')
    if (!matchKeys.has(appJobKey)) return app
    applicationsFlagged += 1
    if (app.id !== undefined && app.id !== null) affectedAppIds.add(String(app.id))
    return {
      ...app,
      isOrphaned: true,
      jobDeleted: true,
      jobDeletedAt: nowIso,
      next: preservedNext
    }
  })
  if (applicationsFlagged > 0) {
    saveLocalCollection('applications', updatedApps)
  }

  if (affectedAppIds.size > 0) {
    const localInterviews = getLocalCollection('interviews')
    const updatedInterviews = localInterviews.map((item) => {
      if (!item.applicationId || !affectedAppIds.has(String(item.applicationId))) return item
      interviewsFlagged += 1
      return { ...item, isOrphaned: true, jobDeleted: true }
    })
    if (interviewsFlagged > 0) {
      saveLocalCollection('interviews', updatedInterviews)
    }
  }

  return { applicationsFlagged, interviewsFlagged }
}

/**
 * Scans applications to flag any referencing non-existent jobs without deleting records.
 */
export async function scanAndFlagOrphanedApplications({ dryRun = false } = {}) {
  let jobs = []
  let apps = []
  if (isConnected) {
    try {
      jobs = cleanAll(await Job.find().lean())
      apps = cleanAll(await Application.find().lean())
    } catch {
      jobs = getLocalCollection('jobs')
      apps = getLocalCollection('applications')
    }
  } else {
    jobs = getLocalCollection('jobs')
    apps = getLocalCollection('applications')
  }

  const jobKeys = new Set()
  for (const j of jobs) {
    if (j.id !== undefined && j.id !== null) jobKeys.add(String(j.id))
    if (j._id !== undefined && j._id !== null) jobKeys.add(String(j._id))
  }

  let flagged = 0
  const nowIso = new Date().toISOString()

  if (isConnected) {
    for (const app of apps) {
      const jKey = String(app.jobId ?? app.job ?? '')
      if (jKey && !jobKeys.has(jKey) && !app.isOrphaned) {
        flagged += 1
        if (!dryRun) {
          await Application.updateOne(
            { id: app.id },
            { $set: { isOrphaned: true, jobDeleted: true, jobDeletedAt: app.jobDeletedAt || nowIso } },
            { strict: false }
          )
        }
      }
    }
    return { scanned: apps.length, orphansFlagged: flagged }
  }

  const nextLocal = apps.map((app) => {
    const jKey = String(app.jobId ?? app.job ?? '')
    if (jKey && !jobKeys.has(jKey) && !app.isOrphaned) {
      flagged += 1
      return dryRun ? app : { ...app, isOrphaned: true, jobDeleted: true, jobDeletedAt: app.jobDeletedAt || nowIso }
    }
    return app
  })
  if (!dryRun && flagged > 0) {
    saveLocalCollection('applications', nextLocal)
  }
  return { scanned: apps.length, orphansFlagged: flagged }
}
