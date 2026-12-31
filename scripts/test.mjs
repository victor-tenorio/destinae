import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

// Descoberta independente da expansão de padrões pelo shell ou pela versão do Node.
const tests = ['server', 'src'].flatMap(dir => readdirSync(dir, { recursive: true })
  .filter(path => /\.test\.tsx?$/.test(path))
  .map(path => join(dir, path)));

const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...tests], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
