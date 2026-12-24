import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { normalizeBasePath, withNotFoundPage } from './site-config.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fileEnvironment = loadEnv(process.env.NODE_ENV ?? 'production', repositoryRoot, '');
const basePath = normalizeBasePath(process.env.BASE_PATH ?? fileEnvironment.BASE_PATH);

// Written from the source file, so running it twice adds the line once.
const source = await readFile(path.join(repositoryRoot, 'static/.htaccess'), 'utf8');
await writeFile(path.join(repositoryRoot, 'build/.htaccess'), withNotFoundPage(source, basePath));
