import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

if (process.argv[2] !== 'laso') {
  throw new Error('Use "npm run bundle:laso" to build the LASO simulation app bundle.');
}

const androidDir = path.resolve(process.cwd(), 'android');
const gradleWrapper = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const wrapperPath = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');

if (!fs.existsSync(wrapperPath)) {
  throw new Error(`Gradle wrapper not found: ${wrapperPath}`);
}

execSync(`${gradleWrapper} bundleRelease`, {
  cwd: androidDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'production',
    EXPO_PUBLIC_ENVIRONMENT: 'laso-simulation',
    EXPO_PUBLIC_LASO_SIMULATION: 'true',
    SENTRY_DISABLE_AUTO_UPLOAD: 'true',
  },
});
