export default [
  { ignores: ['dist/**', 'handoff/**', 'pilot/dist/**', 'pilot/.venv/**', 'pilot/.local/**'] },
  {
    files: ['src/**/*.js', 'sw.js', 'server.js', 'scripts/**/*.js', 'scripts/**/*.mjs', 'test/**/*.js', 'pilot/**/*.mjs', 'pilot/push-worker.js'],
    rules: {
      'no-constant-condition': 'error',
      'no-dupe-keys': 'error',
      'no-fallthrough': 'error',
      'no-unreachable': 'error',
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-unsafe-finally': 'error',
      'eqeqeq': 'error',
      'prefer-const': 'error'
    },
  },
];
