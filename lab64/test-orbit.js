// Dependency-free smoke test for the direct-entry Orbit Catch cartridge.
// This is a restricted instruction runner, not a general N64 emulator.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-catch-'));
let rom;
try {
  // Build in a temporary directory so the checked-in ROM is never overwritten.
  fs.copyFileSync(path.join(__dirname, 'build-orbit.js'), path.join(dir, 'build-orbit.js'));
  execFileSync(process.execPath, [path.join(dir, 'build-orbit.js')]);
  rom = fs.readFileSync(path.join(dir, 'orbit.z64'));
  assert.deepEqual(rom, fs.readFileSync(path.join(__dirname, 'orbit.z64')),
    'Rebuilt ROM differs from the checked-in image');
  assert.equal(rom.length, 0x3000);
  assert.equal(rom.readUInt32BE(0), 0x80371240);
  assert.equal(rom.readUInt32BE(8), 0x80000400);
  console.log('PASS: rebuilt ROM matches the checked-in image byte for byte');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

const ENTRY = 0x80000400;
const LOAD_OFFSET = 0x1000;
const VI_CURRENT = 0xa4400010;
const SI_STATUS = 0xa4800018;
const JOYBUS_RESPONSE = 0xa0101004;
const LEFT = 0x0200;
const RIGHT = 0x0100;

function play(input) {
  const r = new Uint32Array(32);
  const mem = new Map();
  let pc = ENTRY, polls = 0, minX = Infinity, maxX = -Infinity;
  const romOffset = addr => addr - ENTRY + LOAD_OFFSET;
  const sample = () => {
    minX = Math.min(minX, r[20]);
    maxX = Math.max(maxX, r[20]);
  };

  for (let steps = 0; steps < 2000000; steps++) {
    const off = romOffset(pc);
    assert(off >= LOAD_OFFSET && off + 4 <= 0x2c00, 'PC outside program');
    const w = rom.readUInt32BE(off);
    const op = w >>> 26, rs = (w >>> 21) & 31, rt = (w >>> 16) & 31;
    const rd = (w >>> 11) & 31, sa = (w >>> 6) & 31, fn = w & 63;
    const imm = w & 0xffff, signed = (imm << 16) >> 16;
    const addr = (r[rs] + signed) >>> 0;
    let next = (pc + 4) >>> 0;

    switch (op) {
      case 0:
        if (fn === 0) r[rd] = r[rt] << sa; // SLL, including nop
        else if (fn === 33) r[rd] = r[rs] + r[rt]; // ADDU
        else if (fn === 43) r[rd] = Number(r[rs] < r[rt]); // SLTU
        else if (w === 13) { // BREAK terminates both game outcomes
          sample();
          return { score: r[23], polls, minX, maxX };
        } else throw Error('Unsupported SPECIAL instruction: ' + w.toString(16));
        break;
      case 4: case 5: { // BEQ/BNE; the assembler emits a nop delay slot
        assert.equal(rom.readUInt32BE(off + 4), 0, 'Non-nop delay slot');
        const taken = op === 4 ? r[rs] === r[rt] : r[rs] !== r[rt];
        next = taken ? (pc + 4 + signed * 4) >>> 0 : (pc + 8) >>> 0;
        break;
      }
      case 9: r[rt] = r[rs] + signed; break; // ADDIU
      case 11: r[rt] = Number(r[rs] < (signed >>> 0)); break; // SLTIU
      case 12: r[rt] = r[rs] & imm; break; // ANDI
      case 13: r[rt] = r[rs] | imm; break; // ORI
      case 15: r[rt] = imm << 16; break; // LUI
      case 35: // LW: synthetic VI scanline and SI completion
        r[rt] = addr === VI_CURRENT ? 512 : addr === SI_STATUS ? 0 : (mem.get(addr) || 0);
        break;
      case 36: { // LBU: star-column table in the loaded image
        const offset = romOffset(addr);
        assert(offset >= 0x2c00 && offset < 0x2c08, 'Unexpected table read');
        r[rt] = rom[offset];
        break;
      }
      case 37: // LHU: synthetic controller response
        assert.equal(addr, JOYBUS_RESPONSE, 'Unexpected controller read');
        sample();
        r[rt] = input({ x: r[20], goal: r[21], score: r[23], poll: polls++ });
        break;
      case 43: mem.set(addr, r[rt]); break; // SW
      default: throw Error('Unsupported opcode: ' + op + ' at ' + pc.toString(16));
    }
    r[0] = 0;
    pc = next;
  }
  throw Error('Program did not reach BREAK within the instruction budget');
}

const neutral = play(() => 0);
assert.equal(neutral.score, 0);
assert(neutral.polls > 0);
console.log('PASS: neutral input reaches a miss at score 0');

const steer = ({ x, goal }) => goal + 5 <= x ? LEFT : goal >= x + 18 ? RIGHT : 0;
const winner = play(steer);
assert.equal(winner.score, 8);
console.log('PASS: steering toward each star wins with eight catches');

const left = play(() => LEFT);
const right = play(() => RIGHT);
assert.equal(left.minX, 7, 'Left edge must stop the paddle');
assert.equal(right.maxX, 135, 'Right edge must stop the paddle');
assert(left.maxX <= 135 && right.minX >= 7);
console.log('PASS: continuous left/right input stays within paddle bounds');
console.log('All Orbit Catch smoke tests passed. Hardware/VRChat playback is not tested.');
