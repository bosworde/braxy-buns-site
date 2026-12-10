const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('../mobile/node_modules/typescript')
function load(path, imports = {}) {
  const exports = {}
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, Date, process: { env: {
    EXPO_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'public-test-key',
  } }, require: name => { if (!(name in imports)) throw Error(name); return imports[name] } })
  return exports
}
const { accountAgeDecision } = load('mobile/account-age.ts')
const today = new Date(2026, 11, 9)
test('account access switches on the eighteenth birthday, not the birth year alone', () => {
  assert.equal(accountAgeDecision('12', '9', '2008', today), 'adult')
  assert.equal(accountAgeDecision('12', '10', '2008', today), 'guest')
  assert.equal(accountAgeDecision('12', '8', '2008', today), 'adult')
  assert.equal(accountAgeDecision('6', '14', '2020', today), 'guest')
})
test('invalid, incomplete, future, and non-leap dates cannot unlock accounts', () => {
  for (const parts of [['', '', ''], ['13', '1', '2000'], ['2', '30', '2000'], ['2', '29', '2001'], ['1', '1', '2030'], ['1', '1', '00'], ['1x', '2', '2000']]) {
    assert.equal(accountAgeDecision(...parts, today), null)
  }
  assert.equal(accountAgeDecision('2', '29', '2000', today), 'adult')
})
test('importing the account module does not initialize authentication or restore sessions', () => {
  let calls = 0
  const fakeAuth = {}
  const client = load('mobile/client.ts', {
    'react-native-url-polyfill/auto': {}, 'expo-secure-store': {},
    '@supabase/supabase-js': { createClient: () => { calls++; return { auth: fakeAuth } } },
  })
  assert.equal(calls, 0)
  assert.equal(client.createAccountAuth(), fakeAuth)
  assert.equal(calls, 1)
})
