import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await fsp.readFile(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const artifacts = path.join(root, '.artifacts');
const androidDir = path.join(root, 'android');
const buildDir = path.join(androidDir, 'build');
const releaseDir = path.join(root, 'release');
const outputApk = path.join(releaseDir, `YunmoBlogStudio-${version}-android.apk`);
const manifestPath = path.join(androidDir, 'AndroidManifest.xml');
const toolsDir = path.join(artifacts, 'tools');
const R8_VERSION = '9.6.3';
const R8_URL = `https://dl.google.com/dl/android/maven2/com/android/tools/r8/${R8_VERSION}/r8-${R8_VERSION}.jar`;

function log(message) {
  console.log(`[android] ${message}`);
}

function run(command, args, options = {}) {
  return execFileSync(command, args, { stdio: 'inherit', cwd: root, ...options });
}

function canRun(command, args = []) {
  const result = spawnSync(command, args, { stdio: 'ignore', cwd: root, env: process.env });
  return result.status === 0;
}

function resolveSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(os.homedir(), 'Android', 'Sdk'),
    path.join(root, '.artifacts', 'android-sdk'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'platforms', 'android-34', 'android.jar'))) {
      return path.resolve(candidate);
    }
  }
  throw new Error(
    '未找到 Android SDK（需要 platforms;android-34）。请设置 ANDROID_HOME，或运行：sdkmanager "platforms;android-34" "build-tools;34.0.0"',
  );
}

function resolveExecutable(preferred, fallback, args = ['--version']) {
  for (const candidate of [preferred, fallback]) {
    if (!candidate) continue;
    if (candidate.includes(path.sep) && !fs.existsSync(candidate)) continue;
    if (canRun(candidate, args) || canRun(candidate, [])) return candidate;
  }
  return null;
}

async function ensureWebBuild() {
  if (process.env.SKIP_WEB_BUILD === '1' && fs.existsSync(path.join(root, 'dist', 'index.html'))) {
    log('Using existing web build');
    return;
  }
  log('Building web client');
  run('npm', ['run', 'build']);
}

async function prepareAssets() {
  const assetsRoot = path.join(androidDir, 'assets');
  const www = path.join(assetsRoot, 'www');
  await fsp.rm(assetsRoot, { recursive: true, force: true });
  await fsp.mkdir(www, { recursive: true });
  await fsp.cp(path.join(root, 'dist'), www, { recursive: true });
  await fsp.copyFile(path.join(root, 'THIRD_PARTY_NOTICES.md'), path.join(www, 'THIRD_PARTY_NOTICES.md'));
}

async function ensureR8Jar(sdk) {
  if (process.env.R8_JAR && fs.existsSync(process.env.R8_JAR)) return path.resolve(process.env.R8_JAR);
  const local = path.join(toolsDir, `r8-${R8_VERSION}.jar`);
  if (fs.existsSync(local) && (await fsp.stat(local)).size > 1_000_000) return local;
  const sdkD8 = path.join(sdk, 'build-tools', '34.0.0', 'lib', 'd8.jar');
  if (fs.existsSync(sdkD8)) {
    // The bundled D8 can be used if a newer R8 cannot be downloaded.
    log('R8 not found locally; trying the bundled D8 later if download fails');
  }
  log(`Downloading R8/D8 ${R8_VERSION}`);
  await fsp.mkdir(toolsDir, { recursive: true });
  const response = await fetch(R8_URL, { redirect: 'follow' });
  if (!response.ok) throw new Error(`无法下载 R8：HTTP ${response.status}`);
  await fsp.writeFile(local, Buffer.from(await response.arrayBuffer()));
  return local;
}

function resolveZipalign(buildTools) {
  const candidates = [
    process.env.ZIPALIGN,
    path.join(buildTools, 'zipalign'),
    'zipalign',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (candidate.includes(path.sep) && !fs.existsSync(candidate)) continue;
    const result = spawnSync(candidate, [], { stdio: 'ignore' });
    const failingOnlyBecauseOfArch = result.error && result.error.code === 'ENOEXEC';
    const notFound = result.error && result.error.code === 'ENOENT';
    if (!notFound && !failingOnlyBecauseOfArch) return candidate;
  }
  return null;
}

function readVersionCode() {
  const manifest = fs.readFileSync(manifestPath, 'utf8');
  const match = manifest.match(/android:versionCode="(\d+)"/);
  return match ? match[1] : '1';
}

