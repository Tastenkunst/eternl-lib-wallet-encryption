import { chacha20poly1305 }   from '@noble/ciphers/chacha.js'
import {
  bytesToHex,
  hexToBytes,
}                             from '@noble/hashes/utils.js'

export const iterations       = { '1': 19162, '2': 210012 } as const
export const keySize          = 32
const saltSize                = 32
const nonceSize               = 12
const tagSize                 = 16
const tagStart                = saltSize + nonceSize
const bodyStart               = tagStart + tagSize

export type Version           = keyof typeof iterations
export type DecryptionResult  = { ok: true, text: string, version: Version } | { ok: false }

export const versions         = (marker: string): Version[] => marker === '2' ? [ '2', '1' ] : [ '1' ]

export const freshRecord      = (password: string) => {

  if (typeof password !== 'string' || password.length === 0) {

    throw new Error('Invalid password length')
  }

  return {
    salt:                     globalThis.crypto.getRandomValues(new Uint8Array(saltSize)),
    nonce:                    globalThis.crypto.getRandomValues(new Uint8Array(nonceSize)),
  }
}

export const seal             = (record: ReturnType<typeof freshRecord>, key: Uint8Array, text: string): string => {

  const { salt, nonce }       = record
  const ciphertext            = chacha20poly1305(key, nonce).encrypt(new TextEncoder().encode(text))
  const data                  = new Uint8Array(tagStart + ciphertext.length)

  // The stored tag precedes the body. Noble returns it at the end.
  data.set(salt)
  data.set(nonce, saltSize)
  data.set(ciphertext.subarray(-tagSize), tagStart)
  data.set(ciphertext.subarray(0, -tagSize), bodyStart)

  return bytesToHex(data)
}

export const parseRecord      = (hex: string) => {

  const data                  = hexToBytes(hex.startsWith('\\x') ? hex.slice(2) : hex)

  if (data.length < bodyStart) { throw new Error('Truncated wallet record') }

  const ciphertext            = new Uint8Array(data.length - tagStart)

  ciphertext.set(data.subarray(bodyStart))
  ciphertext.set(data.subarray(tagStart, bodyStart), ciphertext.length - tagSize)

  return {
    salt:                     data.slice(0, saltSize),
    nonce:                    data.subarray(saltSize, tagStart),
    ciphertext,
  }
}

export const open             = (record: ReturnType<typeof parseRecord>, key: Uint8Array): string | undefined => {

  try {

    const data                = chacha20poly1305(key, record.nonce).decrypt(record.ciphertext)

    // Preserve a leading U+FEFF, as the original UTF-8 reader did.
    return new TextDecoder('utf-8', { ignoreBOM: true }).decode(data)
  }
  catch {

    return undefined
  }
}
