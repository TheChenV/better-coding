const { add } = require('./calc.js');
if (add(2, 3) !== 5) process.exit(1);
if (add(0, 0) !== 0) process.exit(1);
if (add(-1, 1) !== 0) process.exit(1);
process.exit(0);