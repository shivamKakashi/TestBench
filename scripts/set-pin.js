'use strict';
// Set or reset the admin PIN from the host computer's terminal:
//   npm run set-pin            (prompts)
//   npm run set-pin -- 482913  (non-interactive)
const readline = require('readline');
const { setPin, validatePin } = require('../server/auth');

async function main() {
  let pin = process.argv[2];
  if (!pin) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    pin = await new Promise((r) => rl.question('New admin PIN (4-32 characters): ', (a) => { rl.close(); r(a.trim()); }));
  }
  const err = validatePin(pin);
  if (err) { console.error(err); process.exit(1); }
  setPin(pin);
  console.log('Admin PIN saved. Restart is not required; existing admin logins were signed out.');
}
main();
