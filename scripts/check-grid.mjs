// SPDX-License-Identifier: MIT
// Run manually with a trusted checkout. Never import a publisher's code here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pin, validate } from './catalog.mjs';

if (!process.argv[2]) throw new Error('Pass a trusted local Grid 0.0.42 checkout');
const grid = pathToFileURL(resolve(process.argv[2]) + '/');
assert.equal(JSON.parse(readFileSync(new URL('package.json',grid))).version,'0.0.42');
const [catalog,manager,versions] = await Promise.all([
  import(new URL('src/modules/core/ui/ModuleCatalog.js',grid)),
  import(new URL('src/core/ModuleManager.js',grid)),
  import(new URL('src/core/ModuleVersion.js',grid))
]);
const registry = 'https://github.com/TheCuriousNerd/grid-module-registry';
assert.equal(catalog.DEFAULT_MODULE_REGISTRY,registry);
const data = readFileSync(new URL('../index.json',import.meta.url));
const item = JSON.parse(readFileSync(new URL('../examples/listing.json',import.meta.url)));
const code = 'export const manifest = { id: "ext.example.sketchbook", version: "1.0.0" };';
item.integrity = pin(Buffer.from(code));
const sha = item.repository.split('/').pop();
const api = 'https://api.github.com/repos/';
const raw = 'https://raw.githubusercontent.com/';
const responses = new Map([
  [api+'TheCuriousNerd/grid-module-registry/commits/HEAD',JSON.stringify({sha})],
  [api+'example/sketchbook/commits/'+sha,JSON.stringify({sha})],
  [raw+'example/sketchbook/'+sha+'/dist/client.js',code],
  [raw+'example/sketchbook/'+sha+'/addon.json',JSON.stringify({id:item.id,client:{entry:item.path}})],
  ['https://example.org/v1/client.js',code]
]);
const original = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  assert.equal(options.credentials,'omit');
  assert.equal(options.redirect,'error');
  assert.ok(responses.has(url), 'Unexpected request '+url);
  return new Response(responses.get(url));
};
try {
  async function load(bytes) {
    responses.set(raw+'TheCuriousNerd/grid-module-registry/'+sha+'/index.json',bytes);
    const entries = await catalog.loadModuleCatalog(registry);
    assert.equal(entries.length,validate(bytes));
    return entries;
  }
  await load(data);
  const enriched = {...item,limitations:'Requires a keyboard on desktop.',
    platforms:{windows:'supported',macos:'limited',linux:'untested',browser:'supported',mobile:'unsupported',webxr:'untested'},
    relationships:[{type:'extension',id:'ext.example.tools',publisher:'github:example'}]};
  const fixture = entry => Buffer.from(JSON.stringify({...JSON.parse(data),modules:[entry]}));
  assert.deepEqual(await load(fixture(enriched)),await load(fixture(item)));
  const beta = JSON.parse(readFileSync(new URL('../examples/channels.json',import.meta.url))).channels.beta;
  for (const channel of ['alpha','beta']) {
    const selected = {...item,channel,version:'1.1.0-' + channel + '.1',
      channels:{nightly:{...beta,version:'1.2.0-nightly.1'}}};
    const entries = await load(Buffer.from(JSON.stringify({...JSON.parse(data),modules:[selected]})));
    assert.equal(entries.length,1);
    assert.equal(entries[0].version,selected.version);
    assert.equal(entries[0].integrity,item.integrity);
    assert.equal(entries[0].repository,item.repository);
  }
  for (const example of [item,{...item,path:undefined},
    {...item,repository:undefined,path:undefined,url:'https://example.org/v1/client.js',
      revision:sha,publisher:{id:'https://example.org',name:'Example'}}]) {
    const [entry] = await load(Buffer.from(JSON.stringify({...JSON.parse(data),modules:[example]})));
    const nested = await load(Buffer.from(JSON.stringify({...JSON.parse(data),
      modules:[{...example,channel:'stable',channels:{beta:{...beta,publisher:example.publisher,
        ...(example.url ? {repository:undefined,path:undefined,revision:'b'.repeat(40),url:'https://example.org/beta.js'} : {})}}}]})));
    assert.deepEqual(nested,[entry], 'legacy reader must expose only the unchanged default');
    const resolved = await catalog.fetchCatalogSource(nested[0]);
    assert.deepEqual(catalog.moduleUpdateSource(entry),{registry});
    const metadata = versions.inspectModuleMetadata(resolved.source);
    assert.equal(metadata.id,item.id);
    assert.equal(metadata.version,item.version);
    await manager.verifyCodeIntegrity(resolved.source,entry.integrity);
    await assert.rejects(manager.verifyCodeIntegrity(resolved.source+' ',entry.integrity));
  }
  console.log('Grid 0.0.42 read only defaults in nested JS, add-on and direct fixtures and rejected changed bytes.');
} finally { globalThis.fetch = original; }
