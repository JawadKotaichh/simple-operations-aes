export default [
  { ignores: ['dist/**', 'handoff/**'] },
  {
    files: ['src/**/*.js', 'sw.js', 'server.js', 'scripts/**/*.js', 'scripts/**/*.mjs', 'test/**/*.js'],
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
