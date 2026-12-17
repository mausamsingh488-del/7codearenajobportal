import express from 'express'
import * as jobController from '../controllers/jobController.js'
import * as jobApplicationController from '../controllers/jobApplicationController.js'
import adminMiddleware from '../middlewares/adminMiddleware.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import upload from '../middlewares/uploadMiddleware.js'

const jobRouter = express.Router()

// =====================================================
// Public / User Routes
// =====================================================

jobRouter.get('/getalljobs', jobController.getAllJobsMain)
jobRouter.get('/featured', userMiddleware, jobController.getFeaturedJobs)
jobRouter.get('/recommended', userMiddleware, jobController.getRecommendedJobs)
jobRouter.get('/search', userMiddleware, jobController.searchJobsMain)
jobRouter.get('/details/:id', userMiddleware, jobController.getJobDetailsMain)
jobRouter.get('/similar/:id', userMiddleware, jobController.getSimilarJobs)
jobRouter.get('/applied', userMiddleware, jobApplicationController.getAppliedJobs)
jobRouter.get('/saved', userMiddleware, jobController.getSavedJobsMain)
jobRouter.get('/referrals', userMiddleware, jobController.getReferralJobs)

jobRouter.post(
  '/apply/:id',
  userMiddleware,
  upload.fields([
    { name: 'resume', maxCount: 1 },
    { name: 'currentPhoto', maxCount: 1 }
  ]),
  (req, res, next) => {
    req.body = { ...(req.body || {}), jobId: req.params.id }
    return jobApplicationController.applyForJob(req, res, next)
  }
)

jobRouter.post('/save/:id', userMiddleware, jobController.saveJobMain)
jobRouter.delete('/unsave/:id', userMiddleware, jobController.unsaveJobMain)
jobRouter.get('/validate-battle-level/:jobId', userMiddleware, jobController.validateBattleArenaLevel)

// =====================================================
// Admin Routes
// =====================================================

jobRouter.get('/admin/getalljobs', adminMiddleware, jobController.getAllJobsForAdmin)
jobRouter.get('/admin/analytics', adminMiddleware, jobController.getAllJobsAnalytics)
jobRouter.get('/admin/analytics/:jobId', adminMiddleware, jobController.getJobAnalytics)

jobRouter.post('/create', adminMiddleware, requirePermission('job:create'), jobController.createJob)
jobRouter.put('/update/:jobId', adminMiddleware, requirePermission('job:update'), jobController.updateJob)
jobRouter.delete('/delete/:jobId', adminMiddleware, requirePermission('job:delete'), jobController.deleteJob)
jobRouter.patch('/open/:id', adminMiddleware, requirePermission('job:update'), jobController.openJob)
jobRouter.patch('/close/:id', adminMiddleware, requirePermission('job:update'), jobController.closeJob)

// Single Job ID (placed after static prefixes)
jobRouter.get('/:jobId', userMiddleware, jobController.getJobDetailsMain)

export default jobRouter
