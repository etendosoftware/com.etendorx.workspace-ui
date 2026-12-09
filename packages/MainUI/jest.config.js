/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may obtain a copy of the License at  
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
 * implied. See the License for the specific language governing rights
 * and limitations under the License.
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

/** @type {import('jest').Config} */
export default {
  displayName: "MainUI",
  preset: "ts-jest",
  testEnvironment: "jsdom",

  rootDir: ".",

  testMatch: [
    "<rootDir>/src/**/__tests__/**/*.{ts,tsx}",
    "<rootDir>/src/**/*.{test,spec}.{ts,tsx}",
    "<rootDir>/**/__tests__/**/*.{ts,tsx}",
    "<rootDir>/**/*.{test,spec}.{ts,tsx}",
  ],

  setupFilesAfterEnv: ["<rootDir>/jest.setup.js"],

  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
    "^@workspaceui/api-client/src(.*)$": "<rootDir>/../api-client/src$1",
    "^@workspaceui/api-client(.*)$": "<rootDir>/../api-client/src$1",
    "^@workspaceui/componentlibrary/src/assets/.*\\.svg\\?url$": "<rootDir>/__mocks__/svgUrlMock.js",
    "^@workspaceui/componentlibrary/src/assets/.*\\.svg$": "<rootDir>/__mocks__/svgMock.js",
    "^@workspaceui/componentlibrary/src/(.*)$": "<rootDir>/../ComponentLibrary/src/$1",
    "^@workspaceui/componentlibrary(.*)$": "<rootDir>/../ComponentLibrary/src$1",
    "^react-markdown$": "<rootDir>/__mocks__/react-markdown.js",
    "^remark-gfm$": "<rootDir>/__mocks__/remark-gfm.js",
    // htm resolves to its ES module build under jsdom's "browser" condition; Jest runs the CommonJS one.
    "^htm$": "<rootDir>/../../node_modules/htm/dist/htm.js",
    "\\.svg\\?url$": "<rootDir>/__mocks__/svgUrlMock.js",
    "\\.svg$": "<rootDir>/__mocks__/svgMock.js",
    "\\.(css|less|scss|sass)$": "<rootDir>/__mocks__/cssMock.js",
    "\\.(gif|ttf|eot|png|jpg|jpeg)$": "<rootDir>/__mocks__/fileMock.js",
    "^react-markdown$": "<rootDir>/__mocks__/ReactMarkdownMock.tsx",
    "\\.svg\\?url$": "<rootDir>/__mocks__/fileMock.js",
  },

  transform: {
    "^.+\\.(ts|tsx|js)$": [
      "ts-jest",
      {
        useESM: true,
        tsconfig: {
          jsx: "react-jsx",
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
        },
      },
    ],
  },

  transformIgnorePatterns: [
    "node_modules/(?!(@workspaceui)/)"
  ],

  collectCoverageFrom: [
    "app/**/*.{ts,tsx}",
    "components/**/*.{ts,tsx}",
    "contexts/**/*.{ts,tsx}",
    "hooks/**/*.{ts,tsx}",
    "utils/**/*.{ts,tsx}",
    "screens/**/*.{ts,tsx}",
    "!**/*.d.ts",
    "!**/*.stories.{ts,tsx}",
    "!**/*.test.{ts,tsx}",
    "!**/__tests__/**",
    "!**/types.{ts,tsx}",
    "!**/constants.{ts,tsx}",
    "!**/node_modules/**",
  ],

  testPathIgnorePatterns: ["<rootDir>/node_modules/", "<rootDir>/dist/", "<rootDir>/.next/", "<rootDir>/out/"],

  transformIgnorePatterns: [
    "node_modules/(?!(react-markdown|remark-.*|unist-.*|unified|bail|is-plain-obj|trough|vfile|vfile-message|micromark|micromark-.*|mdast-.*|character-entities|decode-named-character-reference|property-information|hast-.*|html-void-elements|space-separated-tokens|comma-separated-tokens|zwitch|longest-streak|ccount|escape-string-regexp|markdown-table)/)"
  ],

  testEnvironmentOptions: {
    url: "http://localhost:3000",
  },

  extensionsToTreatAsEsm: ['.ts', '.tsx'],

  // A jsdom worker grows to ~2 GB over this suite. Restarting a worker after a test file once it
  // holds more than 1 GB halved the peak memory of the CI run (2 workers: 6.4 GB -> 3.1 GB, the
  // CI pod allows 7 GB) at about the same speed. Half the cores when run without --maxWorkers.
  maxWorkers: "50%",
  workerIdleMemoryLimit: "1GB",
};
