import { expect, it, vi } from 'vitest'
import { SaveSession, SAVE_LOCK } from '../src/game/saveSession'
import { BACKUP_KEY, defaultSave, LEGACY_KEY, SAVE_KEY } from '../src/game/storage'

function fixture() {
  const records = new Map<string,string>()
  const store = {
    getItem: vi.fn((key: string) => records.get(key) ?? null),
    setItem: vi.fn((key: string, raw: string) => { records.set(key,raw) }),
    removeItem: (key: string) => { records.delete(key) },
  }
  let grant!: () => Promise<void>
  const locks = {request: vi.fn((_key, _opts, callback) => {
    grant = callback
    return Promise.resolve()
  })} as unknown as LockManager
  const session = new SaveSession(() => {})
  session.start(locks, () => store)
  return {records, store, session, grant: () => { void grant() }}
}

it('never consults the public game store and imports an explicitly supplied copy in its own lock', () => {
  const {records, store, session, grant} = fixture()
  const legacy = JSON.stringify({version:3, levels:{core_wake:2,wpn_saw:2},runs:5,dust:55,cores:3})
  records.set('singularity-harvest:save',legacy)
  expect(SAVE_LOCK.startsWith('singularity-short-voyage:')).toBe(true)
  expect(session.importCopy(legacy)).toBe(false)
  grant()
  expect(session.save).toEqual(defaultSave())
  session.save.dust = 71
  session.persist()
  const original = records.get(SAVE_KEY)
  expect(session.importCopy(legacy)).toBe(true)
  expect(session.save).toMatchObject({dust:55,cores:3,runs:5,disabled:[],shortVoyage:1})
  session.save.dust++
  session.persist()
  expect(session.preserved()).toContain(original)
  expect(JSON.parse(records.get(SAVE_KEY)!).dust).toBe(56)
  session.reset()
  expect(records.get('singularity-harvest:save')).toBe(legacy)
  for (const [key] of [...store.getItem.mock.calls,...store.setItem.mock.calls])
    expect(key.startsWith('singularity-short-voyage:')).toBe(true)
  session.stop()
})

it('refuses an invalid import or quota failure without replacing the currently playable copy', () => {
  const {records, store, session, grant} = fixture()
  grant()
  const prior = records.get(SAVE_KEY)
  expect(session.importCopy('{"version":34}')).toBe(false)
  store.setItem.mockImplementation(() => {throw Error('quota')})
  expect(session.importCopy(JSON.stringify({...defaultSave(),runs:6,dust:72}))).toBe(false)
  expect(session.save).toEqual(defaultSave())
  expect(records.get(SAVE_KEY)).toBe(prior)
  session.stop()
})

it.each([1,2])('imports a version %i legacy wallet only after ownership and only once', version => {
  const {records, store, session, grant} = fixture()
  const old = JSON.stringify({...defaultSave(),version,dust:312,endless:true,runs:14})
  records.set(LEGACY_KEY,old)
  expect(store.getItem).not.toHaveBeenCalled()
  session.persist()
  expect(store.setItem).not.toHaveBeenCalled()
  grant()
  expect(session.state).toBe('ready')
  expect(session.save).toMatchObject({version:3,dust:312,endless:true,runs:14})
  expect(records.get(BACKUP_KEY)).toBe(old)
  expect(session.reset()).toBe(true)
  expect(records.has(LEGACY_KEY)).toBe(false)
  expect(records.has(BACKUP_KEY)).toBe(false)
  expect(JSON.parse(records.get(SAVE_KEY)!)).toEqual(defaultSave())
  session.stop()
})

it.each(['', '{broken', '{"version":42}'])('protects raw source %j through restore and subsequent writes', broken => {
  const {records,session,grant} = fixture()
  records.set(SAVE_KEY,broken)
  records.set(BACKUP_KEY,JSON.stringify({...defaultSave(),dust:77}))
  grant()
  expect(session.state).toBe('recovery')
  session.persist()
  expect(records.get(SAVE_KEY)).toBe(broken)
  expect(session.preserved()).toContain(broken)
  session.restore()
  expect(session.state).toBe('ready')
  expect(session.save.dust).toBe(77)
  expect(session.preserved()).toContain(broken)
  session.save.dust++
  session.persist()
  expect(JSON.parse(records.get(BACKUP_KEY)!).dust).toBe(77)
  expect(JSON.parse(records.get(SAVE_KEY)!).dust).toBe(78)
  session.stop()
})

it('a rejected storage write preserves the latest settled wallet in memory and its previous disk snapshot', () => {
  const {records,store,session,grant} = fixture()
  grant()
  const raw = records.get(SAVE_KEY)
  session.save.dust=123
  store.setItem.mockImplementation(() => { throw Error('quota') })
  session.persist()
  expect(session.state).toBe('memory')
  expect(records.get(SAVE_KEY)).toBe(raw)
  expect(session.save.dust).toBe(123)
  session.stop()
})

it('never consults disk without an available lock', () => {
  const access=vi.fn(() => { throw Error('unexpected access') })
  const session=new SaveSession(() => {})
  session.start(undefined,access)
  session.save.muted=true
  session.persist()
  session.reset()
  expect(session.state).toBe('memory')
  expect(access).not.toHaveBeenCalled()
})

it('keeps an unsupported original when starting an explicitly temporary game or a new wallet', () => {
  for (const temporary of [false,true]) {
    const {records,session,grant}=fixture()
    const raw='{"version":9,"dust":999}'
    records.set(LEGACY_KEY,raw)
    grant()
    if (temporary) session.playInMemory()
    else session.restore(true)
    session.save.dust=6
    session.persist()
    expect(records.get(LEGACY_KEY)).toBe(raw)
    expect(session.preserved()).toContain(raw)
    expect(records.has(SAVE_KEY)).toBe(!temporary)
    session.stop()
  }
})

it('offers the surviving backup before any old-version wallet when the primary is missing', () => {
  const {records,store,session,grant}=fixture()
  records.set(LEGACY_KEY,JSON.stringify({...defaultSave(),dust:12}))
  records.set(BACKUP_KEY,JSON.stringify({...defaultSave(),dust:1500}))
  grant()
  expect(session.state).toBe('recovery')
  expect(store.getItem).not.toHaveBeenCalledWith(LEGACY_KEY)
  session.restore()
  expect(session.save.dust).toBe(1500)
  session.stop()
})

it('upgrades the v2 primary under the writer lock and keeps its exact original as backup', () => {
  const {records,session,grant}=fixture()
  const previous=JSON.stringify({...defaultSave(),version:2,runs:12,dust:1490,endless:true})
  records.set(SAVE_KEY,previous)
  expect(records.has(BACKUP_KEY)).toBe(false)
  grant()
  expect(records.get(BACKUP_KEY)).toBe(previous)
  expect(JSON.parse(records.get(SAVE_KEY)!)).toMatchObject({version:3,dust:1490,endless:true,runs:12,coreMilestones:{}})
  session.stop()
})
