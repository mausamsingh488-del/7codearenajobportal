import { Router } from 'express'
import { getPublicCompanies, getPublicCompanyBySlug } from '../controllers/companyPublicController.js'

const router = Router()

router.get('/', getPublicCompanies)
router.get('/:slug', getPublicCompanyBySlug)

export default router
