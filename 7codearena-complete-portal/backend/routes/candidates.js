import { Router } from 'express'
import { getCandidates, getCandidateById, updateCandidate } from '../controllers/candidateController.js'

const router = Router()

router.get('/', getCandidates)
router.get('/:id(\\d+)', getCandidateById)
router.put('/:id(\\d+)', updateCandidate)
router.patch('/:id(\\d+)', updateCandidate)

export default router
