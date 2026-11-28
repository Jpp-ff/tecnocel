/**
 * eslint.config.js — Responsabilidad ÚNICA: reglas de lint del backend.
 * Solo las reglas recomendadas (errores reales), sin reglas de estilo.
 */
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'commonjs',
      globals: globals.node,
    },
    rules: {
      // "_" marca un parámetro que existe por la firma (ej. req en Express). Un error
      // capturado y no usado en catch tampoco es un problema.
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
];
