import { statSync } from 'node:fs';

/** Checks whether a path points to an existing directory. */
export const isDirectory = (path: string): boolean => {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
};
