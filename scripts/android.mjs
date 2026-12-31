import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const windows = process.platform === 'win32'
const cmd = windows ? 'cmd.exe' : 'sh'
const args = windows ? ['/d', '/c', 'gradlew.bat', 'assembleDebug'] : ['./gradlew', 'assembleDebug']
const result = spawnSync(cmd, args, {
  cwd: fileURLToPath(new URL('../android/', import.meta.url)),
  stdio: 'inherit',
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
