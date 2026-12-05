/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/src"],
  moduleNameMapper: {
    "^@config/(.*)$": "<rootDir>/src/config/$1",
    "^@modules/(.*)$": "<rootDir>/src/modules/$1",
    "^@middleware/(.*)$": "<rootDir>/src/middleware/$1",
    "^@utils/(.*)$": "<rootDir>/src/utils/$1",
  },
  globalSetup: "<rootDir>/src/modules/auth/__tests__/globalSetup.ts",
  globalTeardown: "<rootDir>/src/modules/auth/__tests__/globalTeardown.ts",
  setupFilesAfterEnv: ["<rootDir>/src/modules/auth/__tests__/setup.ts"],
  testPathIgnorePatterns: ["/node_modules/", "/setup\\.ts$", "/globalSetup\\.ts$", "/globalTeardown\\.ts$"],
  testTimeout: 30000,
};
