if (process.env.NODE_ENV === 'production') throw Error('Demo is local only')
Object.assign(process.env, {
  NODE_ENV: 'development',
  STORAGE_FILE: '',
  DEMO_MODE: 'true',
  DB_PATH: './data/demo.sqlite',
  UPLOAD_DIR: './uploads/demo',
  PORT: '4100',
  ALLOWED_ORIGINS: 'http://localhost:4100,http://127.0.0.1:4100,http://127.0.0.1:5180,http://localhost:5180',
})
await import('./server/src/index.js')
