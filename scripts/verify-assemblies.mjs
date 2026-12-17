// Compatibility entry point for the independent directory plugin demonstration.
import { demos, verifyDemo } from './verify-b.mjs';
import { parseArgs } from 'node:util';

const dir = demos.find(demo => demo.folder === 'command-dir');
const { values } = parseArgs({ options: { code: { type: 'string' }, config: { type: 'string' } } });
console.log(JSON.stringify(verifyDemo({ ...dir, ...values }), null, 2));
