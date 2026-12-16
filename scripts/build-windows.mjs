import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createPackage } from '@electron/asar';
import * as ResEdit from 'resedit';
import * as PELibrary from 'pe-library';
import { fetchElectronWindows } from './fetch-electron.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await fsp.readFile(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const APP_NAME = '云墨博客工作台';
const APP_ID = 'YunmoBlogStudio';
const exeName = `${APP_ID}.exe`;
const electronVersion = JSON.parse(
  await fsp.readFile(path.join(root, 'node_modules', 'electron', 'package.json'), 'utf8'),
).version;

const artifacts = path.join(root, '.artifacts');
const releaseDir = path.join(root, 'release');
const winAppDir = path.join(artifacts, 'win-app');
const stageDir = path.join(artifacts, 'asar-stage');
const appAsar = path.join(artifacts, 'app.asar');
const setupPath = path.join(releaseDir, `${APP_ID}-Setup-${version}-win-x64.exe`);
const portablePath = path.join(releaseDir, `${APP_ID}-${version}-win-x64-portable.zip`);

function log(message) {
  console.log(`[windows] ${message}`);
}

function run(command, args = [], options = {}) {
  execFileSync(command, args, { stdio: 'inherit', cwd: root, ...options });
}

function serverPath(target) {
  return path.resolve(target).split(path.sep).join('/');
}

async function hashFile(file) {
  const hash = crypto.createHash('sha256');
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(file);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  return hash.digest('hex');
}

async function ensureWebBuild() {
  if (process.env.SKIP_WEB_BUILD === '1' && fs.existsSync(path.join(root, 'dist', 'index.html'))) {
    log('Using existing web build');
    return;
  }
  log('Building web client');
  run('npm', ['run', 'build']);
}

async function prepareAsar() {
  log('Building app.asar');
  await fsp.rm(stageDir, { recursive: true, force: true });
  await fsp.mkdir(path.join(stageDir, 'electron'), { recursive: true });
  await fsp.mkdir(path.join(stageDir, 'assets'), { recursive: true });
  await fsp.cp(path.join(root, 'dist'), path.join(stageDir, 'dist'), { recursive: true });
  await fsp.copyFile(path.join(root, 'electron', 'main.cjs'), path.join(stageDir, 'electron', 'main.cjs'));
  await fsp.copyFile(path.join(root, 'electron', 'localImport.cjs'), path.join(stageDir, 'electron', 'localImport.cjs'));
  await fsp.copyFile(path.join(root, 'electron', 'preload.cjs'), path.join(stageDir, 'electron', 'preload.cjs'));
  await fsp.copyFile(path.join(root, 'assets', 'icon.ico'), path.join(stageDir, 'assets', 'icon.ico'));
  await fsp.copyFile(path.join(root, 'assets', 'png', 'icon-256.png'), path.join(stageDir, 'assets', 'icon-256.png'));
  await fsp.copyFile(path.join(root, 'THIRD_PARTY_NOTICES.md'), path.join(stageDir, 'THIRD_PARTY_NOTICES.md'));
  await fsp.writeFile(
    path.join(stageDir, 'package.json'),
    JSON.stringify(
      {
        name: 'yunmo-blog-studio',
        productName: APP_NAME,
        version,
        description: pkg.description,
        author: pkg.author,
        license: pkg.license,
        main: 'electron/main.cjs',
      },
      null,
      2,
    ),
  );
  await fsp.rm(appAsar, { force: true });
  await createPackage(stageDir, appAsar);
}

async function prepareElectron() {
  log('Preparing Electron runtime');
  const zip = await fetchElectronWindows(electronVersion);
  await fsp.rm(winAppDir, { recursive: true, force: true });
  await fsp.mkdir(winAppDir, { recursive: true });
  run('unzip', ['-q', zip, '-d', winAppDir]);

  const exePath = path.join(winAppDir, 'electron.exe');
  if (!fs.existsSync(exePath)) throw new Error('electron.exe was not found in the Electron archive');
  const resources = path.join(winAppDir, 'resources');
  await fsp.rm(path.join(resources, 'default_app.asar'), { force: true });
  await fsp.copyFile(appAsar, path.join(resources, 'app.asar'));

  const finalExe = path.join(winAppDir, exeName);
  await patchExecutable(exePath, finalExe);
  await fsp.rm(exePath, { force: true });
  log('Electron runtime ready');
}

