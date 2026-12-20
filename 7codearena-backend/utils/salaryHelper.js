/**
 * Salary normalization helpers for job filtering and salary insights.
 */

export function getAnnualSalaryNumber(job) {
  if (!job) return 0
  if (typeof job.salaryMax === 'number' && job.salaryMax > 0) return job.salaryMax
  if (typeof job.salaryMin === 'number' && job.salaryMin > 0) return job.salaryMin
  if (typeof job.stipendAmount === 'number' && job.stipendAmount > 0) return job.stipendAmount * 12

  const payText = String(job.pay || '').toLowerCase()
  if (payText.includes('lpa')) {
    const match = payText.match(/(\d+(?:\.\d+)?)/g)
    if (match) {
      return Math.max(...match.map(Number)) * 100000
    }
  }

  if (payText.includes('/month') || payText.includes('month') || payText.includes('/mo')) {
    const match = payText.replace(/,/g, '').match(/(\d+)/g)
    if (match) {
      return Math.max(...match.map(Number)) * 12
    }
  }

  return 0
}

export function formatJobPaySummary(body = {}) {
  if (body.pay || body.salary) return body.pay || body.salary
  const minVal = Number(body.salaryMin || 0)
  const maxVal = Number(body.salaryMax || 0)
  if (!minVal && !maxVal) return 'Competitive'
  return `₹${Math.round(minVal / 100000)}–${Math.round((maxVal || minVal) / 100000)} LPA`
}
