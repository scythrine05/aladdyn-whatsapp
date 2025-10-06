module.exports = {
  'src/**/*.{ts,js}': [
    'eslint --fix',
    'prettier --write',
  ],
  'src/**/*.{json,md}': [
    'prettier --write',
  ],
  'prisma/**/*.prisma': [
    'prettier --write',
  ],
};
