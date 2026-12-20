import * as path from 'path';
import * as fs from 'fs';

/**
 * Resolves absolute paths within the infrastructure directory safely,
 * whether running in development (ts-node / src), production (nest / dist),
 * or varying process.cwd() execution environments.
 */
export function getInfrastructurePath(...subpaths: string[]): string {
  // 1. Relative to process.cwd() (when started from backend directory)
  const fromCwd = path.resolve(process.cwd(), 'infrastructure', ...subpaths);
  if (fs.existsSync(fromCwd)) {
    return fromCwd;
  }

  // 2. Relative to process.cwd() if started from root Proyecto1 directory
  const fromRoot = path.resolve(process.cwd(), 'backend', 'infrastructure', ...subpaths);
  if (fs.existsSync(fromRoot)) {
    return fromRoot;
  }

  // 3. Relative to __dirname (common/utils is 3 levels below backend: utils -> common -> src/dist -> backend)
  const fromDirname = path.resolve(__dirname, '..', '..', '..', 'infrastructure', ...subpaths);
  if (fs.existsSync(fromDirname)) {
    return fromDirname;
  }

  // Fallback to fromCwd
  return fromCwd;
}
