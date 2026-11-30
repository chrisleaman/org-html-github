// The theme's script, bundled into one minified IIFE, dist/github.js.
//
// Each feature is one module in this folder that does its work when it is
// imported. github.setup loads the script with `defer`, so the page is fully
// parsed by the time the modules run. Add one import line per feature at the
// end of this list.
import './checkboxes.js';
import './code.js';
import './sort.js';
import './search.js';
import './toc.js';
import './filters.js';
import './coderefs.js';
import './labels.js';
