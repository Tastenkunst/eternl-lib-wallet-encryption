import assert                 from 'node:assert/strict'
import { execFileSync }       from 'node:child_process'
import { access, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir }             from 'node:os'
import { join }               from 'node:path'

const scratch                 = await mkdtemp(join(tmpdir(), 'wallet-encryption-'))
const scope                   = join(scratch, 'node_modules', '@eternl')
const packed                  = join(scope, 'wallet-encryption')

try {

  execFileSync('pnpm', [ 'pack', '--pack-destination', scratch ])

  const archive               = (await readdir(scratch)).find(file => file.endsWith('.tgz'))

  assert.ok(archive)
  await mkdir(scope, { recursive: true })
  execFileSync('tar', [ '-xzf', join(scratch, archive), '-C', scratch ])
  await rename(join(scratch, 'package'), packed)

  const manifest              = JSON.parse(await readFile(join(packed, 'package.json'), 'utf8'))
  const source                = JSON.parse(await readFile('package.json', 'utf8'))

  const index                 = await readFile(join(packed, 'llms.txt'), 'utf8')

  for (const [, link] of index.matchAll(/\]\((\.\/[^)#]+)(?:#[^)]*)?\)/g)) {

    await access(join(packed, link))
  }

  assert.deepEqual(await readFile(join(packed, 'CHANGELOG.md')), await readFile('CHANGELOG.md'))
  assert.equal(manifest.name, '@eternl/wallet-encryption')
  assert.equal(manifest.version, source.version)
  assert.equal(manifest.publishConfig.access, 'public')
  assert.equal(manifest.license, 'Apache-2.0')
  assert.deepEqual(await readFile(join(packed, 'LICENSE')), await readFile('LICENSE'))
  assert.deepEqual((await readdir(packed)).sort(), [ 'CHANGELOG.md', 'LICENSE', 'README.md', 'dist', 'llms.txt', 'package.json' ])
  assert.deepEqual(Object.keys(manifest.exports), [ '.' ])
  assert.deepEqual(manifest.dependencies, source.dependencies)
  assert.deepEqual(Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies, ...manifest.optionalDependencies }).sort(),
    [ '@noble/ciphers', '@noble/hashes' ])
  await symlink(join(process.cwd(), 'node_modules', '@noble'), join(scratch, 'node_modules', '@noble'), 'junction')
  assert.deepEqual(await readFile(join(packed, 'llms.txt')), await readFile('llms.txt'))

  for (const file of await readdir(join(packed, 'dist'))) {

    assert.match(file, /^index(?:\.d\.[cm]ts|\.[cm]js)(?:\.map)?$/)

    if (file.endsWith('.map')) {

      const map               = JSON.parse(await readFile(join(packed, 'dist', file), 'utf8'))

      for (const [ index, name ] of map.sources.entries()) {

        assert.match(name, /^\.\.\/src\/(?:index|record|sync|async)\.ts$/)

        if (map.sourcesContent?.[index] != null) {

          assert.equal(map.sourcesContent[index], await readFile(join('dist', name), 'utf8'))
        }
      }
    }
  }

  const js                    = `
    import assert from 'node:assert/strict'
    import { createRequire } from 'node:module'
    import * as esm from '@eternl/wallet-encryption'
    const cjs = createRequire(import.meta.url)('@eternl/wallet-encryption')
    const names = ['decryptText', 'encryptText', 'encryptTextAsync', 'tryDecryptText', 'tryDecryptTextAsync']
    for (const [writer, reader] of [[esm, cjs], [cjs, esm]]) {
      assert.deepEqual(Object.keys(writer).sort(), names)
      const input = 'synthetic wallet 💡'
      const data = await writer.encryptTextAsync(input, 'fixture')
      assert.equal(reader.decryptText(data, 'fixture'), input)
      assert.deepEqual(await reader.tryDecryptTextAsync(writer.encryptText('', 'fixture'), 'fixture'), {ok:true, text:'', version:'2'})
    }
  `
  const ts                    = `
    import { encryptText, tryDecryptTextAsync, type DecryptionResult } from '@eternl/wallet-encryption'
    const result: Promise<DecryptionResult> = tryDecryptTextAsync(encryptText('a', 'fixture'), 'fixture')
    result.then(value => value.ok ? value.text : undefined)
  `

  await writeFile(join(scratch, 'consumer.mjs'), js)
  await writeFile(join(scratch, 'consumer.mts'), ts)
  await writeFile(join(scratch, 'consumer.cts'), ts)

  execFileSync(process.execPath, [ 'consumer.mjs' ], { cwd: scratch, stdio: 'inherit' })
  execFileSync('tsc', [ '--ignoreConfig', '--noEmit', '--strict', '--module', 'NodeNext', '--target', 'ES2022', 'consumer.mts', 'consumer.cts' ],
    { cwd: scratch, stdio: 'inherit' })

  console.log('Packed ESM, CommonJS and TypeScript consumers passed.')
}

finally {

  await rm(scratch, { recursive: true, force: true })
}
