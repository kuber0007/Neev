import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { transcodeCloudinary } from '../server/src/cloud-video.js'

async function fixture({ usage = 0, duration = 10, response = new Response(Buffer.alloc(64, 42)) } = {}, run) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'neev-cloud-video-'))
  const input = path.join(dir, 'input.mov'), destination = path.join(dir, 'out.mp4')
  await writeFile(input, 'mock video')
  const calls = []
  const cloud = {
    api: { usage: async () => ({ credits: { limit: 25, usage } }) },
    uploader: {
      upload: async (_file, options) => { calls.push(['upload', options]); return { public_id: options.public_id, duration, width: 1080, height: 720, version: 42 } },
      explicit: async (_id, options) => { calls.push(['explicit', options]); return {} },
      destroy: async (id, options) => { calls.push(['destroy', id, options]); return { result: 'ok' } },
    },
    url: (_id, options) => { calls.push(['url', options]); return 'https://res.cloudinary.com/test/video/authenticated/test.mp4' },
  }
  try { await run({ cloud, options: {cloud_name:'test',api_key:'test',api_secret:'test'}, input, destination,
    signal: new AbortController().signal, fetcher: async () => response, checkFile: async () => true }, calls) }
  finally { await rm(dir, { recursive: true, force: true }) }
}
test('private conversion creates a local copy, signs retrieval, and removes temporary asset', async () => {
  await fixture({}, async (args, calls) => {
    await transcodeCloudinary(args)
    assert.equal((await readFile(args.destination)).length, 64)
    assert.equal(calls[0][1].type, 'authenticated')
    assert.equal(calls[1][1].eager_async, true)
    assert.equal(calls[2][1].sign_url, true)
    assert.equal(calls[0][1].public_id, calls[3][1])
  })
})
test('near-quota blocks upload without consuming more video processing', async () => {
  await fixture({usage:22}, async (args, calls) => {
    await assert.rejects(transcodeCloudinary(args), /free Cloudinary allowance/)
    assert.equal(calls.length, 0)
  })
})
test('overlong clip is rejected and temporary upload deleted', async () => {
  await fixture({duration:181}, async (args, calls) => {
    await assert.rejects(transcodeCloudinary(args), /3 minutes/)
    assert.equal(calls[1][0], 'destroy')
  })
})
test('oversize response rejected and temporary upload deleted', async () => {
  await fixture({response:new Response(Buffer.alloc(1), {headers:{'content-length':String(51*1024*1024)}})}, async (args, calls) => {
    await assert.rejects(transcodeCloudinary(args), /50 MiB/)
    assert.equal(calls.at(-1)[0], 'destroy')
  })
})