function readProperties(file) {
  const result = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('!')) continue;
    const index = trimmed.indexOf('=');
    if (index < 0) continue;
    result[trimmed.slice(0, index).trim()] = trimmed.slice(index + 1).trim();
  }
  return result;
}

function resolveSigning() {
  const envConfig = {
    storeFile: process.env.ANDROID_KEYSTORE,
    storePassword: process.env.ANDROID_KEYSTORE_PASSWORD,
    keyAlias: process.env.ANDROID_KEY_ALIAS,
    keyPassword: process.env.ANDROID_KEY_PASSWORD,
  };
  if (envConfig.storeFile && envConfig.storePassword && envConfig.keyAlias && envConfig.keyPassword) {
    return { ...envConfig, storeFile: path.resolve(root, envConfig.storeFile) };
  }

  const signingDir = path.join(root, '.signing');
  const configPath = path.join(signingDir, 'android-signing.properties');
  if (!fs.existsSync(configPath)) {
    fs.mkdirSync(signingDir, { recursive: true });
    const password = crypto.randomBytes(24).toString('base64url');
    const keystore = path.join(signingDir, 'yunmo-release.jks');
    log('No signing key found; generating a local release keystore under .signing/');
    run('keytool', [
      '-genkeypair',
      '-keystore', keystore,
      '-storetype', 'PKCS12',
      '-storepass', password,
      '-keypass', password,
      '-alias', 'yunmo',
      '-keyalg', 'RSA',
      '-keysize', '2048',
      '-validity', '10000',
      '-dname', 'CN=YunMo, OU=Blog Studio, O=YunMo, L=Shanghai, ST=Shanghai, C=CN',
      '-noprompt',
    ]);
    fs.writeFileSync(
      configPath,
      [
        `storeFile=${path.relative(root, keystore).split(path.sep).join('/')}`,
        `storePassword=${password}`,
        'keyAlias=yunmo',
        `keyPassword=${password}`,
        '',
      ].join('\n'),
      { mode: 0o600 },
    );
    log(`Signing config written to ${configPath} (ignored by Git). Keep it safe: future updates need the same key.`);
  }
  const config = readProperties(configPath);
  const storeFile = path.resolve(root, config.storeFile || path.join('.signing', 'yunmo-release.jks'));
  if (!fs.existsSync(storeFile)) throw new Error(`签名文件不存在：${storeFile}`);
  return {
    storeFile,
    storePassword: config.storePassword,
    keyAlias: config.keyAlias || 'yunmo',
    keyPassword: config.keyPassword || config.storePassword,
  };
}

