import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { createPresignedPost } from '@aws-sdk/s3-presigned-post'
import { configuredStores, makeClient, prepareBucket, ORIGIN, CORS_RULES } from './stores.mjs'

const MB = 1024 * 1024
const LIMIT = 10 * MB
const EXPIRY_S = 600
const ORG = randomUUID()

const files = {
  small: randomBytes(300 * 1024),
  nine: randomBytes(9 * MB),
  eleven: randomBytes(11 * MB)
}
const sha = (buf) => createHash('sha256').update(buf).digest('hex')

const page = await readFile(new URL('./page.html', import.meta.url), 'utf8')
const server = createServer((req, res) => {
  if (req.url === '/') {
    res.writeHead(200, { 'content-type': 'text/html' }).end(page)
  } else if (req.url.startsWith('/files/')) {
    const f = files[req.url.slice(7)]
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': f.length }).end(f)
  } else res.writeHead(404).end()
})
await new Promise((r) => server.listen(5173, 'localhost', r))

const browser = await chromium.launch()
const rows = []
const record = (store, check, expected, actual, pass, note = '') => {
  rows.push({ store, check, expected, actual, pass, note })
  console.log(`${pass ? 'PASS' : 'FAIL'} [${store}] ${check}: expected ${expected}, got ${actual} ${note}`)
}
const newKey = () => `org/${ORG}/evidence/${randomUUID()}/original`

async function nodePut(url, body, contentType, extraHeaders = {}) {
  const res = await fetch(url, { method: 'PUT', body, headers: { 'content-type': contentType, ...extraHeaders } })
  const text = await res.text()
  return { status: res.status, text: text.slice(0, 160).replace(/\s+/g, ' ') }
}

async function signPut(client, store, key, size, contentType, extra = {}) {
  const cmd = new PutObjectCommand({ Bucket: store.bucket, Key: key, ContentLength: size, ContentType: contentType, ...extra })
  return getSignedUrl(client, cmd, { expiresIn: EXPIRY_S, signableHeaders: new Set(['content-type', 'content-length']) })
}

async function streamHash(client, store, key) {
  const head = await client.send(new HeadObjectCommand({ Bucket: store.bucket, Key: key }))
  const obj = await client.send(new GetObjectCommand({ Bucket: store.bucket, Key: key }))
  const h = createHash('sha256')
  let n = 0
  for await (const chunk of obj.Body) {
    h.update(chunk)
    n += chunk.length
  }
  return { size: head.ContentLength, type: head.ContentType, streamed: n, sha256: h.digest('hex') }
}

