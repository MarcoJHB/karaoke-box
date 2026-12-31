// Run before each release: gives every file a new version, so browsers never mix old and new.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const build = process.argv[2] || Date.now().toString(36);
const edit = (file, fn) => writeFileSync(file, fn(readFileSync(file, 'utf8')));
for (const page of ['index.html', 'play.html']) {
  edit(page, (s) => s.replace(/(name="build" content=")[^"]*/, `$1${build}`).replace(/((?:css|js)\/(?:app|play)\.(?:css|js))(\?v=\w+)?/g, `$1?v=${build}`));
}
for (const f of readdirSync('js')) {
  edit(`js/${f}`, (s) => s.replace(/(from '|import ')(\.\.?\/[\w./-]+\.m?js)(\?v=\w+)?'/g, `$1$2?v=${build}'`).replace(/(BUILD = ')[^']*/, `$1${build}`));
}
console.log(build);
