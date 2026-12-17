// Compatibility entry point. Keep historical evidence immutable.
import { demos, inspectDemo } from './verify-b.mjs';

for (const demo of demos) {
  const { folder, codeChange, configChange } = inspectDemo(demo);
  console.log('OK', folder, codeChange.base, codeChange.commit, configChange.commit);
}
