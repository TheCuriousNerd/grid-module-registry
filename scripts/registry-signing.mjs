// SPDX-License-Identifier: MIT
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkRegistry, parse, validate } from './catalog.mjs';

const keyId = 'grid-zero-registry-2026-01';
const format = 'grid-module-registry-signature-v1';
const files = ['index.json','history.json','publishers.json'];
const algorithms = ['ed25519','ml-dsa-65'];
const fingerprints = {
  ed25519:'7b2dbd639c9a03ac5489c0c86440343880fa42213d671a2d1276caacfac7ecc8',
  'ml-dsa-65':'033c56d8b0712535d51609bab5751efa225a8d3ddcfbc87e8814889382b36374'
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = key => sha(key.export({type:'spki',format:'der'}));
function requireValid(ok,reason) {
  if (!ok) throw new Error(reason);
}

export function publicPins() {
  return Object.fromEntries(algorithms.map(alg => {
    const key = createPublicKey(readFileSync(new URL('../signing/'+alg+'.pub.pem',import.meta.url)));
    requireValid(key.asymmetricKeyType === alg && fingerprint(key) === fingerprints[alg], 'Invalid pin for '+alg);
    return [alg,key];
  }));
}

// Read once so validation and hashing refer to exactly the same bytes.
export function snapshot(folder) {
  const bytes = files.map(name => {
    const path = join(folder,name);
    requireValid(lstatSync(path).isFile(), 'Expected a regular file for '+name);
    return readFileSync(path);
  });
  validate(bytes[0]);
  const [index,history,publishers] = bytes.map(parse);
  checkRegistry({index,history,publishers});
  return Object.fromEntries(files.map((name,i) => [name,sha(bytes[i])]));
}

function message(hashes,revision) {
  requireValid(Number.isSafeInteger(revision) && revision > 0, 'Expected a positive revision');
  return Buffer.from([format,keyId,revision,...files.map(name => name+' '+hashes[name]),''].join('\n'));
}

export function signSnapshot(hashes,revision,keys,pins) {
  const bytes = message(hashes,revision);
  const record = {format,keyId,revision};
  for (const alg of algorithms) {
    requireValid(keys[alg]?.asymmetricKeyType === alg,'Invalid signing key for '+alg);
    record[alg] = sign(null,bytes,keys[alg]).toString('base64');
  }
  verifySnapshot(hashes,record,pins);
  return record;
}

export function verifySnapshot(hashes,record,pins,minimum = 1) {
  requireValid(record?.format === format && record.keyId === keyId &&
    Object.keys(record).length === 5, 'Unexpected signature envelope');
  const bytes = message(hashes,record.revision);
  requireValid(Number.isSafeInteger(minimum) && minimum > 0 && record.revision >= minimum,'Invalid or stale revision');
  for (const alg of algorithms) {
    const encoded = record[alg];
    requireValid(typeof encoded === 'string' && pins[alg]?.asymmetricKeyType === alg,'Missing signature or pin for '+alg);
    const sig = Buffer.from(encoded,'base64');
    requireValid(sig.length === (alg === 'ed25519' ? 64 : 3309) && sig.toString('base64') === encoded &&
      verify(null,bytes,pins[alg],sig),'Invalid signature for '+alg);
  }
  return record.revision;
}

function privateKeys(dir,pins) {
  requireValid(dir && isAbsolute(dir) && process.getuid, 'Pass an absolute private key directory on a Unix host');
  const safe = stat => stat.uid === process.getuid() && !(stat.mode & 0o077);
  const info = lstatSync(dir);
  requireValid(info.isDirectory() && safe(info),'Expected owner-only signing directory');
  return Object.fromEntries(algorithms.map(alg => {
    const path = join(dir,keyId+(alg === 'ed25519' ? '' : '-ml-dsa-65')+'.pem');
    const stat = lstatSync(path);
    requireValid(stat.isFile() && safe(stat), 'Expected owner-only key file');
    const key = createPrivateKey(readFileSync(path));
    requireValid(fingerprint(createPublicKey(key)) === fingerprint(pins[alg]),'Signing key mismatch for '+alg);
    return [alg,key];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [action,folder,arg,keyDir] = process.argv.slice(2);
  const pins = publicPins();
  if (action === 'pins') {
    console.log(fingerprints);
  } else if (action === 'sign' && folder && arg && keyDir) {
    const hashes = snapshot(folder);
    const record = signSnapshot(hashes,Number(arg),privateKeys(keyDir,pins),pins);
    writeFileSync(join(folder,'registry.sig.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx'});
    console.log('Signed registry revision',record.revision);
  } else if (action === 'verify' && folder) {
    const path = join(folder,'registry.sig.json');
    const stat = lstatSync(path);
    requireValid(stat.isFile() && stat.size <= 8192,'Invalid signature file');
    const revision = verifySnapshot(snapshot(folder),parse(readFileSync(path)),pins,Number(arg ?? 1));
    console.log('Both registry signatures verified for revision',revision);
  } else throw new Error('Use pins, sign DIRECTORY REVISION KEY_DIRECTORY or verify DIRECTORY [MINIMUM_REVISION]');
}
