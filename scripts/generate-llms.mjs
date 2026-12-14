import { readFile, writeFile } from 'node:fs/promises'

const manifest                = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const target                  = new URL('../llms.txt', import.meta.url)
const content                 = [
  `# ${manifest.name}`,
  '',
  `> ${manifest.description} Visibility: ${manifest.publishConfig.access}. License: ${manifest.license}.`,
  '',
  '## Docs',
  '',
  '- [`README.md`](./README.md)',
  '- [`CHANGELOG.md`](./CHANGELOG.md)',
  '- [`package.json`](./package.json)',
  '',
  '## Entry Points',
  '',
  ...Object.entries(manifest.exports).sort(([a], [b]) => a.localeCompare(b)).map(([key, target]) =>
    `- [\`${manifest.name}${key.slice(1)}\`](${target.types.split('*')[0]})`
  ),
  '',
  '## Optional',
  '',
  '- [`LICENSE`](./LICENSE)',
  '- [`dist/`](./dist/)',
  ''
].join('\n')

if (process.argv.includes('--check')) {

  if (await readFile(target, 'utf8') !== content) {

    throw new Error('llms.txt is stale; run pnpm llms:generate.')
  }
}

else {

  await writeFile(target, content)
}
