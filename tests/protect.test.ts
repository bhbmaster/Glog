import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { parse as readYaml } from 'yaml'
import { seal, unseal, isSealed, MAX_SEALED_BYTES } from '../src/protect'

const password = 'fictional test phrase 42!'
const plain = 'glog: 1\nentries:\n  - name: "Test ☕ ' + 'é'.repeat(13000) + '"\n'

test('encrypted backups use a randomized YAML envelope, preserve exact UTF-8, and survive CRLF', async () => {
  const first = await seal(plain, password)
  const second = await seal(plain, password)
  assert.equal(isSealed(plain), false)
  assert.equal(isSealed(first), true)
  assert.equal(isSealed('\uFEFF' + first), true)
  assert(!first.includes(password) && !first.includes('entries:'))
  const a = readYaml(first),
    b = readYaml(second)
  assert.equal(a.glog_backup, 1)
  assert.equal(a.cipher, 'AES-256-GCM')
  assert.equal(a.iterations, 600000)
  assert.notEqual(a.iv, b.iv)
  assert.notEqual(a.salt, b.salt)
  assert.notEqual(a.data, b.data)
  assert.equal(await unseal('\uFEFF' + first.replaceAll('\n', '\r\n'), password), plain)
  assert.equal(await unseal(second.trimEnd(), password), plain)
})

test('wrong password and modified ciphertext cannot produce plaintext', async () => {
  const text = await seal(plain, password)
  const altered = text.replace(/data: "(.)/, (_, c) => 'data: "' + (c === 'A' ? 'B' : 'A'))
  await assert.rejects(unseal(text, password + ' '), /passphrase/)
  await assert.rejects(unseal(altered, password), /passphrase/)
})

test('reject unsafe envelope shapes, limits, and weak passphrases', async () => {
  const text = await seal('glog: 1', password)
  for (const malformed of [
    text.replace('glog_backup: 1', 'glog_backup: 2'),
    text.replace('600000', '999999999'),
    text.replace(/salt:.*/, 'salt: "AAAA"'),
    text.replace(/iv:.*/, 'iv: *anchor'),
    text.replace(/data:.*/, 'data: "!"'),
    text.replace(/data:.*/, 'data: "AQ=="'),
    text + 'data: "AAAA"\n',
    text + '\n\n',
    'glog_backup: 1\n' + 'a'.repeat(MAX_SEALED_BYTES),
  ]) {
    await assert.rejects(unseal(malformed, password), /backup/)
  }
  await assert.rejects(seal('text', 'short'), /passphrase/)
  await assert.rejects(seal('text', ' '.repeat(12)), /passphrase/)
  await assert.rejects(seal('é'.repeat(6 * 1024 * 1024 + 1), password), /12 MiB/)
})
