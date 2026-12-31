import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
export const email = 'platform@example.test',
  password = 'local-test-only-29!'
export async function start(port, production = false) {
  const dir = await mkdtemp(path.join(tmpdir(), 'neev-'))
  const config = path.join(dir, 'storage.json')
  await writeFile(
    config,
    JSON.stringify({
      alpha: { type: 'folder', directory: path.join(dir, 'a') },
      beta: { type: 'folder', directory: path.join(dir, 'b') },
    }),
  )
  const base = 'http://127.0.0.1:' + port
  const child = spawn(process.execPath, ['server/src/index.js'], {
    env: {
      ...process.env,
      STORAGE_FILE: config,
      PORT: String(port),
      DEMO_MODE: 'false',
      NODE_ENV: production ? 'production' : 'test',
      ADMIN_EMAIL: email,
      ADMIN_PASSWORD: password,
      DB_PATH: path.join(dir, 'data.db'),
      UPLOAD_DIR: path.join(dir, 'uploads'),
      ALLOWED_ORIGINS: production ? 'https://office.example.com' : base,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const ready = await Promise.race([once(child.stdout, 'data'), once(child, 'exit')])
  if (!String(ready[0]).includes('Neev API running')) throw Error('Server startup failed')
  let reader
  return {
    async reader() {
      reader = spawn(process.execPath, ['server/src/reader.js'], {
        env: {
          ...process.env,
          NODE_ENV: 'test',
          DEMO_MODE: 'false',
          READER_PORT: '4401',
          DB_PATH: path.join(dir, 'data.db'),
          UPLOAD_DIR: path.join(dir, 'uploads'),
        },
        stdio: ['ignore', 'pipe', 'inherit'],
      })
      const ready = await Promise.race([once(reader.stdout, 'data'), once(reader, 'exit')])
      if (!String(ready[0]).includes('reader ready')) throw Error('Reader startup failed')
      return 'http://127.0.0.1:4401'
    },
    base,
    dir,
    async close() {
      if (reader?.exitCode === null) {
        const done = once(reader, 'exit')
        reader.kill()
        await done
      }
      const exited = once(child, 'exit')
      child.kill()
      await exited
      await rm(dir, { recursive: true, force: true })
    },
  }
}
