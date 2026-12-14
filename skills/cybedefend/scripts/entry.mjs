// Whether the module that calls it is the script node was asked to run.
//
// Node resolves symbolic links when it loads the main module, so its
// import.meta.url names the real file, while process.argv[1] keeps the path as
// it was typed. A skill installed through a link (~/.claude/skills/cybedefend
// pointing at ~/.agents/skills/cybedefend) compared the two as they are, found
// them different, and exited 0 having done nothing. Both sides are compared as
// real paths here.

import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @param {string} moduleUrl the caller's import.meta.url
 * @param {string | undefined} [argv1] the script node runs, process.argv[1] by default
 * @returns {boolean} true when node runs this very file, through a link or not
 */
export function isEntryPoint(moduleUrl, argv1 = process.argv[1]) {
  if (!argv1) return false;
  try {
    return realpathSync(resolve(argv1)) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}
