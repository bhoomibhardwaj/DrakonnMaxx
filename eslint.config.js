import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'node_modules/**/*',
      'src/public/**/*',
      'src/views/**/*',
      'scripts/**/*',
      'src/controllers/**/*',
      'src/routes/**/*',
      'src/config/**/*',
      'src/modal/**/*',
      'api/**/*',
      'winGoController.js',
      'createUser.js',
      'importSchema.js',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