async function patchExecutable(source, destination) {
  log('Embedding application icon and version metadata');
  const original = await fsp.readFile(source);
  const exe = PELibrary.NtExecutable.from(original);
  const resources = PELibrary.NtExecutableResource.from(exe);
  const iconFile = ResEdit.Data.IconFile.from(await fsp.readFile(path.join(root, 'assets', 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(resources.entries);
  if (!groups.length) throw new Error('No icon group found in electron.exe');
  for (const group of groups) {
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
      resources.entries,
      group.id,
      group.lang,
      iconFile.icons.map((item) => item.data),
    );
  }

  const versionInfos = ResEdit.Resource.VersionInfo.fromEntries(resources.entries);
  if (!versionInfos.length) throw new Error('No version resource found in electron.exe');
  const values = {
    FileDescription: APP_NAME,
    ProductName: APP_NAME,
    CompanyName: 'YunMo',
    LegalCopyright: 'Copyright (c) 2026 YunMo',
    OriginalFilename: exeName,
    InternalName: APP_ID,
    Comments: 'A local-first personal Hexo blog studio.',
  };
  for (const info of versionInfos) {
    info.setFileVersion(`${version}.0`);
    info.setProductVersion(`${version}.0`);
    const languages = info.getAllLanguagesForStringValues();
    const targets = languages.length ? languages : [{ lang: 1033, codepage: 1200 }];
    for (const language of targets) {
      info.setStringValues(language, values);
    }
    info.outputToResourceEntries(resources.entries);
  }

  resources.outputResource(exe);
  const generated = Buffer.from(exe.generate());
  await fsp.writeFile(destination, generated, { mode: 0o755 });

  const verifyExe = PELibrary.NtExecutable.from(generated);
  const verifyResources = PELibrary.NtExecutableResource.from(verifyExe);
  const verifyGroups = ResEdit.Resource.IconGroupEntry.fromEntries(verifyResources.entries);
  if (!verifyGroups.length || verifyGroups[0].icons.length < 6) {
    throw new Error('Icon replacement failed verification');
  }
  const verifyVersion = ResEdit.Resource.VersionInfo.fromEntries(verifyResources.entries)[0];
  if (verifyVersion) {
    const languages = verifyVersion.getAllLanguagesForStringValues();
    if (languages.length) {
      const strings = verifyVersion.getStringValues(languages[0]);
      if (strings.FileDescription !== APP_NAME) throw new Error('Version information replacement failed verification');
    }
  }
}

function findNsisCompiler() {
  const candidates = [];
  if (process.env.MAKENSIS) candidates.push(process.env.MAKENSIS);
  if (process.platform === 'win32') {
    for (const name of ['makensis.exe', 'makensis']) candidates.push(name);
  }
  candidates.push(
    path.join(artifacts, 'nsis', 'usr', 'bin', 'makensis'),
    '/usr/bin/makensis',
    'makensis',
  );
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (candidate.includes('/') && !fs.existsSync(candidate)) continue;
    try {
      const versionOutput = execFileSync(candidate, ['-VERSION'], {
        env: { ...process.env, NSISDIR: nsisDirFor(candidate) },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
      if (/v?\d+\.\d+/.test(versionOutput) || fs.existsSync(nsisDirFor(candidate))) {
        return { binary: candidate, nsisDir: nsisDirFor(candidate) };
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

function nsisDirFor(binary) {
  if (process.env.NSISDIR) return process.env.NSISDIR;
  if (binary.includes('node_modules')) return '';
  const fromArtifacts = path.join(artifacts, 'nsis', 'usr', 'share', 'nsis');
  if (fs.existsSync(fromArtifacts)) return fromArtifacts;
  const windowsDir = path.join(path.dirname(binary), 'share', 'nsis');
  if (fs.existsSync(windowsDir)) return windowsDir;
  return '/usr/share/nsis';
}

function ensureNsis() {
  const found = findNsisCompiler();
  if (found) return found;
  if (process.platform !== 'linux') {
    throw new Error('安装 NSIS 后重试（需要提供 makensis）。');
  }
  log('NSIS was not found; downloading the Debian package into .artifacts');
  const debDir = path.join(artifacts, 'nsis-debs');
  const nsisDir = path.join(artifacts, 'nsis');
  fs.mkdirSync(debDir, { recursive: true });
  fs.rmSync(nsisDir, { recursive: true, force: true });
  fs.mkdirSync(nsisDir, { recursive: true });
  run('apt-get', ['download', 'nsis', 'nsis-common'], { cwd: debDir });
  const debs = fs.readdirSync(debDir).filter((name) => name.endsWith('.deb'));
  for (const deb of debs) {
    execSync(
      `dpkg-deb --fsys-tarfile ${JSON.stringify(path.join(debDir, deb))} | tar -xf - -C ${JSON.stringify(nsisDir)} --no-same-owner --no-same-permissions`,
      { stdio: 'inherit', shell: '/bin/bash' },
    );
  }
  const foundAgain = findNsisCompiler();
  if (!foundAgain) throw new Error('NSIS 安装失败，请手动安装 nsis 后重试。');
  return foundAgain;
}

async function buildInstaller() {
  log('Compiling NSIS installer');
  const nsis = ensureNsis();
  const env = { ...process.env, NSISDIR: nsis.nsisDir || process.env.NSISDIR || '' };
  fs.mkdirSync(releaseDir, { recursive: true });
  fs.rmSync(setupPath, { force: true });
  const defines = [
    `-DAPP_DIR=${serverPath(winAppDir)}`,
    `-DAPP_VERSION=${version}`,
    `-DOUT_FILE=${serverPath(setupPath)}`,
    `-DICON_FILE=${serverPath(path.join(root, 'assets', 'icon.ico'))}`,
    `-DLICENSE_FILE=${serverPath(path.join(root, 'LICENSE'))}`,
    `-DHEADER_IMAGE=${serverPath(path.join(root, 'installer', 'windows', 'header.bmp'))}`,
    `-DWELCOME_IMAGE=${serverPath(path.join(root, 'installer', 'windows', 'welcome.bmp'))}`,
  ];
  run(nsis.binary, ['-V2', ...defines, serverPath(path.join(root, 'installer', 'windows', 'installer.nsi'))], { env });
  if (!fs.existsSync(setupPath)) throw new Error('NSIS did not produce an installer');
  log(`Installer: ${setupPath}`);
}

async function buildPortableZip() {
  log('Creating portable archive');
  fs.rmSync(portablePath, { force: true });
  run('zip', ['-q', '-r', '-9', portablePath, '.'], { cwd: winAppDir });
  log(`Portable: ${portablePath}`);
}

async function main() {
  await ensureWebBuild();
  await prepareAsar();
  await prepareElectron();
  await buildInstaller();
  await buildPortableZip();
  const setupHash = await hashFile(setupPath);
  const portableHash = await hashFile(portablePath);
  const lines = [
    `${setupHash}  ${path.basename(setupPath)}`,
    `${portableHash}  ${path.basename(portablePath)}`,
  ];
  await fsp.writeFile(path.join(releaseDir, `SHA256SUMS-windows-${version}.txt`), `${lines.join('\n')}\n`);
  log('Windows build complete');
  log(`Setup size: ${(fs.statSync(setupPath).size / 1048576).toFixed(1)} MB`);
  log(`Portable size: ${(fs.statSync(portablePath).size / 1048576).toFixed(1)} MB`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
