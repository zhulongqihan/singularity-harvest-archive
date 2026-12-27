import { createVitest } from 'vitest/node'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const cacheDir = fileURLToPath(new URL('../../../output/short-voyage/vite', import.meta.url))
const runner = await createVitest({
  root, config:false, watch:false, cache:false, include:['tests/**/*.case.ts'],
  maxWorkers:2, testTimeout:30000, fsModuleCachePath:cacheDir + '/modules',
}, {root, cacheDir})
try {
  await runner.start()
  if (!runner.state.getFiles().length || runner.state.getFailedFilepaths().length || runner.state.getUnhandledErrors().length)
    process.exitCode = 1
  if (!process.exitCode) {
    const cases = task => task.tasks ? task.tasks.flatMap(cases) : [task]
    const files = runner.state.getFiles().map(f=>({name:f.name,passed:cases(f).filter(t=>t.result?.state==='pass').length}))
    const passed = files.reduce((total,f)=>total+f.passed,0)
    if (!passed) throw Error('No test cases executed')
    writeFileSync(new URL('../../../output/short-voyage/unit.json',import.meta.url),
      JSON.stringify({passed,files},null,2)+'\n')
  }
} finally { await runner.close() }
