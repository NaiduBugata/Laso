module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  testMatch: ['**/*.spec.ts', '**/*.test.ts'],
  transform: {
    '^.+\\.[tj]sx?$': ['ts-jest', { tsconfig: { allowJs: true } }],
  },
  transformIgnorePatterns: ['node_modules/(?!.*(jose|uuid|path-to-regexp))'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  collectCoverageFrom: [
    'src/common/**/*.ts',
    'src/contracts/**/*.ts',
    'src/modules/auth/**/*.ts',
    'src/modules/pricing/**/*.ts',
    'src/modules/rides/**/*.ts',
    'src/modules/dispatch/**/*.ts',
    'src/modules/parcels/**/*.ts',
    'src/modules/wallet/**/*.ts',
    'src/modules/payments/**/*.ts',
  ],
  testTimeout: 120000,
};
