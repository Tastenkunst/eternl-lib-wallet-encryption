import {
  createCipheriv,
  pbkdf2Sync,
}                             from 'node:crypto'

import {
  afterEach,
  describe,
  expect,
  it,
  vi,
}                             from 'vitest'

import {
  decryptText,
  encryptText,
  encryptTextAsync,
  tryDecryptText,
  tryDecryptTextAsync,
}                             from '../src'
import vectors                from './vectors.json'

const fixture                 = vectors[1]!
const password                = fixture.password

afterEach(() => {

  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('wallet text records', { timeout: 60000 }, () => {

  for (const [index, vector] of vectors.entries()) {

    it(`reads both recorded versions and reproduces independent OpenSSL vector ${index}`, async () => {

      const { password, plaintext } = vector
      const salt              = Buffer.from(vector.saltHex, 'hex')
      const nonce             = Buffer.from(vector.nonceHex, 'hex')

      for (const [version, count] of [ [ '1', 19162 ], [ '2', 210012 ] ] as const) {

        const key             = pbkdf2Sync(password, salt, count, 32, 'sha512')
        const cipher          = createCipheriv('chacha20-poly1305', key, nonce, { authTagLength: 16 })
        const body            = Buffer.concat([ cipher.update(plaintext, 'utf8'), cipher.final() ])
        const hex             = Buffer.concat([ salt, nonce, cipher.getAuthTag(), body ]).toString('hex')
        const expected        = { ok: true, text: plaintext, version }

        expect(hex).toBe(version === '1' ? vector.v1 : vector.v2)
        expect(tryDecryptText(hex, password)).toEqual(expected)
        await expect(tryDecryptTextAsync(hex, password)).resolves.toEqual(expected)
      }
    })
  }

  it('writes the original v2 layout with both derivation paths', async () => {

    const values              = [ fixture.saltHex, fixture.nonceHex, fixture.saltHex, fixture.nonceHex ]

    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation(array => {

      const data              = Buffer.from(values.shift()!, 'hex')

      expect(array!.byteLength).toBe(data.length)
      ;(array as Uint8Array).set(data)
      return array
    })

    expect(encryptText(fixture.plaintext, password)).toBe(fixture.v2)
    await expect(encryptTextAsync(fixture.plaintext, password)).resolves.toBe(fixture.v2)
    expect(values).toHaveLength(0)
  })

  it('uses the same records without SubtleCrypto', async () => {

    const getRandomValues     = globalThis.crypto.getRandomValues.bind(globalThis.crypto)

    vi.stubGlobal('crypto', { getRandomValues })

    const hex                 = await encryptTextAsync(fixture.plaintext, password)

    expect(decryptText(hex, password)).toBe(fixture.plaintext)
    await expect(tryDecryptTextAsync(fixture.v1, password, '1')).resolves.toEqual({
      ok:                     true,
      text:                   fixture.plaintext,
      version:                '1'
    })
  })

  it('keeps the explicit v1-only marker and bytea input', async () => {

    expect(decryptText('\\x' + fixture.v1.toUpperCase(), password, '')).toBe(fixture.plaintext)
    expect(tryDecryptText(fixture.v2, password, '')).toEqual({ ok: false })
    await expect(tryDecryptTextAsync(fixture.v2, password, '1')).resolves.toEqual({ ok: false })
    expect(decryptText(fixture.v1, password, '2')).toBe(fixture.plaintext)
  })

  it('distinguishes empty text from failure and preserves the string adapter', async () => {

    const blank               = vectors[0]!

    expect(decryptText(blank.v2, blank.password)).toBe('')
    expect(decryptText(fixture.v2, 'wrong')).toBe('')
    expect(tryDecryptText(blank.v2, blank.password)).toEqual({ ok: true, text: '', version: '2' })
    await expect(tryDecryptTextAsync(fixture.v2, 'wrong')).resolves.toEqual({ ok: false })
    expect(() => encryptText('value', '')).toThrow(/password length/)
    await expect(encryptTextAsync('value', '')).rejects.toThrow(/password length/)
  })

  it('rejects malformed, truncated and altered records', async () => {

    const hex                 = fixture.v2
    const invalid             = [ '', '123', hex.slice(2), hex + '0', hex + 'zz', hex + '00', hex.slice(0, 118) ]

    for (const offset of [ 0, 32, 44, 60 ]) {

      const bytes             = Buffer.from(hex, 'hex')

      bytes[offset]           = bytes[offset]! ^ 1
      invalid.push(bytes.toString('hex'))
    }

    for (const value of invalid) {

      await expect(tryDecryptTextAsync(value, password)).resolves.toEqual({ ok: false })
    }

    expect(tryDecryptText(hex + 'zz', password)).toEqual({ ok: false })
    expect(tryDecryptText(invalid.at(-1)!, password)).toEqual({ ok: false })
  })

  it('preserves a leading BOM, Unicode and NUL across sync and async writers', async () => {

    const text                = '\uFEFFwallet 🗝️ \0 Ω'
    const first               = encryptText(text, password)
    const second              = await encryptTextAsync(text, password)

    expect(first).not.toBe(second)
    expect(decryptText(second, password)).toBe(text)
    await expect(tryDecryptTextAsync(first, password)).resolves.toEqual({ ok: true, text, version: '2' })
  })
})
