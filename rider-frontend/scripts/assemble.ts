import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

if (process.argv[2] !== 'laso') {
  throw new Error('Use "npm run assemble:laso" to build the LASO simulation APK.');
}

const androidDir = path.resolve(process.cwd(), 'android');
const gradleWrapper = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const wrapperPath = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') });

if (!process.env.EXPO_PUBLIC_LASO_GOOGLE_MAPS_ANDROID_KEY?.trim()) {
  throw new Error('A restricted Android Maps key is required to build the LASO demo APK.');
}

if (!fs.existsSync(wrapperPath)) {
  throw new Error(`Gradle wrapper not found: ${wrapperPath}`);
}

execSync(`${gradleWrapper} assembleRelease`, {
  cwd: androidDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'production',
    EXPO_PUBLIC_ENVIRONMENT: 'laso-simulation',
    EXPO_PUBLIC_LASO_SIMULATION: 'true',
    EXPO_PUBLIC_LASO_DEMO_AUTH: 'true',
  },
});

const apkOutputDirectory = path.join(
  androidDir,
  'app',
  'build',
  'outputs',
  'apk',
  'release',
);
const outputMetadataPath = path.join(apkOutputDirectory, 'output-metadata.json');
if (!fs.existsSync(outputMetadataPath)) {
  throw new Error(`Release APK metadata was not generated at ${outputMetadataPath}`);
}

type ApkOutputMetadata = {
  elements?: Array<{ type?: string; outputFile?: string }>;
};
const outputMetadata: ApkOutputMetadata = JSON.parse(
  fs.readFileSync(outputMetadataPath, 'utf8'),
);
const apkFileName = outputMetadata.elements?.find(
  (element) =>
    element.type === 'SINGLE' && element.outputFile?.toLowerCase().endsWith('.apk'),
)?.outputFile;
if (!apkFileName || path.basename(apkFileName) !== apkFileName) {
  throw new Error(`Release APK filename was not found in ${outputMetadataPath}`);
}

const generatedApk = path.join(apkOutputDirectory, apkFileName);
if (!fs.existsSync(generatedApk)) {
  throw new Error(`Release APK was not generated at ${generatedApk}`);
}

const releaseDirectory = path.resolve(process.cwd(), 'release');
fs.mkdirSync(releaseDirectory, { recursive: true });
const demoApk = path.join(releaseDirectory, 'LASO-Consumer-Presentation-v15.apk');
fs.copyFileSync(generatedApk, demoApk);
console.log(`Created ${demoApk} (${fs.statSync(demoApk).size} bytes).`);
