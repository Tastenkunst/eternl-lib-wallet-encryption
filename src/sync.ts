import { pbkdf2 }             from '@noble/hashes/pbkdf2.js'
import { sha512 }             from '@noble/hashes/sha2.js'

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

export const encryptText      = (text: string, password: string): string => {

  const record                = freshRecord(password)
  const key                   = pbkdf2(sha512, new TextEncoder().encode(password), record.salt, { c: iterations['2'], dkLen: keySize })

  return seal(record, key, text)
}

export const tryDecryptText   = (hex: string, password: string, marker = '2'): DecryptionResult => {

  if (typeof password !== 'string') { return { ok: false } }

  try {

    const record              = parseRecord(hex)
    const bytes               = new TextEncoder().encode(password)

    for (const version of versions(marker)) {

      const key               = pbkdf2(sha512, bytes, record.salt, { c: iterations[version], dkLen: keySize })
      const text              = open(record, key)

      if (text !== undefined) { return { ok: true, text, version } }
    }
  }
  catch {

    return { ok: false }
  }

  return { ok: false }
}

/** Compatibility with callers that treat both failure and empty plaintext as ''. */
export const decryptText      = (hex: string, password: string, marker = '2'): string => {

  const result                = tryDecryptText(hex, password, marker)

  return result.ok ? result.text : ''
}