async function compile() {
  const sdk = resolveSdk();
  const androidJar = path.join(sdk, 'platforms', 'android-34', 'android.jar');
  const buildTools = path.join(sdk, 'build-tools', '34.0.0');
  const aapt2 =
    resolveExecutable(process.env.AAPT2, path.join(buildTools, 'aapt2'), ['version']) ||
    resolveExecutable('aapt2', null, ['version']);
  if (!aapt2) throw new Error('找不到可执行的 aapt2。请设置 AAPT2，或安装与主机架构匹配的 Android build-tools。');
  const zipalign = resolveZipalign(buildTools);
  if (!zipalign) throw new Error('找不到可执行的 zipalign。请设置 ZIPALIGN。');
  const apksigner = fs.existsSync(path.join(buildTools, 'apksigner'))
    ? path.join(buildTools, 'apksigner')
    : resolveExecutable('apksigner', null);
  if (!apksigner) throw new Error('找不到 apksigner。');

  const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
  const javac = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'javac') : 'javac';
  const javacVersion = spawnSync(javac, ['-version'], { encoding: 'utf8' });
  if (javacVersion.status !== 0) throw new Error('找不到 javac，请安装 JDK 17 或更高版本。');

  await prepareAssets();
  await fsp.rm(buildDir, { recursive: true, force: true });
  await fsp.mkdir(path.join(buildDir, 'gen'), { recursive: true });
  await fsp.mkdir(path.join(buildDir, 'classes'), { recursive: true });
  await fsp.mkdir(path.join(buildDir, 'dex'), { recursive: true });

  log('Compiling Android resources');
  run(aapt2, ['compile', '--dir', path.join(androidDir, 'res'), '-o', path.join(buildDir, 'resources.zip')]);

  const versionCode = readVersionCode();
  log('Linking APK resources');
  const linkArgs = [
    'link',
    '-o', path.join(buildDir, 'base.apk'),
    '-I', androidJar,
    '--manifest', manifestPath,
    '-R', path.join(buildDir, 'resources.zip'),
    '--java', path.join(buildDir, 'gen'),
    '--auto-add-overlay',
    '--min-sdk-version', '29',
    '--target-sdk-version', '34',
    '--version-code', versionCode,
    '--version-name', version,
    '-A', path.join(androidDir, 'assets'),
  ];
  run(aapt2, linkArgs);

  const rJava = path.join(buildDir, 'gen', 'studio', 'yunmo', 'blog', 'R.java');
  log('Compiling Java sources');
  const lambdaStubs = path.join(buildTools, 'core-lambda-stubs.jar');
  const classpath = [androidJar, lambdaStubs].filter((item) => fs.existsSync(item)).join(path.delimiter);
  run(javac, [
    '-encoding', 'UTF-8',
    '-source', '8',
    '-target', '8',
    '-Xlint:-options',
    '-bootclasspath', androidJar,
    '-classpath', classpath,
    '-d', path.join(buildDir, 'classes'),
    rJava,
    path.join(androidDir, 'java', 'studio', 'yunmo', 'blog', 'MainActivity.java'),
  ]);

  const r8 = await ensureR8Jar(sdk);
  log('Dexing with R8/D8');
  const classFiles = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.class')) classFiles.push(full);
    }
  };
  walk(path.join(buildDir, 'classes'));
  run(java, [
    '-cp', r8,
    'com.android.tools.r8.D8',
    '--release',
    '--min-api', '29',
    '--lib', androidJar,
    '--output', path.join(buildDir, 'dex'),
    ...classFiles,
  ]);

  await fsp.copyFile(path.join(buildDir, 'base.apk'), path.join(buildDir, 'unsigned.apk'));
  run('zip', ['-q', '-j', path.join(buildDir, 'unsigned.apk'), path.join(buildDir, 'dex', 'classes.dex')]);

  log('Aligning APK');
  run(zipalign, ['-f', '-p', '4', path.join(buildDir, 'unsigned.apk'), path.join(buildDir, 'aligned.apk')]);

  const signing = resolveSigning();
  await fsp.mkdir(releaseDir, { recursive: true });
  await fsp.rm(outputApk, { force: true });
  log('Signing APK');
  run(apksigner, [
    'sign',
    '--ks', signing.storeFile,
    '--ks-key-alias', signing.keyAlias,
    '--ks-pass', `pass:${signing.storePassword}`,
    '--key-pass', `pass:${signing.keyPassword}`,
    '--v1-signing-enabled', 'true',
    '--v2-signing-enabled', 'true',
    '--v3-signing-enabled', 'true',
    '--out', outputApk,
    path.join(buildDir, 'aligned.apk'),
  ], { stdio: 'inherit' });

  const verify = spawnSync(apksigner, ['verify', '--verbose', '--print-certs', outputApk], { encoding: 'utf8' });
  if (verify.status !== 0) throw new Error(`APK signature verification failed: ${verify.stderr}`);
  const badging = spawnSync(aapt2, ['dump', 'badging', outputApk], { encoding: 'utf8' });
  if (badging.status !== 0 || !badging.stdout.includes("package: name='studio.yunmo.blog'")) {
    throw new Error('APK metadata verification failed');
  }
  const listing = execFileSync('unzip', ['-l', outputApk], { encoding: 'utf8' });
  if (!listing.includes('assets/www/index.html')) throw new Error('Web assets are missing from the APK');
  await fsp.writeFile(
    path.join(releaseDir, `SHA256SUMS-android-${version}.txt`),
    `${await sha256(outputApk)}  ${path.basename(outputApk)}\n`,
  );
  log('Signed certificate digest:');
  console.log(verify.stdout.split('\n').filter((line) => line.includes('SHA-256 digest')).join('\n'));
  log(`APK: ${outputApk}`);
  log(`APK size: ${(fs.statSync(outputApk).size / 1048576).toFixed(2)} MB`);
}

async function sha256(file) {
  const hash = crypto.createHash('sha256');
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(file);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  return hash.digest('hex');
}

async function main() {
  await ensureWebBuild();
  await compile();
  log('Android build complete');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
