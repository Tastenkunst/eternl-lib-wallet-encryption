import {
  type DecryptionResult,
  freshRecord,
  iterations,
  keySize,
  open,
  parseRecord,
  seal,
  versions,
}                             from './record'
import {
  encryptText,
  tryDecryptText,
}                             from './sync'

const importPassword          = (subtle: SubtleCrypto, password: string) =>
  subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [ 'deriveBits' ])

const derive                  = async (subtle: SubtleCrypto, password: CryptoKey, salt: Uint8Array<ArrayBuffer>, count: number) =>
  new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt, iterations: count }, password, keySize * 8))

export const encryptTextAsync = async (text: string, password: string): Promise<string> => {

  const subtle                = globalThis.crypto?.subtle

  if (!subtle)                { return encryptText(text, password) }

  const record                = freshRecord(password)
  const key                   = await derive(subtle, await importPassword(subtle, password), record.salt, iterations['2'])

  return seal(record, key, text)
}

export const tryDecryptTextAsync = async (hex: string, password: string, marker = '2'): Promise<DecryptionResult> => {

  const subtle                = globalThis.crypto?.subtle

  if (!subtle)                { return tryDecryptText(hex, password, marker) }
  if (typeof password !== 'string') { return { ok: false } }

  try {

    const record              = parseRecord(hex)
    const passwordKey         = await importPassword(subtle, password)

    for (const version of versions(marker)) {

      const key               = await derive(subtle, passwordKey, record.salt, iterations[version])
      const text              = open(record, key)

      if (text !== undefined) { return { ok: true, text, version } }
    }
  }
  catch {

    return { ok: false }
  }

  return { ok: false }
}
