import { appendFile, readFile } from 'node:fs/promises'
import { publicationState } from '../src/config/publication.mjs'

const configuration = JSON.parse(await readFile(new URL('../config/publication.json', import.meta.url), 'utf8'))
const { status, expiresAt } = publicationState(configuration)
const outputs = `status=${status}\nexpires_at=${expiresAt ?? ''}\n`
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, outputs)
process.stdout.write(outputs)
