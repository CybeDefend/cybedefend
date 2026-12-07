import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { selectSubnet } from './setup.mjs';

const setupUrl = new URL('./setup.mjs', import.meta.url).href;

// Run the real settings path in a fresh process and temporary installation.
// Only Docker's network inventory is substituted; settings still writes .env
// and the key through its normal code, without starting the application.
function configure(t, subnets, existing = '') {
  const home = mkdtempSync(join(tmpdir(), 'cybedefend-settings-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const platform = join(home, 'source', 'deploy', 'community');
  mkdirSync(platform, { recursive: true });
  writeFileSync(join(platform, '.env.example'), '# temporary test installation\n');
  if (existing) writeFileSync(join(platform, '.env'), existing);
  const code = `
    import childProcess from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    const inventory = ${JSON.stringify(subnets)};
    let calls = 0;
    if (inventory !== null) childProcess.execFileSync = (cmd, args) => {
      if (cmd !== 'docker') throw new Error('Unexpected external command');
      calls++;
      if (args.join(' ') === 'network ls -q') return inventory.length ? 'fixture-network' : '';
      if (args[0] === 'network' && args[1] === 'inspect') return inventory.join(' ');
      throw new Error('Unexpected Docker command');
    };
    syncBuiltinESMExports();
    const { settings } = await import(${JSON.stringify(setupUrl)});
    await settings({ port: '8080', 'mcp-port': '3010', 'storage-port': '9000' });
    console.log(JSON.stringify({ calls }));
  `;
  const result = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    encoding: 'utf8', env: { ...process.env, CYBEDEFEND_APPSEC_HOME: home },
  }));
  const env = readFileSync(join(platform, '.env'), 'utf8');
  return { ...result, env, subnet: /^CYBEDEFEND_SUBNET=(.*)$/m.exec(env)?.[1], home, platform };
}

test('settings skips a wider Docker network containing the default subnet', (t) => {
  const { subnet } = configure(t, ['172.30.0.0/16']);
  assert(!subnet.startsWith('172.30.'), `selected ${subnet} inside occupied 172.30.0.0/16`);
});

test('settings skips a smaller Docker network contained in the default subnet', (t) => {
  const { subnet } = configure(t, ['172.30.240.128/25']);
  assert.notEqual(subnet, '172.30.240.0/24');
});

test('settings keeps the default for non-overlapping adjacent networks', (t) => {
  assert.equal(configure(t, ['172.30.239.0/24', '172.30.241.0/24']).subnet, '172.30.240.0/24');
});

test('settings skips an exactly matching Docker subnet', (t) => {
  assert.equal(configure(t, ['172.30.240.0/24']).subnet, '172.30.241.0/24');
});

test('settings preserves an existing configured installation', (t) => {
  const existing = 'COMPOSE_PROJECT_NAME=fixture\nCYBEDEFEND_SETUP_TOKEN=synthetic\nCYBEDEFEND_PUBLIC_URL=http://localhost:8080\nCYBEDEFEND_SUBNET=172.30.240.0/24\n';
  const result = configure(t, ['172.30.240.0/24'], existing);
  assert.equal(result.env, existing);
  assert.equal(result.calls, 0);
});

test('selectSubnet keeps the default on a host without Docker networks', () => {
  assert.equal(selectSubnet(new Set()), '172.30.240.0/24');
});

test('selectSubnet normalizes host bits and skips a containing /23', () => {
  assert.equal(selectSubnet(new Set(['172.30.241.123/23'])), '172.30.242.0/24');
});

test('selectSubnet skips even a single occupied address in a candidate', () => {
  assert.equal(selectSubnet(new Set(['172.30.240.255/32'])), '172.30.241.0/24');
});

test('selectSubnet can escape a full /12 through the 10.x fallback', () => {
  assert.equal(selectSubnet(new Set(['172.16.0.0/12'])), '10.0.240.0/24');
});

test('selectSubnet tries another private pool when all old /24s are occupied', () => {
  const used = new Set(Array.from({ length: 15 }, (_, i) => `172.30.${240 + i}.0/24`));
  assert.equal(selectSubnet(used), '172.16.240.0/24');
});

test('selectSubnet checks the 10.x candidates against existing networks too', () => {
  assert.equal(selectSubnet(new Set(['172.16.0.0/12', '10.0.0.0/16'])), '10.1.240.0/24');
});

test('selectSubnet ignores IPv6 networks', () => {
  assert.equal(selectSubnet(new Set(['fd00::/8', '::/0'])), '172.30.240.0/24');
});

test('selectSubnet reports exhaustion with exit 3 and the conflicting ranges', () => {
  for (const used of [new Set(['0.0.0.0/0']), new Set(['172.16.0.0/12', '10.0.0.0/8'])]) {
    assert.throws(() => selectSubnet(used), (err) => {
      assert.equal(err.code, 3);
      assert.match(err.message, /No free Docker subnet/);
      for (const cidr of used) assert(err.message.includes(cidr));
      return true;
    });
  }
});

test('selectSubnet refuses malformed IPv4 inventory rather than assuming it is free', () => {
  for (const cidr of ['172.30.0.0/33', '172.30.0.0/-1', '172.30.0.0/', '172.30.0.0', '172.300.0.0/16']) {
    assert.throws(() => selectSubnet(new Set([cidr])), (err) => err.code === 3 && err.message.includes(cidr));
  }
});

test('Docker accepts the settings-generated subnet beside an occupied /16', {
  skip: process.env.CYBEDEFEND_TEST_DOCKER !== '1',
}, (t) => {
  const networks = [];
  const docker = (args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const name = `cybedefend-subnet-test-${randomUUID()}`;
  t.after(() => {
    for (const id of networks.reverse()) docker(['network', 'rm', id]);
  });
  networks.push(docker(['network', 'create', '--subnet', '172.30.0.0/16', `${name}-occupied`]));
  // Confirm that Docker refuses the range the old settings code selected.
  assert.throws(() => docker(['network', 'create', '--subnet', '172.30.240.0/24', `${name}-conflicting`]),
    (err) => /overlap/i.test(String(err.stderr)));
  const { subnet } = configure(t, null);
  assert(!subnet.startsWith('172.30.'), `selected ${subnet} inside the occupied /16`);
  networks.push(docker(['network', 'create', '--subnet', subnet, `${name}-selected`]));
  const inspected = JSON.parse(docker(['network', 'inspect', networks[1]]));
  assert.equal(inspected[0].IPAM.Config[0].Subnet, subnet);
});
