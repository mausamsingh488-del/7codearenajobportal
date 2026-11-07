import fs from 'node:fs'
import path from 'node:path'

const dir = 'C:/Users/Mausam/.gemini/antigravity/scratch/codearena/job-seeker/src/pages/recruiter'

for (const file of fs.readdirSync(dir)) {
  if (file.endsWith('.jsx')) {
    const p = path.join(dir, file)
    let content = fs.readFileSync(p, 'utf8')
    content = content.replaceAll("from '../components/ui.jsx'", "from '../../components/ui.jsx'")
    content = content.replaceAll("from '../data.js'", "from '../../recruiterData.js'")
    content = content.replaceAll("from '../api.js'", "from '../../api.js'")
    fs.writeFileSync(p, content, 'utf8')
    console.log('Fixed imports in', file)
  }
}