async function runStore(store) {
  const s = store.name
  const client = makeClient(store)
  const info = { name: s }
  const cors = await prepareBucket(client, store)
  info.corsReadback = cors

  const ctx = await browser.newContext()
  const pg = await ctx.newPage()
  const seen = []
  pg.on('request', (r) => { if (r.url().startsWith(store.endpoint)) seen.push({ method: r.method(), url: r.url().split('?')[0] }) })
  const preflights = []
  const cdp = await ctx.newCDPSession(pg)
  await cdp.send('Network.enable')
  const preflightIds = new Map()
  cdp.on('Network.requestWillBeSent', (e) => {
    if (e.request.method === 'OPTIONS' && e.request.url.startsWith(store.endpoint)) preflightIds.set(e.requestId, e.timestamp)
  })
  cdp.on('Network.responseReceived', (e) => {
    if (!preflightIds.has(e.requestId)) return
    const h = Object.fromEntries(Object.entries(e.response.headers).map(([k, v]) => [k.toLowerCase(), v]))
    preflights.push({ status: e.response.status, ms: Math.round((e.timestamp - preflightIds.get(e.requestId)) * 1000), allowOrigin: h['access-control-allow-origin'], allowMethods: h['access-control-allow-methods'], allowHeaders: h['access-control-allow-headers'], maxAge: h['access-control-max-age'] })
  })
  await pg.goto(ORIGIN + '/')

  const key9 = newKey()
  const url9 = await signPut(client, store, key9, files.nine.length, 'image/jpeg')
  const signed = new URL(url9).searchParams.get('X-Amz-SignedHeaders')
  info.signedHeaders = signed
  record(s, 'SignedHeaders include content-length+content-type', 'yes', signed, /content-length/.test(signed) && /content-type/.test(signed))
  record(s, 'expiry in URL', String(EXPIRY_S), new URL(url9).searchParams.get('X-Amz-Expires'), new URL(url9).searchParams.get('X-Amz-Expires') === String(EXPIRY_S))

  // Browser: 9 MB PUT, exact size and type
  const r9 = await pg.evaluate(([u, t]) => window.putFile(u, 'nine', t), [url9, 'image/jpeg'])
  record(s, 'browser PUT 9 MB, exact length+type', '200', r9.status, r9.status === 200, `${r9.ms} ms ${r9.error ?? ''}`)
  info.put9Ms = r9.ms
  await new Promise((r) => setTimeout(r, 200))
  info.preflightPut = preflights[0] ?? null
  record(s, 'CORS preflight OPTIONS seen and 2xx', '2xx', preflights[0]?.status ?? 'none', preflights[0]?.status >= 200 && preflights[0]?.status < 300, JSON.stringify(preflights[0]))
  const verify = await streamHash(client, store, key9)
  record(s, 'HEAD size + streamed sha256 equals sent', 'match', `${verify.size}/${verify.type}`, verify.size === files.nine.length && verify.type === 'image/jpeg' && verify.sha256 === sha(files.nine) && verify.streamed === verify.size)

  // Browser: 11 MB body against URL signed for 9 MB (storage must refuse a size mismatch)
  const keyBig = newKey()
  const rBig = await pg.evaluate(([u, t]) => window.putFile(u, 'eleven', t), [await signPut(client, store, keyBig, files.nine.length, 'image/jpeg'), 'image/jpeg'])
  record(s, 'browser PUT 11 MB to URL signed for 9 MB', 'rejected', rBig.status || rBig.error?.slice(0, 40), !rBig.ok, `${rBig.ms} ms`)
  const leftover = await client.send(new HeadObjectCommand({ Bucket: store.bucket, Key: keyBig })).then(() => 'exists', (e) => e.$metadata?.httpStatusCode ?? e.name)
  record(s, 'no object left after the rejected 11 MB PUT (HEAD)', '404', leftover, leftover === 404)
  // Browser: smaller body than declared
  const rSmall = await pg.evaluate(([u, t]) => window.putFile(u, 'small', t), [await signPut(client, store, newKey(), files.nine.length, 'image/jpeg'), 'image/jpeg'])
  record(s, 'browser PUT 300 KB to URL signed for 9 MB', 'rejected', rSmall.status || rSmall.error?.slice(0, 40), !rSmall.ok)
  // Server signs 11 MB: nothing in storage stops it
  const key11 = newKey()
  const r11signed = await pg.evaluate(([u, t]) => window.putFile(u, 'eleven', t), [await signPut(client, store, key11, files.eleven.length, 'image/jpeg'), 'image/jpeg'])
  record(s, 'browser PUT 11 MB to URL signed for 11 MB (server did not cap)', '200 (cap is the server\'s job, EVD-004)', r11signed.status, r11signed.status === 200)
  // wrong content type
  const rType = await pg.evaluate(([u, t]) => window.putFile(u, 'nine', t), [await signPut(client, store, newKey(), files.nine.length, 'image/jpeg'), 'application/pdf'])
  record(s, 'browser PUT with wrong Content-Type', 'rejected', rType.status || rType.error?.slice(0, 40), !rType.ok)
  // wrong origin
  const ctx2 = await browser.newContext()
  const bad = await ctx2.newPage()
  await bad.route('http://evil.localhost:5174/', (route) => route.fulfill({ contentType: 'text/html', body: page }))
  await bad.route('http://evil.localhost:5174/files/*', (route) => route.fulfill({ contentType: 'application/octet-stream', body: files.small, headers: { 'access-control-allow-origin': '*' } }))
  await bad.goto('http://evil.localhost:5174/')
  const rOrigin = await bad.evaluate(([u, t]) => window.putFile(u, 'small', t), [await signPut(client, store, newKey(), files.small.length, 'image/jpeg'), 'image/jpeg'])
  record(s, 'browser PUT from a non-allowed origin', 'blocked by CORS', rOrigin.status || rOrigin.error?.slice(0, 40), !rOrigin.ok)
  await ctx2.close()

  // Node-level, stricter probes
  const keyN = newKey()
  const urlN = await signPut(client, store, keyN, files.small.length, 'image/jpeg')
  const nOk = await nodePut(urlN, files.small, 'image/jpeg')
  record(s, 'node PUT exact', '200', nOk.status, nOk.status === 200)
  const nNoType = await nodePut(await signPut(client, store, newKey(), files.small.length, 'image/jpeg'), files.small, 'image/png')
  record(s, 'node PUT with other Content-Type', '403', nNoType.status, nNoType.status === 403, nNoType.text)

  // Overwrite of the same key (immutability is ours; storage allows it)
  const again = await nodePut(await signPut(client, store, keyN, files.small.length, 'image/jpeg'), files.small, 'image/jpeg')
  record(s, 'second PUT to same key (overwrite)', 'allowed by storage (immutability is ours)', again.status, again.status === 200)

  // Write-once: If-None-Match: * signed into the URL
  const keyOnce = newKey()
  const signOnce = () => getSignedUrl(client, new PutObjectCommand({ Bucket: store.bucket, Key: keyOnce, ContentLength: files.small.length, ContentType: 'image/jpeg', IfNoneMatch: '*' }), { expiresIn: EXPIRY_S, signableHeaders: new Set(['content-type', 'content-length']), unhoistableHeaders: new Set(['if-none-match']) })
  const once1 = await nodePut(await signOnce(), files.small, 'image/jpeg', { 'if-none-match': '*' })
  const once2 = await nodePut(await signOnce(), files.small, 'image/jpeg', { 'if-none-match': '*' })
  record(s, 'write-once: first PUT with If-None-Match: *', '200', once1.status, once1.status === 200, once1.text)
  record(s, 'write-once: second PUT to same key with If-None-Match: *', '412', once2.status, once2.status === 412, once2.text)
  // Expiry: 2 s URL
  const shortUrl = await getSignedUrl(client, new PutObjectCommand({ Bucket: store.bucket, Key: newKey(), ContentLength: files.small.length, ContentType: 'image/jpeg' }), { expiresIn: 2, signableHeaders: new Set(['content-type', 'content-length']) })
  await new Promise((r) => setTimeout(r, 4000))
  const expired = await nodePut(shortUrl, files.small, 'image/jpeg')
  record(s, 'PUT after expiry (2 s URL, waited 4 s)', '4xx', expired.status, expired.status >= 400 && expired.status < 500, expired.text)

  // Flexible hash: storage-verified SHA-256 on upload
  const cs = createHash('sha256').update(files.small).digest('base64')
  const urlCs = await getSignedUrl(client, new PutObjectCommand({ Bucket: store.bucket, Key: newKey(), ContentLength: files.small.length, ContentType: 'image/jpeg', ChecksumSHA256: cs }), { expiresIn: EXPIRY_S, signableHeaders: new Set(['content-type', 'content-length']), unhoistableHeaders: new Set(['x-amz-checksum-sha256']) })
  const csGood = await nodePut(urlCs, files.small, 'image/jpeg', { 'x-amz-checksum-sha256': cs })
  record(s, 'PUT with x-amz-checksum-sha256 (correct)', '200', csGood.status, csGood.status === 200, csGood.text)
  const wrong = randomBytes(files.small.length)
  const csBad = await nodePut(await getSignedUrl(client, new PutObjectCommand({ Bucket: store.bucket, Key: newKey(), ContentLength: files.small.length, ContentType: 'image/jpeg', ChecksumSHA256: cs }), { expiresIn: EXPIRY_S, signableHeaders: new Set(['content-type', 'content-length']), unhoistableHeaders: new Set(['x-amz-checksum-sha256']) }), wrong, 'image/jpeg', { 'x-amz-checksum-sha256': cs })
  record(s, 'PUT with x-amz-checksum-sha256 but different bytes', 'rejected (400)', csBad.status, csBad.status >= 400, csBad.text)

  // Presigned POST policy
  const postKey = newKey()
  const makePost = (size = LIMIT, type = 'image/jpeg', key = postKey) =>
    createPresignedPost(client, {
      Bucket: store.bucket,
      Key: key,
      Expires: EXPIRY_S,
      Fields: { 'Content-Type': type },
      Conditions: [['content-length-range', 1, size], ['eq', '$Content-Type', type]]
    })
  try {
    const p = await makePost()
    const ok = await pg.evaluate(([post, t]) => window.postFile(post, 'nine', t), [p, 'image/jpeg'])
    record(s, 'browser POST policy 9 MB (range 1..10 MB)', '2xx', ok.status || ok.error?.slice(0, 50), ok.ok, `${ok.ms} ms ${ok.body ?? ''}`)
    const v = ok.ok ? await streamHash(client, store, postKey) : null
    record(s, 'POST: stored object hash matches', 'match', v ? 'checked' : 'n/a', !!v && v.sha256 === sha(files.nine))
    const big = await pg.evaluate(([post, t]) => window.postFile(post, 'eleven', t), [await makePost(LIMIT, 'image/jpeg', newKey()), 'image/jpeg'])
    record(s, 'browser POST policy 11 MB (range 1..10 MB)', '4xx EntityTooLarge', big.status || big.error?.slice(0, 50), !big.ok, big.body ?? '')
    const p2 = await makePost(LIMIT, 'image/jpeg', newKey())
    const wt = await pg.evaluate(([post]) => window.postFile({ ...post, fields: { ...post.fields, 'Content-Type': 'application/pdf' } }, 'small', 'application/pdf'), [p2])
    record(s, 'browser POST policy wrong Content-Type', '4xx', wt.status || wt.error?.slice(0, 50), !wt.ok, wt.body ?? '')
  } catch (e) {
    record(s, 'presigned POST policy', 'works', `error ${e.message}`.slice(0, 80), false)
  }

  // GET: private bucket, presigned GET, short expiry
  const anon = await fetch(`${store.endpoint}/${store.bucket}/${key9}`)
  const anonStatus = anon.status
  record(s, 'unauthenticated GET of object', '403', anonStatus, anonStatus === 403 || anonStatus === 401)
  const getUrl = await getSignedUrl(client, new GetObjectCommand({ Bucket: store.bucket, Key: key9, ResponseContentDisposition: 'attachment; filename="photo.jpg"' }), { expiresIn: 3 })
  const g1 = await pg.evaluate((u) => window.getUrl(u), getUrl)
  record(s, 'browser presigned GET (3 s expiry), fresh', '200 + 9 MB', `${g1.status} ${g1.size}`, g1.status === 200 && g1.size === files.nine.length)
  const g1h = await fetch(getUrl)
  record(s, 'response-content-disposition honoured', 'attachment...', g1h.headers.get('content-disposition'), /attachment/.test(g1h.headers.get('content-disposition') ?? ''))
  await g1h.arrayBuffer()
  const other = `org/${randomUUID()}/evidence/x/original`
  const crossGet = await fetch(getUrl.replace(encodeURI(key9), encodeURI(other)))
  record(s, 'presigned GET with key swapped to another org prefix', '403', crossGet.status, crossGet.status === 403)
  await new Promise((r) => setTimeout(r, 4500))
  const g2 = await fetch(getUrl)
  record(s, 'presigned GET after expiry', '4xx', g2.status, g2.status >= 400 && g2.status < 500)

  info.requestsSeen = seen.length
  info.preflights = preflights.length
  for (const k of rows.filter((r) => r.store === s).length ? [] : []) void k
  await ctx.close()
  return info
}

const infos = []
for (const store of configuredStores()) {
  try {
    infos.push(await runStore(store))
  } catch (e) {
    console.error(`[${store.name}] aborted:`, e)
    record(store.name, 'run', 'completes', e.message.slice(0, 100), false)
  }
}
await browser.close()
server.close()
await mkdir(new URL('./results/', import.meta.url), { recursive: true })
await writeFile(new URL('./results/results.json', import.meta.url), JSON.stringify({ at: new Date().toISOString(), infos, rows }, null, 2))
const fails = rows.filter((r) => !r.pass)
console.log(`\n${rows.length - fails.length}/${rows.length} checks met expectation`)
void CORS_RULES
process.exit(0)
