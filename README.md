# @eternl/wallet-encryption

Read and write Eternl wallet text records in Node.js and browsers. The package works with text and hexadecimal records. Applications supply passwords and handle storage, key management and backup containers.

## Usage

```ts
import { encryptTextAsync, tryDecryptTextAsync } from '@eternl/wallet-encryption'

async function roundTrip(text: string, password: string) {
  const record = await encryptTextAsync(text, password)
  const result = await tryDecryptTextAsync(record, password)

  if (!result.ok) {
    throw new Error('Unable to open wallet record')
  }

  return result.text
}
```

| Operation | Synchronous | Asynchronous |
|---|---|---|
| Write a v2 record | `encryptText(text, password)` | `encryptTextAsync(text, password)` |
| Read a record | `tryDecryptText(hex, password, marker?)` | `tryDecryptTextAsync(hex, password, marker?)` |

Both readers return a `DecryptionResult` or a promise of one. A successful read produces `{ ok: true, text, version }`, where `text` can be empty and `version` is `'1'` or `'2'`. An invalid record or incorrect password produces `{ ok: false }`. The synchronous compatibility function `decryptText(hex, password, marker?)` returns the empty string for both failure and empty plaintext.

Writers require a nonempty password and use the platform random source. Prefer the async API on UI threads. It uses Web Crypto for key derivation and falls back to synchronous work when SubtleCrypto is absent. The library uses Noble ciphers and hashes and requires no browser Buffer shim.

## Record format

The output is hexadecimal. Readers also accept a leading `\x`. The caller supplies the version marker separately. Omitting it or supplying `'2'` tries v2 first and then v1. Any other marker, including the legacy empty string, selects v1 alone.

| Field | Bytes |
|---|---:|
| Salt | 32 |
| Nonce | 12 |
| Authentication tag | 16 |
| Ciphertext | Remaining bytes |

The format uses UTF-8, PBKDF2-HMAC-SHA512 with a 32-byte output and ChaCha20-Poly1305. The iteration counts are 210012 for v2 and 19162 for legacy v1. Only v2 is written.

## Development

Use Node.js 24 and the pinned pnpm version. Run `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test`, `pnpm llms:check` and `pnpm test:packed`. The synthetic test vectors include empty text, Unicode, a NUL and a longer message. The tests reproduce both record versions independently with Node.js crypto. Fixed test inputs are for reproducibility only.

## License

[Apache-2.0](LICENSE)
