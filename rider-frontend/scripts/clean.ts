const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

// Check if gradlew exists
const androidDir: string = path.join(__dirname, '..', 'android');
const gradlewPath: string = path.join(androidDir, 'gradlew');
const gradlewBatPath: string = path.join(androidDir, 'gradlew.bat');

// Determine which gradle wrapper to use
const isWindows: boolean = process.platform === 'win32';
const gradleWrapper: string = isWindows ? 'gradlew.bat' : './gradlew';

try {
  // First change directory to android
  process.chdir(androidDir);
  console.log(`Changed directory to: ${process.cwd()}`);
  
  // Check if gradle wrapper exists
  if (isWindows && fs.existsSync(gradlewBatPath)) {
    console.log('Found gradlew.bat');
  } else if (!isWindows && fs.existsSync(gradlewPath)) {
    console.log('Found gradlew');
  } else {
    throw new Error('Gradle wrapper not found!');
  }
  
  // Execute the clean command
  const command: string = `${gradleWrapper} clean`;
  
  console.log(`Executing: ${command}`);
  execSync(command, { stdio: 'inherit' });
  
  console.log('Clean completed successfully!');
} catch (error) {
  console.error('Clean failed:', error instanceof Error ? error.message : String(error));
  process.exit(1);
} 