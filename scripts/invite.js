// Prints a random invite code without look-alike characters (no 0/O, 1/I/L).
const { randomInt } = require('node:crypto'), A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
console.log(Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => A[randomInt(A.length)]).join('')).join('-'));
