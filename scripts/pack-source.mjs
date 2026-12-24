// Runs before every build: packs this site's own source code into .site-code/site-code.zip, so Admin → Backup and the
// PC backup script can save exactly the code that is live. The zip is only served by /api/admin/backup (super admin or
// backup key); it is not in public/. No environment files or keys are packed.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import JSZip from 'jszip'

const SKIP = new Set(['node_modules', '.git', '.next', '.vercel', '.site-code', 'out', '.turbo', '.DS_Store'])
const zip = new JSZip()
let files = 0
const walk = dir => {
  for (const e of readdirSync(dir || '.', { withFileTypes: true })) {
    if (SKIP.has(e.name) || (e.name.startsWith('.env') && e.name !== '.env.example')) continue
    const path = dir ? join(dir, e.name) : e.name
    if (e.isDirectory()) walk(path)
    else if (e.isFile()) { zip.file(`vantage/${path.replaceAll('\\', '/')}`, readFileSync(path)); files++ }
  }
}
walk('')
mkdirSync('.site-code', { recursive: true })
writeFileSync('.site-code/site-code.zip', await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
console.log(`Packed ${files} source files for the backup`)
