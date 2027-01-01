# src/scramble

Random scramble generation for the Random Scramble section.

- `generator.ts` builds a random sequence of standard face turns and applies it
  to the solved cube with the Phase 3 engine.
- `index.ts` exports the small public API.
- The module is pure TypeScript. It does not import React, Three.js or the
  database.

`generateScramble()` returns the move list, standard notation and the 54-character
resulting facelet string. `random` and `length` can be supplied for tests.
