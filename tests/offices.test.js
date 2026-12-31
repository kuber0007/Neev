import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { access, readFile } from 'node:fs/promises'
import { start, email, password } from './harness.js'
import { visitOptions } from '../src/lib/time.js'
test('admin edits and permanently deletes exactly one office with its assets and records', async t => {
  const app = await start(4403)
  t.after(() => app.close())
  function browser() {
    let cookie = ''
    return async (method, route, expected, body, key) => {
      const multi = body instanceof FormData
      const res = await fetch(app.base + '/api/' + route, {
        method, headers: { cookie, origin: app.base, 'X-Neev': '1',
          ...(!multi && body ? {'Content-Type':'application/json'} : {}),
          ...(key ? {'Idempotency-Key':key} : {}) },
        body: multi ? body : JSON.stringify(body)
      })
      const result = await res.json()
      assert.ok([expected].flat().includes(res.status), method+' '+route+': '+res.status+' '+JSON.stringify(result))
      if (res.headers.has('set-cookie')) cookie = res.headers.getSetCookie().at(-1).split(';')[0]
      return result
    }
  }
  const admin = browser(), a = browser(), b = browser(), buyer = browser()
  await admin('POST','auth/login',200,{email,password,portal:'admin'})
  const create = {name:'To Delete', city:'Delhi', ownerName:'Owner', ownerEmail:'office-a@example.test', ownerPassword:password, phone:'9999999999', modules:{calendar:true, whatsapp:true}}
  const office = await admin('POST','agencies',201,create,'create-office-a')
  const survivor = await admin('POST','agencies',201,{...create,name:'Keep',ownerEmail:'office-b@example.test'})
  const target = 'agencies/'+office.id
  await a('POST','auth/login',200,{email:create.ownerEmail,password,portal:'client'})
  await b('POST','auth/login',200,{email:'office-b@example.test',password,portal:'client'})
  await a('PATCH',target,403,{name:'Unauthorized'})
  await a('DELETE',target,403,{confirmName:office.name})
  await buyer('DELETE',target,401,{confirmName:office.name})
  await admin('DELETE',target,400,{confirmName:'wrong'})
  await admin('PATCH',target,409,{ownerEmail:'office-b@example.test'})
  await admin('PATCH',target,400,{name:''})
  const newEmail='edited@example.test', newPassword=password+'edited'
  const edited=await admin('PATCH',target,200,{name:'Edited office',city:'Noida',ownerName:'New owner',phone:'8888888888',ownerEmail:newEmail,ownerPassword:newPassword})
  assert.equal(edited.id,office.id)
  assert.equal(edited.slug,office.slug)
  assert.equal(edited.city,'Noida')
  await a('GET','bootstrap',401)
  await a('POST','auth/login',401,{email:create.ownerEmail,password,portal:'client'})
  await a('POST','auth/login',200,{email:newEmail,password:newPassword,portal:'client'})
  await admin('POST','admin/storage',200,{action:'primary',id:'alpha'})
  const upload=async user=>{
    const form=new FormData()
    form.append('file',new Blob([await readFile('public/villa.webp')],{type:'image/webp'}),'villa.webp')
    const job=await user('POST','upload',202,form)
    const deadline=Date.now()+10000
    while(Date.now()<deadline) {
      await new Promise(r=>setTimeout(r,300))
      const res=await user('GET','jobs/'+job.id,[202,201])
      if (!res.pending) return res
    }
    throw Error('Upload did not complete')
  }
  const ma=await upload(a), mb=await upload(b)
  const prop={title:'Home',locality:'Garden',price:1000000,sqft:1234,lengthFt:40,breadthFt:30.85,photos:[ma.url]}
  const home=await a('POST','properties',201,prop,'property-one-key')
  const other=await b('POST','properties',201,{...prop,photos:[mb.url]})
  const client=await a('POST','clients',201,{name:'Buyer',phone:'9999999999',propertyIds:[home.id]})
  const otherClient=await b('POST','clients',201,{name:'Keep Buyer',phone:'9999999999',propertyIds:[other.id]})
  await buyer('POST','public/share/'+client.shareToken+'/respond',200,{propertyId:home.id,status:'liked',visitSlot:visitOptions()[0]},'buyer-response-key')
  await a('POST','whatsapp-logs',201,{clientName:'Buyer',message:'Follow up'})
  await admin('POST','admin/storage',200,{action:'quota',id:office.id,amount:'10'})
  const db=new DatabaseSync(app.dir+'/data.db')
  assert.equal(db.prepare('SELECT count(*) AS n FROM visits WHERE agency_id=?').get(office.id).n,1)
  t.after(()=>db.close())
  // Wait for both local folder backups to be present.
  const until=Date.now()+10000
  while(Date.now()<until && db.prepare("SELECT count(*) AS n FROM copies WHERE state='ready'").get().n<2)
    await new Promise(r=>setTimeout(r,300))
  const name=ma.url.split('/').at(-1), keep=mb.url.split('/').at(-1)
  await access(app.dir+'/a/'+name)
  await access(app.dir+'/a/'+keep)
  await admin('DELETE',target,400,{confirmName:office.name})
  await admin('DELETE',target,200,{confirmName:edited.name})
  await a('GET','bootstrap',401)
  await a('POST','auth/login',401,{email:newEmail,password:newPassword,portal:'client'})
  await buyer('GET','public/share/'+client.shareToken,404)
  await buyer('GET','public/share/'+otherClient.shareToken,200)
  const remaining=await admin('GET','bootstrap',200)
  assert.deepEqual(remaining.agencies.map(a=>a.id),[survivor.id])
  assert.equal((await b('GET','bootstrap',200)).properties[0].id,other.id)
  for (const table of ['users','properties','clients','visits','whatsapp_logs','media'])
    assert.equal(db.prepare('SELECT count(*) AS n FROM '+table+' WHERE agency_id=?').get(office.id).n,0,table)
  for (const table of ['quotas','processing'])
    assert.equal(db.prepare('SELECT count(*) AS n FROM '+table+' WHERE agency=?').get(office.id).n,0,table)
  assert.equal(db.prepare("SELECT count(*) AS n FROM receipts WHERE json_extract(reply,'$.agencyId')=? OR json_extract(reply,'$.client.agencyId')=? OR json_extract(reply,'$.id')=?").get(office.id,office.id,office.id).n,0)
  await assert.rejects(access(app.dir+ma.url))
  const end=Date.now()+10000
  while(Date.now()<end && db.prepare('SELECT 1 FROM copies WHERE url=?').get(ma.url)) await new Promise(r=>setTimeout(r,300))
  await assert.rejects(access(app.dir+'/a/'+name))
  await access(app.dir+'/a/'+keep)
  await access(app.dir+mb.url)
  await admin('DELETE',target,404,{confirmName:edited.name})
})
